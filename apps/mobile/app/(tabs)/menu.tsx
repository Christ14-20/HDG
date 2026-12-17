import { useCallback, useState } from 'react';
import { Alert, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { useFocusEffect } from 'expo-router';
import * as DocumentPicker from 'expo-document-picker';
import { File, Paths } from 'expo-file-system';
import * as Sharing from 'expo-sharing';
import { Download, Settings as SettingsIcon, Truck, Upload, Users, WalletCards } from 'lucide-react-native';
import {
  exportBackupData, getClients, getDeliveries, getSales, getSettings,
  restoreBackupData, saveClient, saveDelivery, saveSettings, uid,
} from '../../src/database';
import type { Client, Delivery, Sale, Settings, Zone } from '../../src/types';
import { colors } from '../../src/theme';
import { Card, Empty, PrimaryButton, ScreenHeader } from '../../src/ui';

type Section = 'Clients' | 'Livraisons' | 'Paramètres' | 'Sauvegarde';

export default function MenuScreen() {
  const [section, setSection] = useState<Section>('Clients');
  const [clients, setClients] = useState<Client[]>([]);
  const [sales, setSales] = useState<Sale[]>([]);
  const [deliveries, setDeliveries] = useState<Delivery[]>([]);
  const [settings, setSettings] = useState<Settings | null>(null);

  const [clientName, setClientName] = useState('');
  const [clientPhone, setClientPhone] = useState('');
  const [clientNeighborhood, setClientNeighborhood] = useState('');
  const [clientAddress, setClientAddress] = useState('');
  const [showClientForm, setShowClientForm] = useState(false);

  const [deliverySaleId, setDeliverySaleId] = useState('');
  const [deliveryPlace, setDeliveryPlace] = useState('');
  const [deliveryQuantity, setDeliveryQuantity] = useState('1');
  const [deliveryCharged, setDeliveryCharged] = useState('0');
  const [deliveryCost, setDeliveryCost] = useState('0');
  const [showDeliveryForm, setShowDeliveryForm] = useState(false);

  const refresh = useCallback(async () => {
    const [loadedClients, loadedSales, loadedDeliveries, loadedSettings] = await Promise.all([
      getClients(), getSales(), getDeliveries(), getSettings(),
    ]);
    setClients(loadedClients); setSales(loadedSales); setDeliveries(loadedDeliveries); setSettings(loadedSettings);
  }, []);
  useFocusEffect(useCallback(() => { void refresh(); }, [refresh]));

  const addClient = async () => {
    if (!clientName.trim()) return Alert.alert('Erreur', 'Le nom du client est obligatoire.');
    await saveClient({
      id: uid(), name: clientName.trim(), phone: clientPhone.trim(),
      neighborhood: clientNeighborhood.trim(), address: clientAddress.trim(),
    });
    setClientName(''); setClientPhone(''); setClientNeighborhood(''); setClientAddress('');
    setShowClientForm(false); await refresh();
  };

  const addDelivery = async () => {
    const sale = sales.find((item) => item.id === deliverySaleId);
    if (!sale) return Alert.alert('Erreur', 'Sélectionnez une vente.');
    if (sale.zone === 'Retrait dépôt') return Alert.alert('Non applicable', 'Cette vente est en retrait dépôt.');
    const quantity = Number(deliveryQuantity);
    const charged = Number(deliveryCharged);
    const cost = Number(deliveryCost);
    if (!Number.isSafeInteger(quantity) || quantity <= 0 || !Number.isSafeInteger(charged) || charged < 0 || !Number.isSafeInteger(cost) || cost < 0) {
      return Alert.alert('Erreur', 'Vérifiez les quantités et montants.');
    }
    await saveDelivery({
      date: new Date().toISOString().slice(0, 10),
      saleId: sale.id,
      clientName: sale.clientName,
      place: deliveryPlace,
      zone: sale.zone as Exclude<Zone, 'Retrait dépôt'>,
      quantity,
      chargedToClient: charged,
      realCost: cost,
      status: 'En attente',
    });
    setDeliveryPlace(''); setDeliverySaleId(''); setShowDeliveryForm(false); await refresh();
  };

  const saveSettingsForm = async () => {
    if (!settings) return;
    await saveSettings(settings);
    Alert.alert('Paramètres enregistrés', 'Les règles commerciales ont été mises à jour.');
  };

  const exportJson = async () => {
    try {
      const backup = await exportBackupData();
      const file = new File(Paths.cache, `huile-rouge-sauvegarde-${new Date().toISOString().slice(0, 10)}.json`);
      await file.write(JSON.stringify(backup, null, 2), { encoding: 'utf8' });
      await Sharing.shareAsync(file.uri, { mimeType: 'application/json', dialogTitle: 'Sauvegarde Huile Rouge Manager' });
    } catch (error) {
      Alert.alert('Export impossible', error instanceof Error ? error.message : 'Erreur inconnue');
    }
  };

  const exportCsv = async () => {
    try {
      const rows = [['Date', 'Client', 'Zone', 'Nb bidons', 'Prix unitaire', 'Total', 'Payé']];
      sales.forEach((sale) => rows.push([
        sale.date, sale.clientName, sale.zone, String(sale.quantity), String(sale.unitPrice),
        String(sale.total), String(sale.amountPaid),
      ]));
      const csv = rows.map((row) => row.map((value) => `"${value.replaceAll('"', '""')}"`).join(',')).join('\n');
      const file = new File(Paths.cache, `rapport-huile-rouge-${new Date().toISOString().slice(0, 10)}.csv`);
      await file.write(csv, { encoding: 'utf8' });
      await Sharing.shareAsync(file.uri, { mimeType: 'text/csv', dialogTitle: 'Rapport commercial CSV' });
    } catch (error) {
      Alert.alert('Export impossible', error instanceof Error ? error.message : 'Erreur inconnue');
    }
  };

  const restoreJson = async () => {
    try {
      const result = await DocumentPicker.getDocumentAsync({ type: 'application/json', copyToCacheDirectory: true });
      if (result.canceled || !result.assets[0]) return;
      const json = await new File(result.assets[0].uri).text();
      const backup = JSON.parse(json);
      Alert.alert('Restaurer les données', 'Toutes les données locales actuelles seront remplacées.', [
        { text: 'Annuler', style: 'cancel' },
        { text: 'Restaurer', style: 'destructive', onPress: () => void restoreBackupData(backup).then(() => {
          Alert.alert('Sauvegarde restaurée', 'Les données locales ont été remplacées.');
          void refresh();
        }).catch((error) => Alert.alert('Restauration impossible', error instanceof Error ? error.message : 'Erreur inconnue')) },
      ]);
    } catch (error) {
      Alert.alert('Fichier invalide', error instanceof Error ? error.message : 'Impossible de lire le fichier.');
    }
  };

  return (
    <ScrollView style={styles.screen} contentContainerStyle={styles.content}>
      <ScreenHeader eyebrow="Compte" title="Menu" />
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.tabs}>
        {(['Clients', 'Livraisons', 'Paramètres', 'Sauvegarde'] as Section[]).map((item) => (
          <Pressable key={item} style={[styles.tab, section === item && styles.tabActive]} onPress={() => setSection(item)}>
            <Text style={[styles.tabText, section === item && styles.tabTextActive]}>{item}</Text>
          </Pressable>
        ))}
      </ScrollView>

      {section === 'Clients' ? (
        <>
          <View style={styles.sectionHeader}><Text style={styles.sectionTitle}>Répertoire client</Text><Pressable style={styles.addButton} onPress={() => setShowClientForm((value) => !value)}><Users size={18} color="#FFFFFF" /></Pressable></View>
          {showClientForm ? (
            <Card style={styles.form}>
              <Text style={styles.formTitle}>Nouveau client</Text>
              <TextInput style={styles.input} value={clientName} onChangeText={setClientName} placeholder="Nom du client" placeholderTextColor="#7A8CA9" />
              <TextInput style={styles.input} value={clientPhone} onChangeText={setClientPhone} keyboardType="phone-pad" placeholder="Téléphone" placeholderTextColor="#7A8CA9" />
              <TextInput style={styles.input} value={clientNeighborhood} onChangeText={setClientNeighborhood} placeholder="Quartier" placeholderTextColor="#7A8CA9" />
              <TextInput style={styles.input} value={clientAddress} onChangeText={setClientAddress} placeholder="Adresse" placeholderTextColor="#7A8CA9" />
              <PrimaryButton label="Ajouter le client" onPress={() => void addClient()} />
            </Card>
          ) : null}
          <Card>{clients.map((client) => <View key={client.id} style={styles.row}><View style={{ flex: 1 }}><Text style={styles.rowTitle}>{client.name}</Text><Text style={styles.rowMeta}>{client.phone || 'Sans téléphone'} · {client.neighborhood || 'Sans quartier'}</Text></View></View>)}{clients.length === 0 ? <Empty text="Aucun client enregistré." /> : null}</Card>
        </>
      ) : null}

      {section === 'Livraisons' ? (
        <>
          <View style={styles.sectionHeader}><Text style={styles.sectionTitle}>Livraisons</Text><Pressable style={styles.addButton} onPress={() => setShowDeliveryForm((value) => !value)}><Truck size={18} color="#FFFFFF" /></Pressable></View>
          {showDeliveryForm ? (
            <Card style={styles.form}>
              <Text style={styles.formTitle}>Nouvelle livraison</Text>
              <Text style={styles.label}>Vente liée</Text>
              <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.saleChips}>
                {sales.filter((sale) => sale.status === 'Actif' && sale.zone !== 'Retrait dépôt').map((sale) => (
                  <Pressable key={sale.id} style={[styles.saleChip, deliverySaleId === sale.id && styles.saleChipActive]} onPress={() => setDeliverySaleId(sale.id)}>
                    <Text style={[styles.saleChipText, deliverySaleId === sale.id && styles.saleChipTextActive]}>{sale.clientName} · {sale.quantity} bidons</Text>
                  </Pressable>
                ))}
              </ScrollView>
              <TextInput style={styles.input} value={deliveryPlace} onChangeText={setDeliveryPlace} placeholder="Lieu de livraison" placeholderTextColor="#7A8CA9" />
              <TextInput style={styles.input} value={deliveryQuantity} onChangeText={setDeliveryQuantity} keyboardType="number-pad" placeholder="Nombre de bidons" placeholderTextColor="#7A8CA9" />
              <TextInput style={styles.input} value={deliveryCharged} onChangeText={setDeliveryCharged} keyboardType="number-pad" placeholder="Payé par le client (GNF)" placeholderTextColor="#7A8CA9" />
              <TextInput style={styles.input} value={deliveryCost} onChangeText={setDeliveryCost} keyboardType="number-pad" placeholder="Coût réel (GNF)" placeholderTextColor="#7A8CA9" />
              <PrimaryButton label="Enregistrer la livraison" onPress={() => void addDelivery()} />
            </Card>
          ) : null}
          <Card>{deliveries.map((delivery) => <View key={delivery.id} style={styles.row}><View style={{ flex: 1 }}><Text style={styles.rowTitle}>{delivery.clientName}</Text><Text style={styles.rowMeta}>{delivery.date} · {delivery.place} · {delivery.status}</Text></View><Text style={styles.rowAmount}>{delivery.chargedToClient - delivery.realCost} GNF</Text></View>)}{deliveries.length === 0 ? <Empty text="Aucune livraison." /> : null}</Card>
        </>
      ) : null}

      {section === 'Paramètres' && settings ? (
        <Card style={styles.form}>
          <Text style={styles.formTitle}>Paramètres commerciaux</Text>
          {([
            ['companyName', 'Nom de l’entreprise'],
            ['phone', 'Téléphone'],
            ['purchasePrice', 'Prix d’achat / bidon'],
            ['salePrice', 'Prix de vente / bidon'],
            ['zone1', 'Livraison Zone 1'],
            ['zone2', 'Livraison Zone 2'],
            ['zone3', 'Livraison Zone 3'],
            ['lowStockThreshold', 'Seuil stock faible'],
          ] as Array<[keyof Settings, string]>).map(([key, label]) => (
            <View key={key}>
              <Text style={styles.label}>{label}</Text>
              <TextInput
                style={styles.input}
                keyboardType={key === 'companyName' || key === 'phone' ? 'default' : 'number-pad'}
                value={typeof settings[key] === 'number' ? String(settings[key]) : String(settings[key])}
                onChangeText={(value) => setSettings((previous) => previous ? {
                  ...previous,
                  [key]: typeof previous[key] === 'number' ? Number(value) : value,
                } : previous)}
              />
            </View>
          ))}
          <View style={{ marginTop: 12 }}><PrimaryButton label="Enregistrer les paramètres" onPress={() => void saveSettingsForm()} icon={SettingsIcon} /></View>
        </Card>
      ) : null}

      {section === 'Sauvegarde' ? (
        <View style={styles.backupGrid}>
          <Pressable style={styles.backupCard} onPress={() => void exportJson()}><Download size={24} color="#FF777D" /><Text style={styles.backupTitle}>Sauvegarde JSON</Text><Text style={styles.backupMeta}>Toutes les données</Text></Pressable>
          <Pressable style={styles.backupCard} onPress={() => void exportCsv()}><WalletCards size={24} color="#FF777D" /><Text style={styles.backupTitle}>Rapport CSV</Text><Text style={styles.backupMeta}>Ventes commerciales</Text></Pressable>
          <Pressable style={styles.backupCard} onPress={() => void restoreJson()}><Upload size={24} color="#FF777D" /><Text style={styles.backupTitle}>Restaurer</Text><Text style={styles.backupMeta}>Depuis un fichier JSON</Text></Pressable>
        </View>
      ) : null}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.canvas },
  content: { paddingBottom: 110 },
  tabs: { gap: 7, paddingHorizontal: 16, paddingBottom: 8 },
  tab: { minHeight: 38, borderWidth: 1, borderColor: colors.border, borderRadius: 11, backgroundColor: colors.surface, paddingHorizontal: 12, justifyContent: 'center' },
  tabActive: { backgroundColor: colors.burgundy, borderColor: '#71303A' },
  tabText: { color: colors.muted, fontSize: 12, fontWeight: '800' },
  tabTextActive: { color: colors.text },
  sectionHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginHorizontal: 16, marginTop: 12, marginBottom: 8 },
  sectionTitle: { color: colors.text, fontSize: 17, fontWeight: '800' },
  addButton: { width: 42, height: 42, borderRadius: 14, backgroundColor: colors.redDeep, alignItems: 'center', justifyContent: 'center' },
  form: { marginHorizontal: 16, marginBottom: 12, padding: 14 },
  formTitle: { color: colors.text, fontSize: 18, fontWeight: '800', marginBottom: 8 },
  label: { color: colors.muted, fontSize: 12, fontWeight: '700', marginBottom: 6, marginTop: 8 },
  input: { minHeight: 48, borderWidth: 1, borderColor: colors.border, borderRadius: 12, backgroundColor: '#171B22', color: colors.text, paddingHorizontal: 12, marginBottom: 8 },
  saleChips: { gap: 7, paddingBottom: 8 },
  saleChip: { minHeight: 38, borderWidth: 1, borderColor: colors.border, borderRadius: 10, backgroundColor: colors.raised, paddingHorizontal: 10, justifyContent: 'center' },
  saleChipActive: { backgroundColor: colors.burgundy, borderColor: '#71303A' },
  saleChipText: { color: colors.muted, fontSize: 11, fontWeight: '700' },
  saleChipTextActive: { color: colors.text },
  row: { minHeight: 68, paddingHorizontal: 13, borderBottomWidth: 1, borderBottomColor: colors.border, flexDirection: 'row', alignItems: 'center' },
  rowTitle: { color: colors.text, fontWeight: '800' },
  rowMeta: { color: colors.muted, fontSize: 11, marginTop: 3 },
  rowAmount: { color: '#FF777D', fontWeight: '800', fontSize: 12 },
  backupGrid: { marginHorizontal: 16, flexDirection: 'row', flexWrap: 'wrap', gap: 9 },
  backupCard: { width: '48.5%', minHeight: 118, borderWidth: 1, borderColor: colors.border, borderRadius: 18, backgroundColor: colors.surface, alignItems: 'center', justifyContent: 'center', gap: 5, padding: 10 },
  backupTitle: { color: colors.text, fontWeight: '800', fontSize: 12, marginTop: 4 },
  backupMeta: { color: colors.muted, fontSize: 10, textAlign: 'center' },
});
