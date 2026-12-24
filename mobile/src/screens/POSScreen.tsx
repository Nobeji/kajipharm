import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  FlatList,
  SafeAreaView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import { colors, radii, spacing, typography } from '../theme/tokens';
import { api } from '../api/client';
import { MedicineSearchRow } from '../components/MedicineSearchRow';
import { CheckoutSheet } from '../components/CheckoutSheet';
import { ReceiptModal } from '../components/ReceiptModal';
import { cacheMedicines, enqueueSale, getCachedMedicines } from '../store/offline';
import type { CartItem, MedicineSearchResult, MedicineWithBatches, PaymentPayload, SaleReceipt } from '../types';

function toSearchResults(medicines: MedicineWithBatches[]): MedicineSearchResult[] {
  // For POS, pick FEFO batch (earliest expiry with quantity > 0), else first batch.
  return medicines.map((m) => {
    const batches = [...(m.batches || [])].sort(
      (a, b) => new Date(a.expiry_date).getTime() - new Date(b.expiry_date).getTime()
    );
    const fefo = batches.find((b) => b.quantity > 0) || batches[0];
    return {
      ...m,
      batch: fefo as any,
      total_quantity: m.total_quantity,
    };
  }).filter((m) => m.batch); // only items that have at least one batch
}

export function POSScreen() {
  const [queryText, setQueryText] = useState('');
  const [medicines, setMedicines] = useState<MedicineSearchResult[]>([]);
  const [loading, setLoading] = useState(false);
  const [cart, setCart] = useState<CartItem[]>([]);
  const [sheetOpen, setSheetOpen] = useState(false);
  const [receipt, setReceipt] = useState<SaleReceipt | null>(null);
  const [receiptVisible, setReceiptVisible] = useState(false);
  const [isOffline, setIsOffline] = useState(false);

  const load = async () => {
    setLoading(true);
    try {
      const res = await api.get<{ medicines: MedicineWithBatches[] }>('/api/medicines');
      setMedicines(toSearchResults(res.medicines));
      await cacheMedicines(res.medicines);
      setIsOffline(false);
    } catch {
      // offline fallback
      const cached = await getCachedMedicines<MedicineWithBatches>();
      if (cached.length) setMedicines(toSearchResults(cached));
      setIsOffline(true);
    } finally {
      setLoading(false);
    }
  };

  useFocusEffect(useCallback(() => { load(); }, []));

  const filtered = useMemo(() => {
    const q = queryText.trim().toLowerCase();
    if (!q) return medicines;
    return medicines.filter((m) =>
      m.name.toLowerCase().includes(q) ||
      (m.generic_name || '').toLowerCase().includes(q) ||
      (m.barcode || '').toLowerCase().includes(q)
    );
  }, [medicines, queryText]);

  const cartQtyFor = (medicineId: number) => cart.find((c) => c.medicine.id === medicineId)?.quantity || 0;

  const addToCart = (item: MedicineSearchResult) => {
    setCart((prev) => {
      const found = prev.find((c) => c.medicine.id === item.id);
      if (found) {
        return prev.map((c) => c.medicine.id === item.id ? { ...c, quantity: c.quantity + 1 } : c);
      }
      return [...prev, { medicine: item, quantity: 1, unitType: 'unit', packSize: 10 }];
    });
  };

  const decFromCart = (medicineId: number) => {
    setCart((prev) =>
      prev
        .map((c) => c.medicine.id === medicineId ? { ...c, quantity: c.quantity - 1 } : c)
        .filter((c) => c.quantity > 0)
    );
  };

  const clearCart = () => setCart([]);

  const confirmSale = async (payment: PaymentPayload) => {
    const items = cart.map((c) => {
      const units = c.unitType === 'pack' ? c.quantity * c.packSize : c.quantity;
      return {
        medicine_id: c.medicine.id,
        batch_id: c.medicine.batch.id,
        quantity: units,
        unit_price: Number(c.medicine.batch.selling_price),
      };
    });

    const payload = { items, payment, discount: 0 };

    try {
      const res = await api.post<{ receipt: SaleReceipt }>('/api/sales', payload);
      setReceipt(res.receipt);
      setReceiptVisible(true);
      setCart([]);
      setIsOffline(false);
      // refresh stock
      load();
    } catch (e: any) {
      // Network/offline fallback: queue locally
      const msg = String(e?.message || '');
      const looksNetwork = msg.toLowerCase().includes('network') || msg.toLowerCase().includes('failed to fetch');
      if (looksNetwork || isOffline) {
        await enqueueSale(payload);
        // Build a local pending receipt for UX
        const localReceipt: SaleReceipt = {
          id: Date.now(),
          receipt_no: `PENDING-${Date.now().toString().slice(-6)}`,
          created_at: new Date().toISOString(),
          cashier_name: 'You (offline)',
          items: cart.map((c) => {
            const units = c.unitType === 'pack' ? c.quantity * c.packSize : c.quantity;
            return {
              name: c.medicine.name,
              strength: c.medicine.strength,
              quantity: units,
              unit_price: Number(c.medicine.batch.selling_price),
              line_total: units * Number(c.medicine.batch.selling_price),
            };
          }),
          total: cart.reduce((s, c) => {
            const units = c.unitType === 'pack' ? c.quantity * c.packSize : c.quantity;
            return s + units * Number(c.medicine.batch.selling_price);
          }, 0),
          payment,
          sync_status: 'pending',
        };
        setReceipt(localReceipt);
        setReceiptVisible(true);
        setCart([]);
        setIsOffline(true);
        return;
      }
      throw e; // validation/stock errors shown in sheet
    }
  };

  return (
    <SafeAreaView style={styles.safe}>
      <View style={styles.container}>
        <View style={styles.header}>
          <View>
            <Text style={styles.title}>POS</Text>
            <Text style={styles.subtitle}>Fast checkout for KAJIPharm</Text>
          </View>
          {isOffline && <View style={styles.offlinePill}><Text style={styles.offlinePillText}>Offline</Text></View>}
        </View>

        <View style={styles.searchWrap}>
          <Text style={styles.searchIcon}>🔍</Text>
          <TextInput
            style={styles.search}
            placeholder="Search medicine or barcode..."
            placeholderTextColor={colors.textSubtle}
            value={queryText}
            onChangeText={setQueryText}
            autoCorrect={false}
            returnKeyType="search"
          />
        </View>

        {loading && medicines.length === 0 ? (
          <View style={styles.center}><ActivityIndicator color={colors.primary} /><Text style={styles.loadingText}>Loading medicines...</Text></View>
        ) : (
          <FlatList
            data={filtered}
            keyExtractor={(item) => String(item.id)}
            renderItem={({ item }) => (
              <MedicineSearchRow
                item={item}
                mode="pos"
                cartQty={cartQtyFor(item.id)}
                onAdd={() => addToCart(item)}
                onDecrement={() => decFromCart(item.id)}
                onPress={() => addToCart(item)}
              />
            )}
            contentContainerStyle={{ paddingBottom: cart.length > 0 ? 120 : 24 }}
            ListEmptyComponent={<Text style={styles.empty}>No medicines found.</Text>}
            keyboardShouldPersistTaps="handled"
          />
        )}

        <CheckoutSheet
          items={cart}
          isOpen={sheetOpen}
          onOpen={() => setSheetOpen(true)}
          onClose={() => setSheetOpen(false)}
          onConfirm={confirmSale}
          onInc={(id) => {
            const item = medicines.find((m) => m.id === id);
            if (item) addToCart(item);
          }}
          onDec={decFromCart}
          onClear={clearCart}
          isOffline={isOffline}
        />

        <ReceiptModal
          visible={receiptVisible}
          sale={receipt}
          onClose={() => { setReceiptVisible(false); setReceipt(null); }}
        />
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.bg },
  container: { flex: 1 },
  header: { paddingHorizontal: spacing.lg, paddingTop: spacing.md, paddingBottom: spacing.sm, flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  title: { ...typography.h1, color: colors.text },
  subtitle: { ...typography.small, color: colors.textMuted, marginTop: 2 },
  offlinePill: { backgroundColor: colors.warningSoft, paddingHorizontal: 10, paddingVertical: 6, borderRadius: radii.pill },
  offlinePillText: { ...typography.smallMedium, color: colors.warning },
  searchWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    marginHorizontal: spacing.lg,
    marginBottom: spacing.sm,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.borderStrong,
    borderRadius: radii.md,
    paddingHorizontal: spacing.md,
    minHeight: 52,
  },
  searchIcon: { fontSize: 16, marginRight: 8 },
  search: { flex: 1, color: colors.text, fontSize: 15, paddingVertical: 10 },
  center: { padding: spacing['3xl'], alignItems: 'center', gap: spacing.md },
  loadingText: { ...typography.body, color: colors.textMuted },
  empty: { ...typography.body, color: colors.textMuted, textAlign: 'center', padding: spacing['3xl'] },
});
