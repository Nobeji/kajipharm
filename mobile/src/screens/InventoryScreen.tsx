import React, { useCallback, useMemo, useState } from 'react';
import {
  Alert,
  Modal,
  Pressable,
  RefreshControl,
  SafeAreaView,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import { colors, radii, spacing, typography } from '../theme/tokens';
import { api } from '../api/client';
import { useAuth } from '../store/auth';
import { ExpiryBadge } from '../components/ExpiryBadge';
import type { MedicineWithBatches } from '../types';

type Filter = 'all' | 'low' | 'near' | 'expired';

function daysLeft(dateStr: string) {
  const d = new Date(dateStr);
  const t = new Date();
  d.setHours(0, 0, 0, 0); t.setHours(0, 0, 0, 0);
  return Math.ceil((d.getTime() - t.getTime()) / 86400000);
}

export function InventoryScreen() {
  const { user } = useAuth();
  const isAdmin = user?.role === 'admin';
  const [medicines, setMedicines] = useState<MedicineWithBatches[]>([]);
  const [queryText, setQueryText] = useState('');
  const [filter, setFilter] = useState<Filter>('all');
  const [loading, setLoading] = useState(false);
  const [showAdd, setShowAdd] = useState(false);
  const [saving, setSaving] = useState(false);

  // Add batch form
  const [medicineId, setMedicineId] = useState('');
  const [batchNumber, setBatchNumber] = useState('');
  const [expiryDate, setExpiryDate] = useState('');
  const [buyingPrice, setBuyingPrice] = useState('');
  const [sellingPrice, setSellingPrice] = useState('');
  const [quantity, setQuantity] = useState('');

  const load = async () => {
    setLoading(true);
    try {
      const res = await api.get<{ medicines: MedicineWithBatches[] }>('/api/medicines');
      setMedicines(res.medicines);
    } catch (e: any) {
      Alert.alert('Error', e?.message || 'Failed to load inventory');
    } finally {
      setLoading(false);
    }
  };

  useFocusEffect(useCallback(() => { load(); }, []));

  const filtered = useMemo(() => {
    const q = queryText.trim().toLowerCase();
    return medicines.filter((m) => {
      if (q && !(`${m.name} ${m.generic_name || ''} ${m.barcode || ''}`.toLowerCase().includes(q))) return false;
      const batches = m.batches || [];
      if (filter === 'low') return m.total_quantity <= m.reorder_level;
      if (filter === 'near') return batches.some((b) => b.quantity > 0 && daysLeft(b.expiry_date) >= 0 && daysLeft(b.expiry_date) <= 30);
      if (filter === 'expired') return batches.some((b) => b.quantity > 0 && daysLeft(b.expiry_date) < 0);
      return true;
    });
  }, [medicines, queryText, filter]);

  const resetForm = () => {
    setMedicineId(''); setBatchNumber(''); setExpiryDate(''); setBuyingPrice(''); setSellingPrice(''); setQuantity('');
  };

  const submitBatch = async () => {
    if (!medicineId || !batchNumber || !expiryDate || !sellingPrice || !quantity) {
      Alert.alert('Missing fields', 'Medicine ID, batch number, expiry date, selling price and quantity are required.');
      return;
    }
    setSaving(true);
    try {
      await api.post('/api/batches', {
        medicine_id: Number(medicineId),
        batch_number: batchNumber.trim(),
        expiry_date: expiryDate.trim(), // YYYY-MM-DD
        buying_price: Number(buyingPrice || 0),
        selling_price: Number(sellingPrice),
        quantity: Number(quantity),
      });
      setShowAdd(false);
      resetForm();
      await load();
    } catch (e: any) {
      Alert.alert('Could not save batch', e?.message || 'Try again.');
    } finally {
      setSaving(false);
    }
  };

  const filters: { id: Filter; label: string }[] = [
    { id: 'all', label: 'All' },
    { id: 'low', label: 'Low stock' },
    { id: 'near', label: 'Near expiry' },
    { id: 'expired', label: 'Expired' },
  ];

  return (
    <SafeAreaView style={styles.safe}>
      <View style={styles.header}>
        <View>
          <Text style={styles.title}>Inventory</Text>
          <Text style={styles.subtitle}>Batches sorted by FEFO (earliest expiry first)</Text>
        </View>
        <Pressable style={styles.addBtn} onPress={() => setShowAdd(true)}>
          <Text style={styles.addBtnText}>+ Batch</Text>
        </Pressable>
      </View>

      <View style={styles.searchWrap}>
        <TextInput
          style={styles.search}
          placeholder="Search medicine..."
          placeholderTextColor={colors.textSubtle}
          value={queryText}
          onChangeText={setQueryText}
        />
      </View>

      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chips}>
        {filters.map((f) => {
          const active = filter === f.id;
          return (
            <Pressable key={f.id} onPress={() => setFilter(f.id)} style={[styles.chip, active && styles.chipActive]}>
              <Text style={[styles.chipText, active && styles.chipTextActive]}>{f.label}</Text>
            </Pressable>
          );
        })}
      </ScrollView>

      <ScrollView
        style={{ flex: 1 }}
        contentContainerStyle={{ padding: spacing.lg, paddingTop: spacing.sm, paddingBottom: 40 }}
        refreshControl={<RefreshControl refreshing={loading} onRefresh={load} tintColor={colors.primary} />}
      >
        {filtered.map((m) => (
          <View key={m.id} style={styles.group}>
            <View style={styles.groupHeader}>
              <View style={{ flex: 1 }}>
                <Text style={styles.medName}>{m.name} {m.strength ? <Text style={styles.medStrength}>{m.strength}</Text> : null}</Text>
                <Text style={styles.medMeta}>
                  {m.form || 'Medicine'} · Reorder level: {m.reorder_level} · {m.batches?.length || 0} batch(es) · Total: {m.total_quantity}
                </Text>
              </View>
              <Text style={styles.medId}>ID {m.id}</Text>
            </View>

            {(m.batches || []).length === 0 ? (
              <Text style={styles.noBatch}>No batches yet.</Text>
            ) : (
              (m.batches || []).map((b) => {
                const dLeft = daysLeft(b.expiry_date);
                return (
                  <View key={b.id} style={styles.batchRow}>
                    <View style={{ flex: 1 }}>
                      <View style={styles.batchTop}>
                        <Text style={styles.batchNo}>B#{b.batch_number}</Text>
                        <Text style={styles.batchExpiry}>Exp {new Date(b.expiry_date).toLocaleDateString('en-GB')}</Text>
                        <ExpiryBadge expiryDate={b.expiry_date} kind="expiry" />
                      </View>
                      <View style={styles.batchBottom}>
                        <Text style={styles.batchQty}>Qty: <Text style={{ fontWeight: '700', color: b.quantity <= m.reorder_level ? colors.warning : colors.text }}>{b.quantity}</Text></Text>
                        {isAdmin && b.buying_price != null && (
                          <Text style={styles.batchPrice}>Buy TZS {Number(b.buying_price).toLocaleString()}</Text>
                        )}
                        <Text style={styles.batchSell}>Sell TZS {Number(b.selling_price).toLocaleString()}</Text>
                      </View>
                      {dLeft < 0 && <Text style={styles.expiredNote}>Expired — do not sell. Remove or adjust stock (Admin).</Text>}
                    </View>
                  </View>
                );
              })
            )}
          </View>
        ))}
        {filtered.length === 0 && !loading && <Text style={styles.empty}>No medicines match this filter.</Text>}
      </ScrollView>

      <Modal visible={showAdd} transparent animationType="slide" onRequestClose={() => setShowAdd(false)}>
        <View style={styles.modalRoot}>
          <Pressable style={styles.backdrop} onPress={() => setShowAdd(false)} />
          <View style={styles.sheet}>
            <View style={styles.handle} />
            <Text style={styles.sheetTitle}>Add Batch</Text>
            <Text style={styles.sheetSub}>Link stock to an existing medicine ID (see list). FEFO is automatic on sale.</Text>
            <ScrollView keyboardShouldPersistTaps="handled">
              <Field label="Medicine ID *" value={medicineId} onChangeText={setMedicineId} placeholder="e.g. 1" keyboardType="number-pad" />
              <Field label="Batch number *" value={batchNumber} onChangeText={setBatchNumber} placeholder="e.g. AMX-2407" />
              <Field label="Expiry date (YYYY-MM-DD) *" value={expiryDate} onChangeText={setExpiryDate} placeholder="2027-05-30" />
              <View style={styles.row2}>
                <View style={{ flex: 1 }}><Field label="Buying price (TZS)" value={buyingPrice} onChangeText={setBuyingPrice} placeholder="2000" keyboardType="numeric" /></View>
                <View style={{ width: 12 }} />
                <View style={{ flex: 1 }}><Field label="Selling price (TZS) *" value={sellingPrice} onChangeText={setSellingPrice} placeholder="3000" keyboardType="numeric" /></View>
              </View>
              <Field label="Quantity *" value={quantity} onChangeText={setQuantity} placeholder="50" keyboardType="number-pad" />
              <Pressable style={[styles.saveBtn, saving && { opacity: 0.7 }]} onPress={submitBatch} disabled={saving}>
                <Text style={styles.saveBtnText}>{saving ? 'Saving...' : 'Save Batch'}</Text>
              </Pressable>
            </ScrollView>
          </View>
        </View>
      </Modal>
    </SafeAreaView>
  );
}

