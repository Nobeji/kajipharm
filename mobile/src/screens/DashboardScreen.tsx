import React, { useCallback, useEffect, useState } from 'react';
import { Pressable, RefreshControl, SafeAreaView, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useFocusEffect, useNavigation } from '@react-navigation/native';
import { colors, radii, spacing, typography } from '../theme/tokens';
import { useAuth } from '../store/auth';
import { api } from '../api/client';
import { KpiStatCard } from '../components/KpiStatCard';
import { ExpiryBadge } from '../components/ExpiryBadge';
import { getPendingSales, syncPendingSales } from '../store/offline';
import type { DashboardStats } from '../types';

export function DashboardScreen() {
  const { user, logout } = useAuth();
  const nav = useNavigation<any>();
  const [stats, setStats] = useState<DashboardStats | null>(null);
  const [loading, setLoading] = useState(false);
  const [pendingCount, setPendingCount] = useState(0);
  const [syncMsg, setSyncMsg] = useState<string | null>(null);

  const load = async () => {
    setLoading(true);
    try {
      const [res, pending] = await Promise.all([
        api.get<{ stats: DashboardStats }>('/api/reports/dashboard'),
        getPendingSales(),
      ]);
      setStats(res.stats);
      setPendingCount(pending.length);
    } catch (e) {
      // keep stale data; in production show toast
    } finally {
      setLoading(false);
    }
  };

  useFocusEffect(useCallback(() => { load(); }, []));

  const handleSync = async () => {
    setSyncMsg('Syncing...');
    const r = await syncPendingSales();
    setPendingCount(r.remaining);
    setSyncMsg(r.errors.length ? `Synced ${r.synced}. ${r.errors[0]}` : `Synced ${r.synced} sale(s).`);
    await load();
    setTimeout(() => setSyncMsg(null), 2500);
  };

  const isAdmin = user?.role === 'admin';

  return (
    <SafeAreaView style={styles.safe}>
      <ScrollView
        style={styles.container}
        contentContainerStyle={styles.content}
        refreshControl={<RefreshControl refreshing={loading} onRefresh={load} tintColor={colors.primary} />}
      >
        <View style={styles.header}>
          <View>
            <Text style={styles.brand}>KAJIPharm</Text>
            <Text style={styles.greeting}>Good day, {user?.name?.split(' ')[0] || 'Team'}</Text>
          </View>
          <View style={styles.headerRight}>
            <Pressable onPress={handleSync} style={styles.syncChip}>
              <View style={[styles.dot, { backgroundColor: pendingCount > 0 ? colors.warning : colors.success }]} />
              <Text style={styles.syncText}>{pendingCount > 0 ? `Pending ${pendingCount}` : 'Online'}</Text>
            </Pressable>
            <Pressable onPress={logout} style={styles.avatar}>
              <Text style={styles.avatarText}>{(user?.name || 'U').charAt(0).toUpperCase()}</Text>
            </Pressable>
          </View>
        </View>
        {syncMsg ? <Text style={styles.syncMsg}>{syncMsg}</Text> : null}

        <View style={styles.grid}>
          <KpiStatCard
            label="Today's Sales"
            value={`TZS ${(stats?.today_sales || 0).toLocaleString()}`}
            subtext="Completed sales today"
            icon="TSh"
            tone="primary"
          />
          <KpiStatCard
            label="Receipts"
            value={String(stats?.receipt_count || 0)}
            subtext="Transactions today"
            icon="#"
            tone="default"
          />
        </View>
        <View style={styles.grid}>
          {isAdmin && (
            <KpiStatCard
              label="Profit"
              value={`TZS ${(stats?.profit || 0).toLocaleString()}`}
              subtext="Admin only"
              icon="↑"
              tone="primary"
            />
          )}
          <KpiStatCard
            label="Low Stock"
            value={String(stats?.low_stock_count || 0)}
            subtext="Items at or below reorder"
            icon="!"
            tone={(stats?.low_stock_count || 0) > 0 ? 'warning' : 'default'}
            onPress={() => nav.navigate('Stock')}
          />
        </View>

        <View style={styles.sectionHeader}>
          <Text style={styles.sectionTitle}>Expiry Alerts (FEFO)</Text>
          <Pressable onPress={() => nav.navigate('Stock')}><Text style={styles.link}>See all</Text></Pressable>
        </View>

        <View style={styles.alertCard}>
          {(stats?.expiry_alerts || []).length === 0 ? (
            <Text style={styles.empty}>No expiry alerts. Stock looks healthy.</Text>
          ) : (
            (stats?.expiry_alerts || []).map((a, idx) => (
              <View key={`${a.medicine_id}-${a.batch_number}-${idx}`} style={[styles.alertRow, idx > 0 && styles.alertRowBorder]}>
                <View style={{ flex: 1 }}>
                  <Text style={styles.alertName} numberOfLines={1}>{a.medicine_name}</Text>
                  <Text style={styles.alertMeta}>Batch {a.batch_number} · Qty {a.quantity}</Text>
                </View>
                <ExpiryBadge expiryDate={a.expiry_date} kind="expiry" />
              </View>
            ))
          )}
        </View>

        <Text style={styles.sectionTitle}>Quick Actions</Text>
        <View style={styles.actions}>
          <Pressable style={styles.primaryAction} onPress={() => nav.navigate('POS')}>
            <Text style={styles.primaryActionText}>+ New Sale</Text>
          </Pressable>
          <Pressable style={styles.secondaryAction} onPress={() => nav.navigate('Stock')}>
            <Text style={styles.secondaryActionText}>+ Add Stock</Text>
          </Pressable>
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.bg },
  container: { flex: 1 },
  content: { padding: spacing.lg, paddingBottom: spacing['4xl'] },
  header: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: spacing.xl },
  brand: { ...typography.h1, color: colors.primaryDark },
  greeting: { ...typography.body, color: colors.textMuted, marginTop: 4 },
  headerRight: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  syncChip: { flexDirection: 'row', alignItems: 'center', gap: 6, backgroundColor: colors.surface, paddingHorizontal: 10, paddingVertical: 8, borderRadius: radii.pill, borderWidth: 1, borderColor: colors.border },
  dot: { width: 8, height: 8, borderRadius: 4 },
  syncText: { ...typography.small, color: colors.textMuted },
  avatar: { width: 40, height: 40, borderRadius: 20, backgroundColor: colors.primarySoft, alignItems: 'center', justifyContent: 'center' },
  avatarText: { color: colors.primary, fontWeight: '700' },
  syncMsg: { ...typography.small, color: colors.primary, marginBottom: spacing.sm },
  grid: { flexDirection: 'row', gap: spacing.md, marginBottom: spacing.md },
  sectionHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginTop: spacing.lg, marginBottom: spacing.md },
  sectionTitle: { ...typography.h2, color: colors.text },
  link: { ...typography.bodyMedium, color: colors.primary },
  alertCard: { backgroundColor: colors.surface, borderRadius: radii.lg, borderWidth: 1, borderColor: colors.border, paddingHorizontal: spacing.lg, marginBottom: spacing.xl },
  alertRow: { flexDirection: 'row', alignItems: 'center', paddingVertical: spacing.md, gap: spacing.md },
  alertRowBorder: { borderTopWidth: 1, borderTopColor: colors.border },
  alertName: { ...typography.bodyMedium, color: colors.text },
  alertMeta: { ...typography.small, color: colors.textSubtle, marginTop: 2 },
  empty: { ...typography.body, color: colors.textMuted, paddingVertical: spacing.xl, textAlign: 'center' },
  actions: { flexDirection: 'row', gap: spacing.md, marginTop: spacing.md },
  primaryAction: { flex: 1, backgroundColor: colors.primary, minHeight: 52, borderRadius: radii.md, alignItems: 'center', justifyContent: 'center' },
  primaryActionText: { color: colors.white, fontWeight: '700', fontSize: 16 },
  secondaryAction: { flex: 1, backgroundColor: colors.primarySoft, minHeight: 52, borderRadius: radii.md, alignItems: 'center', justifyContent: 'center', borderWidth: 1, borderColor: '#99F6E4' },
  secondaryActionText: { color: colors.primaryDark, fontWeight: '700', fontSize: 16 },
});
