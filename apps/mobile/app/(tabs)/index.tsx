import { useCallback, useState } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { useFocusEffect, useRouter } from 'expo-router';
import { Boxes, CircleDollarSign, CreditCard, ReceiptText, ShoppingCart, TrendingUp, WalletCards } from 'lucide-react-native';
import { calculateFinancialSummary, formatGNF } from '../../src/calculations';
import { getExpenses, getSales, getSettings, getStockMovements } from '../../src/database';
import type { Expense, Sale, Settings, StockMovement } from '../../src/types';
import { colors } from '../../src/theme';
import { Card, MetricCard, ScreenHeader } from '../../src/ui';

export default function DashboardScreen() {
  const router = useRouter();
  const [sales, setSales] = useState<Sale[]>([]);
  const [movements, setMovements] = useState<StockMovement[]>([]);
  const [expenses, setExpenses] = useState<Expense[]>([]);
  const [settings, setSettings] = useState<Settings | null>(null);

  const refresh = useCallback(async () => {
    const [loadedSettings, loadedSales, loadedMovements, loadedExpenses] = await Promise.all([
      getSettings(), getSales(), getStockMovements(), getExpenses(),
    ]);
    setSettings(loadedSettings);
    setSales(loadedSales);
    setMovements(loadedMovements);
    setExpenses(loadedExpenses);
  }, []);

  useFocusEffect(useCallback(() => { void refresh(); }, [refresh]));

  const summary = settings
    ? calculateFinancialSummary(sales, movements, expenses, settings)
    : null;

  return (
    <ScrollView style={styles.screen} contentContainerStyle={styles.content}>
      <ScreenHeader eyebrow={settings?.companyName ?? 'Huile Rouge Manager'} title="Votre activité" />
      {summary ? (
        <>
          <Card style={styles.hero}>
            <View style={styles.heroTop}>
              <View style={styles.heroIcon}><CircleDollarSign size={19} color="#FFFFFF" /></View>
              <Text style={styles.heroLabel}>Chiffre d’affaires</Text>
            </View>
            <Text style={styles.heroValue}>{formatGNF(summary.revenue)}</Text>
            <View style={styles.heroDivider} />
            <View style={styles.heroMetrics}>
              <View style={styles.heroMetric}>
                <Text style={styles.heroMetricLabel}>Encaissé</Text>
                <Text style={styles.heroMetricValue}>{formatGNF(summary.collected)}</Text>
              </View>
              <View style={styles.heroMetric}>
                <Text style={styles.heroMetricLabel}>À recevoir</Text>
                <Text style={styles.heroMetricValue}>{formatGNF(summary.receivables)}</Text>
              </View>
            </View>
          </Card>

          <View style={styles.metricsRow}>
            <MetricCard icon={TrendingUp} label="Marge brute" value={formatGNF(summary.grossProfit)} />
            <MetricCard icon={WalletCards} label="Bénéfice net" value={formatGNF(summary.netProfit)} accent />
          </View>

          <View style={styles.quickRow}>
            <Card style={styles.quickCard}>
              <Boxes size={22} color="#FF777D" />
              <Text style={styles.quickValue}>{summary.stock}</Text>
              <Text style={styles.quickLabel}>bidons en stock</Text>
            </Card>
            <Card style={styles.quickCard}>
              <ShoppingCart size={22} color="#FF777D" />
              <Text style={styles.quickValue}>{summary.soldQuantity}</Text>
              <Text style={styles.quickLabel}>bidons vendus</Text>
            </Card>
          </View>

          <Card style={styles.financeCard}>
            <View style={styles.financeRow}><View style={styles.financeLabel}><CreditCard size={17} color={colors.muted} /><Text style={styles.financeText}>Dépenses</Text></View><Text style={styles.financeAmount}>{formatGNF(summary.expenses)}</Text></View>
            <View style={[styles.financeRow, styles.lastRow]}><View style={styles.financeLabel}><ReceiptText size={17} color={colors.muted} /><Text style={styles.financeText}>Coût marchandises</Text></View><Text style={styles.financeAmount}>{formatGNF(summary.costOfGoodsSold)}</Text></View>
          </Card>

          <View style={styles.recentHeader}><Text style={styles.sectionTitle}>Dernières opérations</Text><Text style={styles.link} onPress={() => router.push('/(tabs)/ventes')}>Voir tout</Text></View>
          <Card>
            {sales.slice(0, 5).map((sale) => (
              <View style={styles.saleRow} key={sale.id}>
                <View style={{ flex: 1 }}>
                  <Text style={styles.saleName}>{sale.clientName}</Text>
                  <Text style={styles.saleMeta}>{sale.date} · {sale.quantity} bidon(s)</Text>
                </View>
                <Text style={styles.saleAmount}>{formatGNF(sale.total)}</Text>
              </View>
            ))}
            {sales.length === 0 ? <Text style={styles.empty}>Aucune vente enregistrée.</Text> : null}
          </Card>
        </>
      ) : null}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.canvas },
  content: { paddingBottom: 110 },
  hero: { marginHorizontal: 16, padding: 16, backgroundColor: colors.raised, borderColor: '#4B3540' },
  heroTop: { flexDirection: 'row', alignItems: 'center', gap: 9 },
  heroIcon: { width: 34, height: 34, borderRadius: 11, backgroundColor: colors.redDeep, alignItems: 'center', justifyContent: 'center' },
  heroLabel: { color: colors.muted, fontWeight: '700' },
  heroValue: { color: colors.text, fontSize: 28, fontWeight: '900', marginTop: 10 },
  heroDivider: { height: 1, backgroundColor: colors.border, marginVertical: 12 },
  heroMetrics: { flexDirection: 'row' },
  heroMetric: { flex: 1 },
  heroMetricLabel: { color: colors.muted, fontSize: 10, marginBottom: 4 },
  heroMetricValue: { color: colors.text, fontSize: 14, fontWeight: '800' },
  metricsRow: { flexDirection: 'row', gap: 9, marginHorizontal: 16, marginTop: 9 },
  quickRow: { flexDirection: 'row', gap: 9, marginHorizontal: 16, marginTop: 9 },
  quickCard: { flex: 1, minHeight: 100, padding: 13 },
  quickValue: { color: colors.text, fontSize: 20, fontWeight: '900', marginTop: 7 },
  quickLabel: { color: colors.muted, fontSize: 11, marginTop: 2 },
  financeCard: { marginHorizontal: 16, marginTop: 9, paddingHorizontal: 13 },
  financeRow: { minHeight: 52, borderBottomWidth: 1, borderBottomColor: colors.border, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  lastRow: { borderBottomWidth: 0 },
  financeLabel: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  financeText: { color: colors.muted, fontSize: 12 },
  financeAmount: { color: colors.text, fontWeight: '800', fontSize: 13 },
  recentHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginHorizontal: 16, marginTop: 18, marginBottom: 8 },
  sectionTitle: { color: colors.text, fontSize: 17, fontWeight: '800' },
  link: { color: '#FF777D', fontWeight: '800' },
  saleRow: { minHeight: 68, paddingHorizontal: 13, borderBottomWidth: 1, borderBottomColor: colors.border, flexDirection: 'row', alignItems: 'center' },
  saleName: { color: colors.text, fontWeight: '800' },
  saleMeta: { color: colors.muted, fontSize: 11, marginTop: 3 },
  saleAmount: { color: colors.text, fontWeight: '800', marginLeft: 8 },
  empty: { color: colors.muted, textAlign: 'center', padding: 22 },
});
