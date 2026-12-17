import { useCallback, useState } from 'react';
import { Alert, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { useFocusEffect } from 'expo-router';
import { Plus, TrendingUp } from 'lucide-react-native';
import { calculateFinancialSummary, formatGNF } from '../../src/calculations';
import { getExpenses, getSales, getSettings, getStockMovements, saveExpense } from '../../src/database';
import type { Expense, ExpenseCategory, Sale, Settings, StockMovement } from '../../src/types';
import { colors } from '../../src/theme';
import { expenseSchema } from '../../src/schemas';
import { Card, Empty, PrimaryButton, ScreenHeader } from '../../src/ui';

const categories: ExpenseCategory[] = [
  'Achat huile rouge', 'Transport', 'Stockage', 'Livraison', 'Emballage', 'Main-d’œuvre', 'Divers',
];

export default function FinancesScreen() {
  const [sales, setSales] = useState<Sale[]>([]);
  const [movements, setMovements] = useState<StockMovement[]>([]);
  const [expenses, setExpenses] = useState<Expense[]>([]);
  const [settings, setSettings] = useState<Settings | null>(null);
  const [showForm, setShowForm] = useState(false);
  const [category, setCategory] = useState<ExpenseCategory>('Achat huile rouge');
  const [amount, setAmount] = useState('');
  const [description, setDescription] = useState('');

  const refresh = useCallback(async () => {
    const [loadedSales, loadedMovements, loadedExpenses, loadedSettings] = await Promise.all([
      getSales(), getStockMovements(), getExpenses(), getSettings(),
    ]);
    setSales(loadedSales); setMovements(loadedMovements); setExpenses(loadedExpenses); setSettings(loadedSettings);
  }, []);
  useFocusEffect(useCallback(() => { void refresh(); }, [refresh]));

  const summary = settings ? calculateFinancialSummary(sales, movements, expenses, settings) : null;

  const submit = async () => {
    const value = Number(amount);
    const result = expenseSchema.safeParse({ amount: value, description });
    if (!result.success) return Alert.alert('Erreur', 'Saisissez un montant valide.');
    await saveExpense({
      date: new Date().toISOString().slice(0, 10),
      category,
      description,
      amount: value,
    });
    setAmount(''); setDescription(''); setShowForm(false); await refresh();
    Alert.alert('Dépense enregistrée', 'Le bilan financier a été mis à jour.');
  };

  return (
    <ScrollView style={styles.screen} contentContainerStyle={styles.content}>
      <ScreenHeader eyebrow="Rapports" title="Finances" />
      {summary ? (
        <>
          <Card style={styles.profitCard}>
            <View style={styles.profitTitle}><TrendingUp size={18} color="#FF777D" /><Text style={styles.profitLabel}>Bénéfice net estimé</Text></View>
            <Text style={styles.profitValue}>{formatGNF(summary.netProfit)}</Text>
            <Text style={styles.profitHint}>Après déduction des dépenses</Text>
          </Card>
          <View style={styles.grid}>
            <Card style={styles.mini}><Text style={styles.miniLabel}>Chiffre d’affaires</Text><Text style={styles.miniValue}>{formatGNF(summary.revenue)}</Text></Card>
            <Card style={styles.mini}><Text style={styles.miniLabel}>Montant encaissé</Text><Text style={styles.miniValue}>{formatGNF(summary.collected)}</Text></Card>
            <Card style={styles.mini}><Text style={styles.miniLabel}>Créances</Text><Text style={styles.miniValue}>{formatGNF(summary.receivables)}</Text></Card>
            <Card style={styles.mini}><Text style={styles.miniLabel}>Dépenses</Text><Text style={styles.miniValue}>{formatGNF(summary.expenses)}</Text></Card>
          </View>
          <Card style={styles.detailCard}>
            <View style={styles.detailRow}><Text style={styles.detailLabel}>Coût marchandises vendues</Text><Text style={styles.detailValue}>{formatGNF(summary.costOfGoodsSold)}</Text></View>
            <View style={styles.detailRow}><Text style={styles.detailLabel}>Marge brute estimée</Text><Text style={styles.detailValue}>{formatGNF(summary.grossProfit)}</Text></View>
          </Card>
        </>
      ) : null}

      <View style={styles.sectionHeader}><Text style={styles.sectionTitle}>Dépenses</Text><Pressable style={styles.addButton} onPress={() => setShowForm((value) => !value)}><Plus size={18} color="#FFFFFF" /></Pressable></View>
      {showForm ? (
        <Card style={styles.form}>
          <Text style={styles.formTitle}>Nouvelle dépense</Text>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.categories}>
            {categories.map((item) => (
              <Pressable key={item} style={[styles.category, category === item && styles.categoryActive]} onPress={() => setCategory(item)}>
                <Text style={[styles.categoryText, category === item && styles.categoryTextActive]}>{item}</Text>
              </Pressable>
            ))}
          </ScrollView>
          <Text style={styles.label}>Montant (GNF)</Text>
          <TextInput style={styles.input} value={amount} onChangeText={setAmount} keyboardType="number-pad" placeholder="Ex. 25000" placeholderTextColor="#7A8CA9" />
          <Text style={styles.label}>Description</Text>
          <TextInput style={styles.input} value={description} onChangeText={setDescription} placeholder="Facultatif" placeholderTextColor="#7A8CA9" />
          <View style={{ marginTop: 12 }}><PrimaryButton label="Enregistrer la dépense" onPress={() => void submit()} /></View>
        </Card>
      ) : null}
      <Card>
        {expenses.map((expense) => (
          <View key={expense.id} style={styles.expenseRow}>
            <View style={{ flex: 1 }}>
              <Text style={styles.expenseCategory}>{expense.category}</Text>
              <Text style={styles.expenseMeta}>{expense.date} · {expense.description || 'Sans description'}</Text>
            </View>
            <Text style={styles.expenseAmount}>{formatGNF(expense.amount)}</Text>
          </View>
        ))}
        {expenses.length === 0 ? <Empty text="Aucune dépense." /> : null}
      </Card>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.canvas },
  content: { paddingBottom: 110 },
  profitCard: { marginHorizontal: 16, padding: 16, borderColor: '#61303A', backgroundColor: '#35212A' },
  profitTitle: { flexDirection: 'row', alignItems: 'center', gap: 7 },
  profitLabel: { color: '#F3C6CB', fontSize: 12, fontWeight: '800' },
  profitValue: { color: colors.text, fontSize: 28, fontWeight: '900', marginTop: 8 },
  profitHint: { color: '#C1AAB0', fontSize: 11, marginTop: 3 },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginHorizontal: 16, marginTop: 9 },
  mini: { width: '48.5%', minHeight: 78, padding: 11 },
  miniLabel: { color: colors.muted, fontSize: 10, marginBottom: 6 },
  miniValue: { color: colors.text, fontSize: 13, fontWeight: '800' },
  detailCard: { marginHorizontal: 16, marginTop: 9, paddingHorizontal: 12 },
  detailRow: { minHeight: 50, borderBottomWidth: 1, borderBottomColor: colors.border, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  detailLabel: { color: colors.muted, fontSize: 11, flex: 1 },
  detailValue: { color: colors.text, fontSize: 12, fontWeight: '800' },
  sectionHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginHorizontal: 16, marginTop: 18, marginBottom: 8 },
  sectionTitle: { color: colors.text, fontSize: 17, fontWeight: '800' },
  addButton: { width: 42, height: 42, borderRadius: 14, backgroundColor: colors.redDeep, alignItems: 'center', justifyContent: 'center' },
  form: { marginHorizontal: 16, marginBottom: 12, padding: 14 },
  formTitle: { color: colors.text, fontSize: 18, fontWeight: '800', marginBottom: 8 },
  categories: { gap: 7, paddingRight: 10 },
  category: { minHeight: 38, borderWidth: 1, borderColor: colors.border, borderRadius: 10, backgroundColor: colors.raised, paddingHorizontal: 10, justifyContent: 'center' },
  categoryActive: { backgroundColor: colors.burgundy, borderColor: '#71303A' },
  categoryText: { color: colors.muted, fontSize: 11, fontWeight: '700' },
  categoryTextActive: { color: colors.text },
  label: { color: colors.muted, fontSize: 12, fontWeight: '700', marginTop: 10, marginBottom: 6 },
  input: { minHeight: 48, borderWidth: 1, borderColor: colors.border, borderRadius: 12, backgroundColor: '#171B22', color: colors.text, paddingHorizontal: 12 },
  expenseRow: { minHeight: 72, paddingHorizontal: 13, borderBottomWidth: 1, borderBottomColor: colors.border, flexDirection: 'row', alignItems: 'center' },
  expenseCategory: { color: colors.text, fontWeight: '800' },
  expenseMeta: { color: colors.muted, fontSize: 11, marginTop: 3 },
  expenseAmount: { color: colors.text, fontWeight: '800', marginLeft: 8 },
});
