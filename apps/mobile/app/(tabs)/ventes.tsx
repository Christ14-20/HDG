import { useCallback, useState } from 'react';
import { Alert, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { useFocusEffect } from 'expo-router';
import { Plus, Save } from 'lucide-react-native';
import {
  cancelSale, collectSale, createSale, getClients, getSales, getSettings,
  getStockMovements, saveClient, uid,
} from '../../src/database';
import { formatGNF, shippingForZone, stockBalance } from '../../src/calculations';
import type { Client, PaymentStatus, Sale, Settings, StockMovement, Zone } from '../../src/types';
import { colors } from '../../src/theme';
import { saleSchema } from '../../src/schemas';
import { Card, Empty, PrimaryButton, ScreenHeader } from '../../src/ui';

const zones: Zone[] = ['Retrait dépôt', 'Zone 1', 'Zone 2', 'Zone 3'];
const paymentStatuses: Array<{ value: PaymentStatus; label: string }> = [
  { value: 'Oui', label: 'Complet' }, { value: 'Partiel', label: 'Partiel' }, { value: 'Non', label: 'Non payé' },
];

export default function SalesScreen() {
  const [sales, setSales] = useState<Sale[]>([]);
  const [clients, setClients] = useState<Client[]>([]);
  const [settings, setSettings] = useState<Settings | null>(null);
  const [movements, setMovements] = useState<StockMovement[]>([]);
  const [showForm, setShowForm] = useState(false);
  const [selectedClient, setSelectedClient] = useState<string>('');
  const [clientName, setClientName] = useState('');
  const [phone, setPhone] = useState('');
  const [neighborhood, setNeighborhood] = useState('');
  const [zone, setZone] = useState<Zone>('Retrait dépôt');
  const [quantity, setQuantity] = useState('1');
  const [unitPrice, setUnitPrice] = useState('');
  const [paymentStatus, setPaymentStatus] = useState<PaymentStatus>('Oui');
  const [amountPaid, setAmountPaid] = useState('');

  const refresh = useCallback(async () => {
    const [loadedSales, loadedClients, loadedSettings, loadedMovements] = await Promise.all([
      getSales(), getClients(), getSettings(), getStockMovements(),
    ]);
    setSales(loadedSales); setClients(loadedClients); setSettings(loadedSettings); setMovements(loadedMovements);
  }, []);
  useFocusEffect(useCallback(() => { void refresh(); }, [refresh]));

  const openForm = () => {
    setSelectedClient('');
    setClientName('');
    setPhone('');
    setNeighborhood('');
    setZone('Retrait dépôt');
    setQuantity('1');
    setUnitPrice(settings ? String(settings.salePrice) : '');
    setPaymentStatus('Oui');
    setAmountPaid('');
    setShowForm(true);
  };

  const total = settings
    ? Math.max(0, Number(quantity) || 0) * (Number(unitPrice) || 0) + shippingForZone(zone, settings)
    : 0;
  const stock = stockBalance(movements);

  const submit = async () => {
    if (!settings) return;
    const qty = Number(quantity);
    const price = Number(unitPrice);
    const result = saleSchema.safeParse({
      quantity: qty,
      unitPrice: price,
      amountPaid: Number(amountPaid) || 0,
    });
    if (!result.success) return Alert.alert('Erreur', 'Vérifiez la quantité, le prix et le paiement.');
    if (qty > stock) return Alert.alert('Stock insuffisant', `Seulement ${stock} bidon(s) disponible(s).`);

    let clientId = selectedClient;
    let resolvedName = clientName.trim();
    if (clientId) {
      resolvedName = clients.find((client) => client.id === clientId)?.name ?? '';
    } else {
      if (!resolvedName) return Alert.alert('Client requis', 'Sélectionnez ou créez un client.');
      clientId = uid();
      await saveClient({
        id: clientId, name: resolvedName, phone, neighborhood,
        address: '',
        createdAt: new Date().toISOString(),
      });
    }
    try {
      await createSale({
        date: new Date().toISOString().slice(0, 10),
        clientId,
        clientName: resolvedName,
        neighborhood,
        zone,
        quantity: qty,
        unitPrice: price,
        shippingCharged: shippingForZone(zone, settings),
        paymentStatus,
        amountPaid: Number(amountPaid) || 0,
        note: '',
      });
      setShowForm(false);
      await refresh();
      Alert.alert('Vente enregistrée', 'Le stock et le mouvement ont été mis à jour.');
    } catch (error) {
      Alert.alert('Impossible d’enregistrer', error instanceof Error ? error.message : 'Erreur inconnue');
    }
  };

  return (
    <ScrollView style={styles.screen} contentContainerStyle={styles.content}>
      <ScreenHeader eyebrow="Historique" title="Ventes" />
      <View style={styles.action}><PrimaryButton label="Nouvelle vente" onPress={openForm} icon={Plus} /></View>

      {showForm ? (
        <Card style={styles.formCard}>
          <Text style={styles.formTitle}>Nouvelle vente</Text>
          {clients.length > 0 ? (
            <>
              <Text style={styles.label}>Client existant</Text>
              <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chips}>
                {clients.map((client) => (
                  <Pressable
                    key={client.id}
                    style={[styles.chip, selectedClient === client.id && styles.chipActive]}
                    onPress={() => { setSelectedClient(client.id); setNeighborhood(client.neighborhood); }}
                  >
                    <Text style={[styles.chipText, selectedClient === client.id && styles.chipTextActive]}>{client.name}</Text>
                  </Pressable>
                ))}
              </ScrollView>
            </>
          ) : null}
          {!selectedClient ? (
            <View>
              <Text style={styles.label}>Nom du nouveau client</Text>
              <TextInput style={styles.input} value={clientName} onChangeText={setClientName} placeholder="Nom du client" placeholderTextColor="#7A8CA9" />
              <Text style={styles.label}>Téléphone</Text>
              <TextInput style={styles.input} value={phone} onChangeText={setPhone} keyboardType="phone-pad" placeholder="+224..." placeholderTextColor="#7A8CA9" />
            </View>
          ) : null}
          <Text style={styles.label}>Quartier</Text>
          <TextInput style={styles.input} value={neighborhood} onChangeText={setNeighborhood} placeholder="Quartier" placeholderTextColor="#7A8CA9" />
          <Text style={styles.label}>Zone de livraison</Text>
          <View style={styles.chips}>
            {zones.map((item) => (
              <Pressable key={item} style={[styles.chip, zone === item && styles.chipActive]} onPress={() => setZone(item)}>
                <Text style={[styles.chipText, zone === item && styles.chipTextActive]}>{item}</Text>
              </Pressable>
            ))}
          </View>
          <View style={styles.row}>
            <View style={styles.field}><Text style={styles.label}>Nombre de bidons</Text><TextInput style={styles.input} value={quantity} onChangeText={setQuantity} keyboardType="number-pad" /></View>
            <View style={styles.field}><Text style={styles.label}>Prix unitaire</Text><TextInput style={styles.input} value={unitPrice} onChangeText={setUnitPrice} keyboardType="number-pad" /></View>
          </View>
          <Text style={styles.label}>Paiement</Text>
          <View style={styles.chips}>
            {paymentStatuses.map((item) => (
              <Pressable key={item.value} style={[styles.chip, paymentStatus === item.value && styles.chipActive]} onPress={() => setPaymentStatus(item.value)}>
                <Text style={[styles.chipText, paymentStatus === item.value && styles.chipTextActive]}>{item.label}</Text>
              </Pressable>
            ))}
          </View>
          {paymentStatus === 'Partiel' ? (
            <><Text style={styles.label}>Montant encaissé</Text><TextInput style={styles.input} value={amountPaid} onChangeText={setAmountPaid} keyboardType="number-pad" /></>
          ) : null}
          <Card style={styles.summary}><Text style={styles.summaryLabel}>Total de la vente</Text><Text style={styles.summaryValue}>{formatGNF(total)}</Text></Card>
          <Text style={styles.stockText}>Stock après vente : {stock - (Number(quantity) || 0)} bidons</Text>
          <PrimaryButton label="Enregistrer la vente" onPress={() => void submit()} icon={Save} />
        </Card>
      ) : null}

      <Card>
        {sales.map((sale) => (
          <View style={styles.saleRow} key={sale.id}>
            <View style={{ flex: 1 }}>
              <Text style={styles.saleName}>{sale.clientName}</Text>
              <Text style={styles.saleMeta}>{sale.date} · {sale.quantity} bidon(s) · {sale.zone}</Text>
            </View>
            <View style={styles.saleRight}>
              <Text style={styles.saleAmount}>{formatGNF(sale.total)}</Text>
              {sale.status === 'Actif' && sale.amountPaid < sale.total ? (
                <Pressable onPress={() => Alert.alert('Encaisser', 'Marquer le solde comme encaissé ?', [
                  { text: 'Annuler', style: 'cancel' }, { text: 'Encaisser', onPress: () => void collectSale(sale).then(refresh) },
                ])}><Text style={styles.textAction}>Encaisser</Text></Pressable>
              ) : null}
              {sale.status === 'Actif' ? (
                <Pressable onPress={() => Alert.alert('Annuler la vente', 'Le stock sera remis en entrée.', [
                  { text: 'Retour', style: 'cancel' }, { text: 'Annuler', style: 'destructive', onPress: () => void cancelSale(sale).then(refresh) },
                ])}><Text style={styles.cancelAction}>Annuler</Text></Pressable>
              ) : null}
            </View>
          </View>
        ))}
        {sales.length === 0 ? <Empty text="Aucune vente enregistrée." /> : null}
      </Card>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.canvas },
  content: { paddingBottom: 110 },
  action: { marginHorizontal: 16, marginBottom: 10 },
  formCard: { marginHorizontal: 16, marginBottom: 12, padding: 14 },
  formTitle: { color: colors.text, fontSize: 18, fontWeight: '800', marginBottom: 12 },
  label: { color: colors.muted, fontSize: 12, fontWeight: '700', marginBottom: 6, marginTop: 8 },
  input: { minHeight: 48, borderWidth: 1, borderColor: colors.border, borderRadius: 12, backgroundColor: '#171B22', color: colors.text, paddingHorizontal: 12 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 7 },
  chip: { minHeight: 38, borderWidth: 1, borderColor: colors.border, borderRadius: 10, backgroundColor: colors.raised, paddingHorizontal: 10, justifyContent: 'center' },
  chipActive: { backgroundColor: colors.burgundy, borderColor: '#71303A' },
  chipText: { color: colors.muted, fontSize: 12, fontWeight: '700' },
  chipTextActive: { color: colors.text },
  row: { flexDirection: 'row', gap: 9 },
  field: { flex: 1 },
  summary: { marginTop: 12, minHeight: 58, paddingHorizontal: 12, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', backgroundColor: '#35212A', borderColor: '#60313B' },
  summaryLabel: { color: '#C1AAB0', fontSize: 12 },
  summaryValue: { color: colors.text, fontSize: 17, fontWeight: '900' },
  stockText: { color: colors.muted, fontSize: 11, marginVertical: 8 },
  saleRow: { minHeight: 78, paddingHorizontal: 13, borderBottomWidth: 1, borderBottomColor: colors.border, flexDirection: 'row', alignItems: 'center' },
  saleName: { color: colors.text, fontWeight: '800' },
  saleMeta: { color: colors.muted, fontSize: 11, marginTop: 3 },
  saleRight: { alignItems: 'flex-end', gap: 3, marginLeft: 8 },
  saleAmount: { color: colors.text, fontWeight: '800', fontSize: 12 },
  textAction: { color: '#FF777D', fontWeight: '800', fontSize: 11 },
  cancelAction: { color: colors.muted, fontWeight: '700', fontSize: 11 },
});
