import { useCallback, useState } from 'react';
import { Alert, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { useFocusEffect } from 'expo-router';
import { PackagePlus } from 'lucide-react-native';
import { createStockMovement, getSettings, getStockMovements } from '../../src/database';
import { stockBalance } from '../../src/calculations';
import type { Settings, StockMovement } from '../../src/types';
import { colors } from '../../src/theme';
import { stockMovementSchema } from '../../src/schemas';
import { Card, Empty, PrimaryButton, ScreenHeader } from '../../src/ui';

export default function StockScreen() {
  const [movements, setMovements] = useState<StockMovement[]>([]);
  const [settings, setSettings] = useState<Settings | null>(null);
  const [showForm, setShowForm] = useState(false);
  const [type, setType] = useState<'Entrée' | 'Sortie'>('Entrée');
  const [quantity, setQuantity] = useState('');
  const [observation, setObservation] = useState('');

  const refresh = useCallback(async () => {
    const [loadedMovements, loadedSettings] = await Promise.all([getStockMovements(), getSettings()]);
    setMovements(loadedMovements); setSettings(loadedSettings);
  }, []);
  useFocusEffect(useCallback(() => { void refresh(); }, [refresh]));
  const stock = stockBalance(movements);

  const submit = async () => {
    const qty = Number(quantity);
    const result = stockMovementSchema.safeParse({ quantity: qty, observation });
    if (!result.success) return Alert.alert('Erreur', 'Saisissez une quantité valide.');
    try {
      await createStockMovement({
        date: new Date().toISOString().slice(0, 10),
        type, quantity: qty, observation,
      });
      setQuantity(''); setObservation(''); setShowForm(false); await refresh();
      Alert.alert('Mouvement enregistré', 'Le stock a été mis à jour.');
    } catch (error) {
      Alert.alert('Impossible d’enregistrer', error instanceof Error ? error.message : 'Erreur inconnue');
    }
  };

  return (
    <ScrollView style={styles.screen} contentContainerStyle={styles.content}>
      <ScreenHeader eyebrow="Inventaire" title={`${stock} bidons disponibles`} />
      {settings && stock <= settings.lowStockThreshold ? (
        <View style={styles.warning}><Text style={styles.warningText}>Stock faible : {stock} bidon(s) restant(s).</Text></View>
      ) : null}
      <View style={styles.action}><PrimaryButton label="Nouveau mouvement" onPress={() => setShowForm((value) => !value)} icon={PackagePlus} /></View>
      {showForm ? (
        <Card style={styles.form}>
          <Text style={styles.formTitle}>Mouvement de stock</Text>
          <View style={styles.chips}>
            {(['Entrée', 'Sortie'] as const).map((item) => (
              <Pressable key={item} style={[styles.chip, type === item && styles.chipActive]} onPress={() => setType(item)}>
                <Text style={[styles.chipText, type === item && styles.chipTextActive]}>{item}</Text>
              </Pressable>
            ))}
          </View>
          <Text style={styles.label}>Nombre de bidons</Text>
          <TextInput style={styles.input} value={quantity} onChangeText={setQuantity} keyboardType="number-pad" placeholder="Ex. 20" placeholderTextColor="#7A8CA9" />
          <Text style={styles.label}>Observation</Text>
          <TextInput style={styles.input} value={observation} onChangeText={setObservation} placeholder="Motif ou provenance" placeholderTextColor="#7A8CA9" />
          <View style={{ marginTop: 12 }}><PrimaryButton label="Enregistrer le mouvement" onPress={() => void submit()} /></View>
        </Card>
      ) : null}
      <Card>
        {movements.map((movement) => (
          <View key={movement.id} style={styles.row}>
            <View style={[styles.typeIcon, movement.type === 'Sortie' && styles.typeOut]}>
              <Text style={styles.typeLetter}>{movement.type === 'Entrée' ? '+' : '-'}</Text>
            </View>
            <View style={{ flex: 1 }}>
              <Text style={styles.rowTitle}>{movement.type} · {movement.quantity} bidon(s)</Text>
              <Text style={styles.rowMeta}>{movement.date} · {movement.observation || 'Sans observation'}</Text>
            </View>
          </View>
        ))}
        {movements.length === 0 ? <Empty text="Aucun mouvement de stock." /> : null}
      </Card>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.canvas },
  content: { paddingBottom: 110 },
  action: { marginHorizontal: 16, marginBottom: 10 },
  warning: { marginHorizontal: 16, marginBottom: 10, borderWidth: 1, borderColor: '#7D2935', borderRadius: 12, backgroundColor: '#3A1C24', padding: 12 },
  warningText: { color: '#FFB1B5' },
  form: { marginHorizontal: 16, marginBottom: 12, padding: 14 },
  formTitle: { color: colors.text, fontSize: 18, fontWeight: '800', marginBottom: 10 },
  chips: { flexDirection: 'row', gap: 8 },
  chip: { flex: 1, minHeight: 42, borderWidth: 1, borderColor: colors.border, borderRadius: 11, backgroundColor: colors.raised, alignItems: 'center', justifyContent: 'center' },
  chipActive: { backgroundColor: colors.burgundy, borderColor: '#71303A' },
  chipText: { color: colors.muted, fontWeight: '800' },
  chipTextActive: { color: colors.text },
  label: { color: colors.muted, fontSize: 12, fontWeight: '700', marginTop: 10, marginBottom: 6 },
  input: { minHeight: 48, borderWidth: 1, borderColor: colors.border, borderRadius: 12, backgroundColor: '#171B22', color: colors.text, paddingHorizontal: 12 },
  row: { minHeight: 74, paddingHorizontal: 13, borderBottomWidth: 1, borderBottomColor: colors.border, flexDirection: 'row', alignItems: 'center', gap: 10 },
  typeIcon: { width: 36, height: 36, borderRadius: 12, backgroundColor: '#22352D', alignItems: 'center', justifyContent: 'center' },
  typeOut: { backgroundColor: '#35212A' },
  typeLetter: { color: '#FF777D', fontSize: 18, fontWeight: '900' },
  rowTitle: { color: colors.text, fontWeight: '800' },
  rowMeta: { color: colors.muted, fontSize: 11, marginTop: 3 },
});
