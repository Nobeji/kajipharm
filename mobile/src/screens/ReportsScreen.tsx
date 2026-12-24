import React, { useCallback, useState } from 'react';
import { Pressable, RefreshControl, SafeAreaView, ScrollView, Share, StyleSheet, Text, View } from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import { colors, radii, spacing, typography } from '../theme/tokens';
import { api } from '../api/client';
import { useAuth } from '../store/auth';

type Period = 'daily' | 'weekly' | 'monthly';

export function ReportsScreen() {
  const { user } = useAuth();
  const isAdmin = user?.role === 'admin';
  const [period, setPeriod] = useState<Period>('daily');
  const [rows, setRows] = useState<any[]>([]);
  const [loading, setLoading] = useState(false);

  const load = async (p: Period = period) => {
    setLoading(true);
    try {
      const res = await api.get<{ rows: any[] }>(`/api/reports/summary?period=${p}`);
      setRows(res.rows || []);
    } catch {
      // keep stale
    } finally {
      setLoading(false);
    }
  };

  useFocusEffect(useCallback(() => { load(period); }, [period]));

  const onChangePeriod = (p: Period) => {
    setPeriod(p);
    load(p);
  };

  const exportCsv = async () => {
    const header = ['period_start', 'receipts', 'total_sales', 'total_discount', ...(isAdmin ? ['profit'] : [])];
    const lines = [header.join(',')];
    for (const r of rows) {
      lines.push(header.map((k) => JSON.stringify(r[k] ?? '')).join(','));
    }
    const csv = lines.join('\n');
    await Share.share({ message: csv, title: `KAJIPharm-${period}-report.csv` });
  };

  const totals = rows.reduce(
    (acc, r) => {
      acc.sales += Number(r.total_sales || 0);
      acc.receipts += Number(r.receipts || 0);
      acc.profit += Number(r.profit || 0);
      return acc;
    },
    { sales: 0, receipts: 0, profit: 0 }
  );

  const periods: Period[] = ['daily', 'weekly', 'monthly'];

  return (
    <SafeAreaView style={styles.safe}>
      <ScrollView
        style={{ flex: 1 }}
        contentContainerStyle={styles.content}
        refreshControl={<RefreshControl refreshing={loading} onRefresh={() => load(period)} tintColor={colors.primary} />}
      >
        <View style={styles.header}>
          <View>
            <Text style={styles.title}>Reports</Text>
            <Text style={styles.subtitle}>Sales summary for KAJIPharm</Text>
          </View>
          <Pressable style={styles.exportBtn} onPress={exportCsv}>
            <Text style={styles.exportBtnText}>Export CSV</Text>
          </Pressable>
        </View>

        <View style={styles.segment}>
          {periods.map((p) => {
            const active = p === period;
            return (
              <Pressable key={p} onPress={() => onChangePeriod(p)} style={[styles.segmentBtn, active && styles.segmentBtnActive]}>
                <Text style={[styles.segmentText, active && styles.segmentTextActive]}>{p[0].toUpperCase() + p.slice(1)}</Text>
              </Pressable>
            );
          })}
        </View>

        <View style={styles.summaryRow}>
          <SummaryCard label="Total Sales" value={`TZS ${totals.sales.toLocaleString()}`} tone="primary" />
          <SummaryCard label="Receipts" value={String(totals.receipts)} />
        </View>
        {isAdmin && (
          <View style={styles.summaryRow}>
            <SummaryCard label="Profit" value={`TZS ${totals.profit.toLocaleString()}`} tone="primary" />
            <SummaryCard label="Period" value={period} />
          </View>
        )}

        <Text style={styles.sectionTitle}>Breakdown</Text>
        <View style={styles.table}>
          <View style={[styles.row, styles.rowHeader]}>
            <Text style={[styles.cell, styles.cellDate, styles.headerText]}>Period</Text>
            <Text style={[styles.cell, styles.cellNum, styles.headerText]}>Receipts</Text>
            <Text style={[styles.cell, styles.cellNum, styles.headerText]}>Sales</Text>
            {isAdmin && <Text style={[styles.cell, styles.cellNum, styles.headerText]}>Profit</Text>}
          </View>
          {rows.map((r, idx) => {
            const d = new Date(r.period_start);
            const label = period === 'monthly'
              ? d.toLocaleDateString('en-GB', { month: 'short', year: 'numeric' })
              : d.toLocaleDateString('en-GB', { day: '2-digit', month: 'short' });
            return (
              <View key={idx} style={[styles.row, idx % 2 === 1 && styles.rowAlt]}>
                <Text style={[styles.cell, styles.cellDate]}>{label}</Text>
                <Text style={[styles.cell, styles.cellNum]}>{r.receipts}</Text>
                <Text style={[styles.cell, styles.cellNum]}>{Number(r.total_sales).toLocaleString()}</Text>
                {isAdmin && <Text style={[styles.cell, styles.cellNum, { color: colors.primary }]}>{Number(r.profit || 0).toLocaleString()}</Text>}
              </View>
            );
          })}
          {rows.length === 0 && !loading && (
            <Text style={styles.empty}>No sales data for this period yet.</Text>
          )}
        </View>

        <Text style={styles.note}>
          Tip: Export CSV opens the system share sheet. Save to Files or send via WhatsApp/email for accounting.
        </Text>
      </ScrollView>
    </SafeAreaView>
  );
}