function Field(props: { label: string; value: string; onChangeText: (v: string) => void; placeholder?: string; keyboardType?: any }) {
  return (
    <View style={{ marginBottom: spacing.md }}>
      <Text style={styles.fieldLabel}>{props.label}</Text>
      <TextInput
        style={styles.fieldInput}
        value={props.value}
        onChangeText={props.onChangeText}
        placeholder={props.placeholder}
        placeholderTextColor={colors.textSubtle}
        keyboardType={props.keyboardType}
        autoCapitalize="none"
      />
    </View>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.bg },
  header: { padding: spacing.lg, paddingBottom: spacing.sm, flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start' },
  title: { ...typography.h1, color: colors.text },
  subtitle: { ...typography.small, color: colors.textMuted, marginTop: 2, maxWidth: 240 },
  addBtn: { backgroundColor: colors.primary, paddingHorizontal: 16, minHeight: 44, borderRadius: radii.md, alignItems: 'center', justifyContent: 'center' },
  addBtnText: { color: colors.white, fontWeight: '700' },
  searchWrap: { paddingHorizontal: spacing.lg, marginBottom: spacing.sm },
  search: { backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.borderStrong, borderRadius: radii.md, paddingHorizontal: 14, minHeight: 48, color: colors.text },
  chips: { paddingHorizontal: spacing.lg, paddingBottom: spacing.sm, gap: spacing.sm },
  chip: { paddingHorizontal: 14, minHeight: 40, borderRadius: radii.pill, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border, alignItems: 'center', justifyContent: 'center' },
  chipActive: { backgroundColor: colors.primarySoft, borderColor: colors.primary },
  chipText: { ...typography.smallMedium, color: colors.textMuted },
  chipTextActive: { color: colors.primaryDark },
  group: { backgroundColor: colors.surface, borderRadius: radii.lg, borderWidth: 1, borderColor: colors.border, marginBottom: spacing.md, overflow: 'hidden' },
  groupHeader: { padding: spacing.lg, backgroundColor: colors.mint, borderBottomWidth: 1, borderBottomColor: colors.border, flexDirection: 'row', alignItems: 'flex-start' },
  medName: { ...typography.h3, color: colors.text },
  medStrength: { color: colors.textMuted, fontWeight: '500' },
  medMeta: { ...typography.small, color: colors.textSubtle, marginTop: 4 },
  medId: { ...typography.caption, color: colors.textSubtle, backgroundColor: colors.surface, paddingHorizontal: 8, paddingVertical: 4, borderRadius: 6 },
  noBatch: { ...typography.small, color: colors.textSubtle, padding: spacing.lg },
  batchRow: { padding: spacing.lg, borderTopWidth: 1, borderTopColor: colors.border },
  batchTop: { flexDirection: 'row', alignItems: 'center', gap: 8, flexWrap: 'wrap' },
  batchNo: { ...typography.bodyMedium, color: colors.text },
  batchExpiry: { ...typography.small, color: colors.textMuted },
  batchBottom: { flexDirection: 'row', gap: spacing.lg, marginTop: 8, flexWrap: 'wrap' },
  batchQty: { ...typography.small, color: colors.textMuted },
  batchPrice: { ...typography.small, color: colors.textSubtle },
  batchSell: { ...typography.small, color: colors.primary, fontWeight: '600' },
  expiredNote: { ...typography.small, color: colors.danger, marginTop: 8 },
  empty: { ...typography.body, color: colors.textMuted, textAlign: 'center', padding: spacing['3xl'] },

  modalRoot: { flex: 1, justifyContent: 'flex-end' },
  backdrop: { ...StyleSheet.absoluteFillObject, backgroundColor: colors.overlay },
  sheet: { backgroundColor: colors.surface, borderTopLeftRadius: radii.xl, borderTopRightRadius: radii.xl, padding: spacing.lg, paddingBottom: spacing['3xl'], maxHeight: '90%' },
  handle: { alignSelf: 'center', width: 44, height: 5, borderRadius: 3, backgroundColor: colors.borderStrong, marginBottom: spacing.md },
  sheetTitle: { ...typography.h2, color: colors.text },
  sheetSub: { ...typography.small, color: colors.textMuted, marginTop: 4, marginBottom: spacing.lg },
  fieldLabel: { ...typography.smallMedium, color: colors.text, marginBottom: 6 },
  fieldInput: { borderWidth: 1, borderColor: colors.borderStrong, borderRadius: radii.md, paddingHorizontal: 14, minHeight: 48, color: colors.text, backgroundColor: colors.bg },
  row2: { flexDirection: 'row' },
  saveBtn: { backgroundColor: colors.primary, minHeight: 52, borderRadius: radii.md, alignItems: 'center', justifyContent: 'center', marginTop: spacing.sm },
  saveBtnText: { color: colors.white, fontWeight: '700', fontSize: 16 },
});
