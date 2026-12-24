import React, { useMemo, useState } from 'react';
import {
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
  KeyboardAvoidingView,
  Platform,
} from 'react-native';
import { colors, radii, shadows, spacing, typography } from '../theme/tokens';
import type { CartItem, PaymentMethod, PaymentPayload } from '../types';

type Props = {
  items: CartItem[];
  isOpen: boolean;
  onOpen: () => void;
  onClose: () => void;
  onConfirm: (payment: PaymentPayload) => Promise<void>;
  onInc: (medicineId: number) => void;
  onDec: (medicineId: number) => void;
  onClear: () => void;
  isOffline: boolean;
};

const METHODS: { id: PaymentMethod; label: string }[] = [
  { id: 'cash', label: 'Cash' },
  { id: 'mpesa', label: 'M-Pesa' },
  { id: 'mixx', label: 'Mixx by Yas' },
  { id: 'airtel', label: 'Airtel Money' },
  { id: 'insurance', label: 'Insurance' },
];

export function CheckoutSheet({ items, isOpen, onOpen, onClose, onConfirm, onInc, onDec, onClear, isOffline }: Props) {
  const [method, setMethod] = useState<PaymentMethod>('cash');
  const [reference, setReference] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const total = useMemo(
    () => items.reduce((sum, it) => sum + it.quantity * Number(it.medicine.batch?.selling_price || 0), 0),
    [items]
  );
  const itemCount = useMemo(() => items.reduce((s, it) => s + it.quantity, 0), [items]);

  if (items.length === 0) return null;

  const handleConfirm = async () => {
    setError(null);
    setSubmitting(true);
    try {
      await onConfirm({
        method,
        amount_tendered: total,
        reference: reference.trim() || undefined,
      });
      setReference('');
      setMethod('cash');
      onClose();
    } catch (e: any) {
      setError(e?.message || 'Failed to complete sale');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <>
      {/* Sticky collapsed bar */}
      <Pressable style={styles.bar} onPress={onOpen} accessibilityRole="button" accessibilityLabel="Open checkout">
        <View style={styles.barLeft}>
          <View style={styles.cartIcon}>
            <Text style={styles.cartIconText}>🛒</Text>
          </View>
          <View>
            <Text style={styles.barItems}>{itemCount} item{itemCount === 1 ? '' : 's'}</Text>
            <Text style={styles.barTotal}>TZS {total.toLocaleString()}</Text>
          </View>
        </View>
        <View style={styles.checkoutBtn}>
          <Text style={styles.checkoutBtnText}>Checkout</Text>
        </View>
      </Pressable>

      <Modal visible={isOpen} transparent animationType="slide" onRequestClose={onClose}>
        <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={styles.modalRoot}>
          <Pressable style={styles.backdrop} onPress={onClose} />
          <View style={styles.sheet}>
            <View style={styles.handle} />
            <View style={styles.sheetHeader}>
              <Text style={styles.sheetTitle}>Cart</Text>
              <Pressable onPress={onClear} hitSlop={8}>
                <Text style={styles.clearText}>Clear</Text>
              </Pressable>
            </View>

            <ScrollView style={styles.lines} contentContainerStyle={{ paddingBottom: 8 }}>
              {items.map((it) => {
                const price = Number(it.medicine.batch?.selling_price || 0);
                return (
                  <View key={it.medicine.id} style={styles.line}>
                    <View style={{ flex: 1, paddingRight: 8 }}>
                      <Text style={styles.lineName} numberOfLines={1}>{it.medicine.name}</Text>
                      <Text style={styles.lineMeta}>TZS {price.toLocaleString()} each</Text>
                    </View>
                    <View style={styles.stepper}>
                      <Pressable onPress={() => onDec(it.medicine.id)} style={styles.stepBtn}><Text style={styles.stepBtnText}>−</Text></Pressable>
                      <Text style={styles.qty}>{it.quantity}</Text>
                      <Pressable onPress={() => onInc(it.medicine.id)} style={[styles.stepBtn, styles.stepBtnPrimary]}><Text style={[styles.stepBtnText, styles.stepBtnPrimaryText]}>+</Text></Pressable>
                    </View>
                    <Text style={styles.lineTotal}>TZS {(price * it.quantity).toLocaleString()}</Text>
                  </View>
                );
              })}
            </ScrollView>

            <View style={styles.divider} />
            <View style={styles.totalRow}>
              <Text style={styles.totalLabel}>Total</Text>
              <Text style={styles.totalValue}>TZS {total.toLocaleString()}</Text>
            </View>

            <Text style={styles.sectionLabel}>Payment method</Text>
            <View style={styles.methods}>
              {METHODS.map((m) => {
                const active = method === m.id;
                return (
                  <Pressable key={m.id} onPress={() => setMethod(m.id)} style={[styles.methodChip, active && styles.methodChipActive]}>
                    <Text style={[styles.methodChipText, active && styles.methodChipTextActive]}>{m.label}</Text>
                  </Pressable>
                );
              })}
            </View>

            {(method === 'mpesa' || method === 'mixx' || method === 'airtel' || method === 'insurance') && (
              <TextInput
                style={styles.input}
                placeholder={method === 'insurance' ? 'Insurance / member reference' : 'Payment reference (optional)'}
                placeholderTextColor={colors.textSubtle}
                value={reference}
                onChangeText={setReference}
              />
            )}

            {isOffline && (
              <View style={styles.offlineBanner}>
                <Text style={styles.offlineBannerText}>Offline: sale will be queued and synced when online.</Text>
              </View>
            )}
            {error ? <Text style={styles.error}>{error}</Text> : null}

            <Pressable
              onPress={handleConfirm}
              disabled={submitting}
              style={[styles.confirmBtn, submitting && { opacity: 0.7 }]}
              accessibilityRole="button"
            >
              <Text style={styles.confirmBtnText}>
                {submitting ? 'Processing...' : `Confirm Sale · TZS ${total.toLocaleString()}`}
              </Text>
            </Pressable>
          </View>
        </KeyboardAvoidingView>
      </Modal>
    </>
  );
}

const styles = StyleSheet.create({
  bar: {
    position: 'absolute',
    left: spacing.lg,
    right: spacing.lg,
    bottom: spacing.lg,
    backgroundColor: colors.surface,
    borderRadius: radii.xl,
    padding: spacing.md,
    paddingLeft: spacing.lg,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    borderWidth: 1,
    borderColor: colors.border,
    ...shadows.float,
  },
  barLeft: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  cartIcon: { width: 40, height: 40, borderRadius: 12, backgroundColor: colors.primarySoft, alignItems: 'center', justifyContent: 'center' },
  cartIconText: { fontSize: 18 },
  barItems: { ...typography.small, color: colors.textMuted },
  barTotal: { ...typography.h3, color: colors.text },
  checkoutBtn: { backgroundColor: colors.primary, paddingHorizontal: 20, minHeight: 48, borderRadius: radii.md, alignItems: 'center', justifyContent: 'center' },
  checkoutBtnText: { color: colors.white, fontWeight: '700', fontSize: 15 },

  modalRoot: { flex: 1, justifyContent: 'flex-end' },
  backdrop: { ...StyleSheet.absoluteFillObject, backgroundColor: colors.overlay },
  sheet: {
    backgroundColor: colors.surface,
    borderTopLeftRadius: radii.xl,
    borderTopRightRadius: radii.xl,
    padding: spacing.lg,
    paddingBottom: spacing['2xl'],
    maxHeight: '88%',
    ...shadows.sheet,
  },
  handle: { alignSelf: 'center', width: 44, height: 5, borderRadius: 3, backgroundColor: colors.borderStrong, marginBottom: spacing.md },
  sheetHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: spacing.md },
  sheetTitle: { ...typography.h2, color: colors.text },
  clearText: { ...typography.bodyMedium, color: colors.danger },
  lines: { maxHeight: 260 },
  line: { flexDirection: 'row', alignItems: 'center', paddingVertical: spacing.sm, borderBottomWidth: 1, borderBottomColor: colors.border },
  lineName: { ...typography.bodyMedium, color: colors.text },
  lineMeta: { ...typography.small, color: colors.textSubtle, marginTop: 2 },
  stepper: { flexDirection: 'row', alignItems: 'center', gap: 6, marginHorizontal: 8 },
  stepBtn: { width: 36, height: 36, borderRadius: 8, borderWidth: 1, borderColor: colors.borderStrong, alignItems: 'center', justifyContent: 'center' },
  stepBtnPrimary: { backgroundColor: colors.primary, borderColor: colors.primary },
  stepBtnText: { fontSize: 18, color: colors.text, fontWeight: '600' },
  stepBtnPrimaryText: { color: colors.white },
  qty: { ...typography.bodyMedium, minWidth: 16, textAlign: 'center' },
  lineTotal: { ...typography.bodyMedium, color: colors.text, width: 90, textAlign: 'right' },
  divider: { height: 1, backgroundColor: colors.border, marginVertical: spacing.md },
  totalRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: spacing.lg },
  totalLabel: { ...typography.h3, color: colors.textMuted },
  totalValue: { fontSize: 24, fontWeight: '700', color: colors.text },
  sectionLabel: { ...typography.smallMedium, color: colors.textMuted, marginBottom: spacing.sm, textTransform: 'uppercase', letterSpacing: 0.5 },
  methods: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm, marginBottom: spacing.md },
  methodChip: { paddingHorizontal: 14, minHeight: 44, borderRadius: radii.pill, borderWidth: 1, borderColor: colors.borderStrong, backgroundColor: colors.surface, alignItems: 'center', justifyContent: 'center' },
  methodChipActive: { backgroundColor: colors.primarySoft, borderColor: colors.primary },
  methodChipText: { ...typography.smallMedium, color: colors.textMuted },
  methodChipTextActive: { color: colors.primaryDark },
  input: { borderWidth: 1, borderColor: colors.borderStrong, borderRadius: radii.md, paddingHorizontal: 14, minHeight: 48, color: colors.text, backgroundColor: colors.bg, marginBottom: spacing.md },
  offlineBanner: { backgroundColor: colors.warningSoft, padding: spacing.md, borderRadius: radii.md, marginBottom: spacing.md },
  offlineBannerText: { ...typography.small, color: colors.warning },
  error: { ...typography.small, color: colors.danger, marginBottom: spacing.sm },
  confirmBtn: { backgroundColor: colors.primary, minHeight: 52, borderRadius: radii.md, alignItems: 'center', justifyContent: 'center', marginTop: spacing.sm },
  confirmBtnText: { color: colors.white, fontWeight: '700', fontSize: 16 },
});
