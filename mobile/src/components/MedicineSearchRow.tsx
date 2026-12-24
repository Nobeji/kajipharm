import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { colors, radii, spacing, typography } from '../theme/tokens';
import { ExpiryBadge } from './ExpiryBadge';
import type { MedicineSearchResult } from '../types';

type Props = {
  item: MedicineSearchResult;
  mode: 'pos' | 'inventory';
  cartQty?: number;
  onAdd?: () => void;
  onDecrement?: () => void;
  onPress?: () => void;
};

export function MedicineSearchRow({ item, mode, cartQty = 0, onAdd, onDecrement, onPress }: Props) {
  const outOfStock = (item.batch?.quantity ?? item.total_quantity) <= 0;
  const price = item.batch?.selling_price ?? 0;

  return (
    <Pressable
      onPress={onPress}
      style={({ pressed }) => [styles.row, pressed && styles.pressed, outOfStock && mode === 'pos' && styles.dimmed]}
      accessibilityRole="button"
    >
      <View style={styles.avatar}>
        <Text style={styles.avatarText}>{item.name.charAt(0).toUpperCase()}</Text>
      </View>

      <View style={styles.middle}>
        <View style={styles.nameLine}>
          <Text style={styles.name} numberOfLines={1}>{item.name}</Text>
          {item.strength ? <Text style={styles.strength} numberOfLines={1}> {item.strength}</Text> : null}
        </View>
        <Text style={styles.meta} numberOfLines={1}>
          {item.form || 'Medicine'}{item.batch?.batch_number ? ` · B#${item.batch.batch_number}` : ''}
        </Text>
        <View style={styles.badgeRow}>
          {item.batch?.expiry_date ? <ExpiryBadge expiryDate={item.batch.expiry_date} kind="expiry" /> : null}
          {mode === 'inventory' ? (
            <ExpiryBadge quantity={item.total_quantity} reorderLevel={item.reorder_level} kind="stock" />
          ) : null}
        </View>
        <Text style={styles.price}>
          TZS {Number(price).toLocaleString()} <Text style={styles.stock}> · Stock: {item.batch?.quantity ?? item.total_quantity}</Text>
        </Text>
      </View>

      <View style={styles.right}>
        {mode === 'pos' ? (
          cartQty > 0 ? (
            <View style={styles.stepper}>
              <Pressable onPress={onDecrement} style={styles.stepBtn} accessibilityLabel={`Decrease ${item.name}`}>
                <Text style={styles.stepBtnText}>−</Text>
              </Pressable>
              <Text style={styles.qty}>{cartQty}</Text>
              <Pressable onPress={onAdd} style={[styles.stepBtn, styles.stepBtnPrimary]} accessibilityLabel={`Increase ${item.name}`}>
                <Text style={[styles.stepBtnText, styles.stepBtnPrimaryText]}>+</Text>
              </Pressable>
            </View>
          ) : (
            <Pressable
              onPress={onAdd}
              disabled={outOfStock}
              style={[styles.addBtn, outOfStock && styles.addBtnDisabled]}
              accessibilityLabel={`Add ${item.name}`}
            >
              <Text style={[styles.addBtnText, outOfStock && styles.addBtnTextDisabled]}>Add</Text>
            </Pressable>
          )
        ) : (
          <Text style={styles.chevron}>›</Text>
        )}
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: spacing.md,
    paddingHorizontal: spacing.lg,
    backgroundColor: colors.surface,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
    minHeight: 88,
  },
  pressed: { backgroundColor: colors.surfaceAlt },
  dimmed: { opacity: 0.55 },
  avatar: {
    width: 42,
    height: 42,
    borderRadius: 12,
    backgroundColor: colors.primarySoft,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: spacing.md,
  },
  avatarText: { color: colors.primary, fontWeight: '700', fontSize: 16 },
  middle: { flex: 1, paddingRight: spacing.sm },
  nameLine: { flexDirection: 'row', alignItems: 'baseline' },
  name: { ...typography.h3, color: colors.text, flexShrink: 1 },
  strength: { ...typography.small, color: colors.textMuted },
  meta: { ...typography.small, color: colors.textSubtle, marginTop: 2 },
  badgeRow: { flexDirection: 'row', gap: 6, marginTop: 6, flexWrap: 'wrap' },
  price: { ...typography.bodyMedium, color: colors.primary, marginTop: 6 },
  stock: { ...typography.small, color: colors.textSubtle, fontWeight: '400' },
  right: { justifyContent: 'center', alignItems: 'flex-end', minWidth: 84 },
  addBtn: {
    minHeight: 44,
    minWidth: 72,
    paddingHorizontal: 16,
    borderRadius: radii.md,
    backgroundColor: colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  addBtnDisabled: { backgroundColor: colors.surfaceAlt, borderWidth: 1, borderColor: colors.border },
  addBtnText: { color: colors.white, fontWeight: '700', fontSize: 14 },
  addBtnTextDisabled: { color: colors.textSubtle },
  stepper: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  stepBtn: {
    width: 40,
    height: 40,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: colors.borderStrong,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.surface,
  },
  stepBtnPrimary: { backgroundColor: colors.primary, borderColor: colors.primary },
  stepBtnText: { fontSize: 20, color: colors.text, fontWeight: '600', lineHeight: 22 },
  stepBtnPrimaryText: { color: colors.white },
  qty: { ...typography.bodyMedium, minWidth: 18, textAlign: 'center', color: colors.text },
  chevron: { fontSize: 28, color: colors.textSubtle, paddingLeft: 8 },
});
