import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { colors, radii, typography } from '../theme/tokens';

type Props = {
  expiryDate?: string;
  quantity?: number;
  reorderLevel?: number;
  kind?: 'expiry' | 'stock';
};

type Variant = { label: string; fg: string; bg: string };

export function getExpiryVariant(expiryDate?: string): Variant {
  if (!expiryDate) return { label: 'No expiry', fg: colors.textMuted, bg: colors.surfaceAlt };
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const exp = new Date(expiryDate);
  exp.setHours(0, 0, 0, 0);
  const daysLeft = Math.ceil((exp.getTime() - today.getTime()) / 86400000);

  if (daysLeft < 0) return { label: 'Expired', fg: colors.danger, bg: colors.dangerSoft };
  if (daysLeft <= 30) return { label: `Expires in ${daysLeft}d`, fg: colors.warning, bg: colors.warningSoft };
  const d = exp.toLocaleDateString('en-GB', { month: 'short', year: 'numeric' });
  return { label: `Exp ${d}`, fg: colors.success, bg: colors.successSoft };
}

export function getStockVariant(quantity: number = 0, reorderLevel: number = 0): Variant {
  if (quantity <= 0) return { label: 'Out of stock', fg: colors.danger, bg: colors.dangerSoft };
  if (quantity <= reorderLevel) return { label: `Low: ${quantity} left`, fg: colors.warning, bg: colors.warningSoft };
  return { label: `${quantity} in stock`, fg: colors.success, bg: colors.successSoft };
}

export function ExpiryBadge({ expiryDate, quantity = 0, reorderLevel = 0, kind = 'expiry' }: Props) {
  const v = kind === 'stock' ? getStockVariant(quantity, reorderLevel) : getExpiryVariant(expiryDate);
  return (
    <View style={[styles.pill, { backgroundColor: v.bg }]}> 
      <Text style={[styles.text, { color: v.fg }]} numberOfLines={1}>{v.label}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  pill: {
    alignSelf: 'flex-start',
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: radii.pill,
  },
  text: {
    ...typography.smallMedium,
    fontSize: 12,
  },
});