function SummaryCard({ label, value, tone }: { label: string; value: string; tone?: 'primary' }) {
  return (
    <View style={[styles.card, tone === 'primary' && styles.cardPrimary]}>
      <Text style={styles.cardLabel}>{label}</Text>
      <Text style={[styles.cardValue, tone === 'primary' && { color: colors.primaryDark }]} numberOfLines={1} adjustsFontSizeToFit>
        {value}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.bg },
  content: { padding: spacing.lg, paddingBottom: spacing['4xl'] },
  header: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: spacing.lg },
  title: { ...typography.h1, color: colors.text },
  subtitle: { ...typography.small, color: colors.textMuted, marginTop: 2 },
  exportBtn: { backgroundColor: colors.primarySoft, paddingHorizontal: 14, minHeight: 44, borderRadius: radii.md, alignItems: 'center', justifyContent: 'center', borderWidth: 1, borderColor: '#99F6E4' },
  exportBtnText: { color: colors.primaryDark, fontWeight: '700', fontSize: 13 },
  segment: { flexDirection: 'row', backgroundColor: colors.surfaceAlt, borderRadius: radii.md, padding: 4, marginBottom: spacing.lg },
  segmentBtn: { flex: 1, minHeight: 42, borderRadius: 8, alignItems: 'center', justifyContent: 'center' },
  segmentBtnActive: { backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border },
  segmentText: { ...typography.bodyMedium, color: colors.textMuted },
  segmentTextActive: { color: colors.primary, fontWeight: '700' },
  summaryRow: { flexDirection: 'row', gap: spacing.md, marginBottom: spacing.md },
  card: { flex: 1, backgroundColor: colors.surface, borderRadius: radii.lg, padding: spacing.lg, borderWidth: 1, borderColor: colors.border },
  cardPrimary: { backgroundColor: colors.mint },
  cardLabel: { ...typography.small, color: colors.textMuted, marginBottom: 6 },
  cardValue: { ...typography.h2, color: colors.text },
  sectionTitle: { ...typography.h2, color: colors.text, marginTop: spacing.lg, marginBottom: spacing.md },
  table: { backgroundColor: colors.surface, borderRadius: radii.lg, borderWidth: 1, borderColor: colors.border, overflow: 'hidden' },
  row: { flexDirection: 'row', paddingHorizontal: spacing.md, paddingVertical: spacing.md, borderTopWidth: 1, borderTopColor: colors.border },
  rowHeader: { backgroundColor: colors.surfaceAlt, borderTopWidth: 0 },
  rowAlt: { backgroundColor: '#FCFDFE' },
  cell: { ...typography.small, color: colors.text },
  cellDate: { flex: 1.2 },
  cellNum: { flex: 1, textAlign: 'right' },
  headerText: { fontWeight: '700', color: colors.textMuted },
  empty: { ...typography.body, color: colors.textMuted, padding: spacing.xl, textAlign: 'center' },
  note: { ...typography.small, color: colors.textSubtle, marginTop: spacing.lg, lineHeight: 20 },
});
