import React from 'react';
import { Linking, Modal, Platform, Pressable, ScrollView, Share, StyleSheet, Text, View } from 'react-native';
import { colors, radii, shadows, spacing, typography } from '../theme/tokens';
import type { SaleReceipt } from '../types';

type Props = {
  visible: boolean;
  sale: SaleReceipt | null;
  onClose: () => void;
};

function formatMoney(n: number) {
  return `TZS ${Number(n).toLocaleString()}`;
}

function formatReceiptText(sale: SaleReceipt): string {
  const dt = new Date(sale.created_at);
  const date = dt.toLocaleDateString('en-GB');
  const time = dt.toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' });
  const lines = [
    'KAJIPharm',
    'Dar es Salaam, Tanzania',
    '------------------------',
    `Receipt: ${sale.receipt_no}`,
    `Date: ${date} ${time}`,
    `Cashier: ${sale.cashier_name}`,
    '------------------------',
    ...sale.items.map((it) => {
      const left = `${it.name}${it.strength ? ' ' + it.strength : ''} x${it.quantity}`;
      const right = `${Number(it.line_total).toLocaleString()}`;
      return `${left.padEnd(22).slice(0, 22)} ${right.padStart(7)}`;
    }),
    '------------------------',
    `TOTAL    ${formatMoney(sale.total)}`,
    `Paid (${sale.payment.method.toUpperCase()}) ${formatMoney(sale.total)}`,
    ...(sale.payment.reference ? [`Ref: ${sale.payment.reference}`] : []),
    ...(sale.sync_status === 'pending' ? ['Status: PENDING SYNC'] : []),
    '------------------------',
    'Thank you - Get well soon!',
  ];
  return lines.join('\n');
}

export function ReceiptModal({ visible, sale, onClose }: Props) {
  if (!sale) return null;
  const text = formatReceiptText(sale);

  const shareWhatsApp = async () => {
    const url = `whatsapp://send?text=${encodeURIComponent(text)}`;
    const can = await Linking.canOpenURL(url);
    if (can) {
      await Linking.openURL(url);
    } else {
      // fallback to system share
      await Share.share({ message: text });
    }
  };

  const shareGeneric = async () => {
    await Share.share({ message: text, title: `Receipt ${sale.receipt_no}` });
  };

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
      <View style={styles.root}>
        <Pressable style={styles.backdrop} onPress={onClose} />
        <View style={styles.card}>
          <ScrollView contentContainerStyle={{ paddingBottom: 8 }}>
            <View style={styles.successIcon}><Text style={styles.successIconText}>✓</Text></View>
            <Text style={styles.title}>Sale Complete</Text>
            <Text style={styles.subtitle}>{sale.receipt_no}</Text>

            <View style={styles.receiptBlock}>
              <Text style={styles.receiptText}>{text}</Text>
            </View>
          </ScrollView>

          <View style={styles.actions}>
            <Pressable style={styles.primaryBtn} onPress={shareWhatsApp} accessibilityRole="button">
              <Text style={styles.primaryBtnText}>Share on WhatsApp</Text>
            </Pressable>
            <Pressable style={styles.secondaryBtn} onPress={shareGeneric} accessibilityRole="button">
              <Text style={styles.secondaryBtnText}>Copy / Share Receipt</Text>
            </Pressable>
            <Pressable style={styles.tertiaryBtn} onPress={onClose} accessibilityRole="button">
              <Text style={styles.tertiaryBtnText}>Done</Text>
            </Pressable>
          </View>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, justifyContent: 'center', padding: spacing.lg },
  backdrop: { ...StyleSheet.absoluteFillObject, backgroundColor: colors.overlay },
  card: {
    backgroundColor: colors.surface,
    borderRadius: radii.xl,
    padding: spacing.xl,
    maxHeight: '90%',
    ...shadows.sheet,
  },
  successIcon: {
    width: 56,
    height: 56,
    borderRadius: 28,
    backgroundColor: colors.successSoft,
    alignSelf: 'center',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: spacing.md,
  },
  successIconText: { color: colors.success, fontSize: 28, fontWeight: '700' },
  title: { ...typography.h1, textAlign: 'center', color: colors.text },
  subtitle: { ...typography.small, textAlign: 'center', color: colors.textSubtle, marginTop: 4, marginBottom: spacing.lg },
  receiptBlock: {
    backgroundColor: colors.surfaceAlt,
    borderRadius: radii.md,
    padding: spacing.lg,
    borderWidth: 1,
    borderColor: colors.border,
    borderStyle: 'dashed',
  },
  receiptText: {
    fontFamily: Platform.select({ ios: 'Menlo', android: 'monospace', default: 'monospace' }),
    fontSize: 12,
    lineHeight: 18,
    color: colors.text,
  },
  actions: { marginTop: spacing.lg, gap: spacing.sm },
  primaryBtn: { backgroundColor: colors.primary, minHeight: 50, borderRadius: radii.md, alignItems: 'center', justifyContent: 'center' },
  primaryBtnText: { color: colors.white, fontWeight: '700', fontSize: 15 },
  secondaryBtn: { backgroundColor: colors.primarySoft, minHeight: 48, borderRadius: radii.md, alignItems: 'center', justifyContent: 'center' },
  secondaryBtnText: { color: colors.primaryDark, fontWeight: '700', fontSize: 15 },
  tertiaryBtn: { minHeight: 44, alignItems: 'center', justifyContent: 'center' },
  tertiaryBtnText: { color: colors.textMuted, fontWeight: '600', fontSize: 15 },
});
