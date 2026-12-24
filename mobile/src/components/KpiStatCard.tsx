import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { colors, radii, shadows, spacing, typography } from '../theme/tokens';

type Tone = 'default' | 'primary' | 'warning' | 'danger';

type Props = {
  label: string;
  value: string;
  subtext?: string;
  icon: React.ReactNode;
  tone?: Tone;
  onPress?: () => void;
};

const toneMap: Record<Tone, { iconBg: string; iconFg: string }> = {
  default: { iconBg: colors.surfaceAlt, iconFg: colors.textMuted },
  primary: { iconBg: colors.primarySoft, iconFg: colors.primary },
  warning: { iconBg: colors.warningSoft, iconFg: colors.warning },
  danger: { iconBg: colors.dangerSoft, iconFg: colors.danger },
};

export function KpiStatCard({ label, value, subtext, icon, tone = 'default', onPress }: Props) {
  const t = toneMap[tone];
  const content = (
    <View style={styles.card}>
      <View style={styles.topRow}>
        <View style={[styles.iconWrap, { backgroundColor: t.iconBg }]}>
          <Text style={[styles.iconText, { color: t.iconFg }]}>{icon}</Text>
        </View>
      </View>
      <Text style={styles.label} numberOfLines={1}>{label}</Text>
      <Text style={styles.value} numberOfLines={1} adjustsFontSizeToFit>{value}</Text>
      {subtext ? <Text style={styles.subtext} numberOfLines={1}>{subtext}</Text> : null}
    </View>
  );

  if (onPress) {
    return (
      <Pressable onPress={onPress} style={({ pressed }) => [styles.pressable, pressed && styles.pressed]} accessibilityRole="button">
        {content}
      </Pressable>
    );
  }
  return <View style={styles.pressable}>{content}</View>;
}

const styles = StyleSheet.create({
  pressable: { flex: 1, minWidth: 140 },
  pressed: { opacity: 0.92, transform: [{ scale: 0.98 }] },
  card: {
    backgroundColor: colors.surface,
    borderRadius: radii.lg,
    padding: spacing.lg,
    minHeight: 112,
    borderWidth: 1,
    borderColor: colors.border,
    ...shadows.card,
  },
  topRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: spacing.md },
  iconWrap: {
    width: 36,
    height: 36,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  iconText: { fontSize: 16, fontWeight: '700' },
  label: { ...typography.small, color: colors.textMuted, marginBottom: 4 },
  value: { ...typography.h2, color: colors.text },
  subtext: { ...typography.small, color: colors.textSubtle, marginTop: 6 },
});
