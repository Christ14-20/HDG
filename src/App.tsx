import { useEffect, useRef, useState } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { createPortal } from 'react-dom'
import {
  ArrowLeft, Banknote, Boxes, CalendarDays, CheckCircle2, ChevronDown, ChevronRight, CircleDollarSign, CircleX,
  Download, History, Home, Menu,
  PackagePlus, Pencil, Plus, ReceiptText, RotateCcw, Save, Settings as SettingsIcon,
  ShoppingCart, TrendingUp, Truck, Upload, Users, WalletCards, WifiOff, X,
} from 'lucide-react'
import * as XLSX from 'xlsx'
import db from './db'
import { calculateFinancialSummary, formatGNF, shippingForZone, stockBalance } from './calculations'
import { checksumJson, verifyBackupIntegrity } from './backup'
import type {
  Client, Delivery, Expense, ExpenseCategory, Sale, Settings, StockMovement, Zone,
} from './types'

type Page = 'accueil' | 'ventes' | 'stock' | 'finances' | 'menu'
type MenuPage = 'clients' | 'livraisons' | 'depenses' | 'parametres' | 'sauvegarde'
type Period = 'jour' | 'semaine' | 'mois' | 'tout'

const defaultSettings: Settings = {
  id: 'settings',
  purchasePrice: 180000,
  salePrice: 300000,
  zone1: 25000,
  zone2: 50000,
  zone3: 75000,
  lowStockThreshold: 10,
  companyName: 'Huile Rouge Manager',
  phone: '',
}

const expenseCategories: ExpenseCategory[] = [
  'Achat huile', 'Transport approvisionnement', 'Bidon vide', 'Stockage',
  'Livraison clients', 'Manutention', 'Communication', 'Divers',
]

const uid = () => crypto.randomUUID()
const today = () => new Date().toISOString().slice(0, 10)
const now = () => new Date().toISOString()
const currentDate = new Date()
const dashboardDate = new Intl.DateTimeFormat('fr-GN', { day: 'numeric', month: 'short' }).format(currentDate)
const accessibleDashboardDate = new Intl.DateTimeFormat('fr-GN', { dateStyle: 'full' }).format(currentDate)

function App() {
  const [page, setPage] = useState<Page>('accueil')
  const [pageHistory, setPageHistory] = useState<Page[]>([])
  const [menuPage, setMenuPage] = useState<MenuPage>('livraisons')
  const [period, setPeriod] = useState<Period>('tout')
  const [toast, setToast] = useState('')
  const [showSaleForm, setShowSaleForm] = useState(false)
  const [showStockForm, setShowStockForm] = useState(false)
  const [showExpenseForm, setShowExpenseForm] = useState(false)
  const [editingSale, setEditingSale] = useState<Sale | null>(null)
  const [editingMovement, setEditingMovement] = useState<StockMovement | null>(null)
  const [editingDelivery, setEditingDelivery] = useState<Delivery | null>(null)
  const [editingExpense, setEditingExpense] = useState<Expense | null>(null)

  function navigate(next: Page) {
    if (next === page) return
    setPageHistory((history) => [...history, page])
    setPage(next)
  }

  function goBack() {
    const previous = pageHistory.at(-1)
    if (previous) {
      setPageHistory((history) => history.slice(0, -1))
      setPage(previous)
    } else {
      setPage('accueil')
    }
  }

  const settings = useLiveQuery(() => db.settings.get('settings')) ?? defaultSettings
  const clients = useLiveQuery<Client[]>(() => db.clients.toArray()) ?? []
  const sales = useLiveQuery<Sale[]>(() => db.sales.orderBy('date').reverse().toArray()) ?? []
  const deliveries = useLiveQuery<Delivery[]>(() => db.deliveries.orderBy('date').reverse().toArray()) ?? []
  const movements = useLiveQuery<StockMovement[]>(() => db.stockMovements.orderBy('date').reverse().toArray()) ?? []
  const expenses = useLiveQuery<Expense[]>(() => db.expenses.orderBy('date').reverse().toArray()) ?? []

  useEffect(() => {
    db.settings.get('settings').then((item) => {
      if (!item) db.settings.put(defaultSettings)
    })
  }, [])

  useEffect(() => {
    if (!toast) return
    const timer = window.setTimeout(() => setToast(''), 2600)
    return () => window.clearTimeout(timer)
  }, [toast])

  const filteredSales = filterByPeriod(sales, period)
  const filteredExpenses = filterByPeriod(expenses, period)
  const filteredMovements = filterByPeriod(movements, period)
  const filteredDeliveries = filterByPeriod(deliveries, period)
  const summary = calculateFinancialSummary(
    filteredSales,
    filteredMovements,
    filteredExpenses,
    filteredDeliveries,
    settings,
  )
  const stock = stockBalance(movements)

  async function log(action: string, entityType: string, entityId: string, details: string) {
    await db.audit.put({ id: uid(), date: now(), action, entityType, entityId, details })
  }

  async function addSale(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const form = new FormData(event.currentTarget)
    const quantity = Number(form.get('quantity'))
    const unitPrice = Number(form.get('unitPrice') || settings.salePrice)
    const zone = String(form.get('zone')) as Zone
    const paymentStatus = String(form.get('paymentStatus')) as Sale['paymentStatus']
    let amountPaid = Number(form.get('amountPaid') || 0)
    if (quantity <= 0 || !Number.isSafeInteger(quantity)) return setToast('La quantité doit être un nombre entier supérieur à zéro.')
    if (!Number.isSafeInteger(unitPrice) || unitPrice < 0) return setToast('Le prix doit être un montant valide en GNF.')
    if (stock + (editingSale?.quantity ?? 0) < quantity) return setToast('Stock insuffisant. Ajoutez une entrée avant la vente.')

    let clientId = String(form.get('clientId') || '')
    let clientName = String(form.get('clientName') || '').trim()
    if (!clientName) return setToast('Sélectionnez ou saisissez un client.')
    let newClient: Client | undefined
    if (!clientId) {
      clientId = uid()
      newClient = {
        id: clientId,
        name: clientName,
        phone: String(form.get('phone') || '').trim(),
        neighborhood: String(form.get('neighborhood') || '').trim(),
        address: String(form.get('address') || '').trim(),
        createdAt: now(),
        updatedAt: now(),
      }
    }

    const shipping = shippingForZone(zone, settings)
    const total = quantity * unitPrice + shipping
    amountPaid = paymentStatus === 'Oui' ? total : Math.max(0, Math.min(amountPaid, total))
    if (paymentStatus === 'Non') amountPaid = 0
    const saleId = editingSale?.id ?? uid()
    await db.transaction('rw', [db.clients, db.sales, db.stockMovements, db.audit], async () => {
      const currentSale = editingSale ? await db.sales.get(saleId) : undefined
      if (newClient) await db.clients.put(newClient)
      await db.sales.put({
        id: saleId,
        date: String(form.get('date') || today()),
        clientId,
        clientName,
        neighborhood: String(form.get('neighborhood') || '').trim(),
        zone,
        quantity,
        unitPrice,
        shippingCharged: shipping,
        total,
        paymentStatus,
        amountPaid,
        note: String(form.get('note') || '').trim(),
        status: 'Actif',
        createdAt: currentSale?.createdAt ?? now(),
        updatedAt: now(),
      })
      const stockMovement = editingSale
        ? await db.stockMovements.where({ referenceType: 'VENTE', referenceId: saleId, type: 'Sortie' }).first()
        : undefined
      await db.stockMovements.put({
        id: stockMovement?.id ?? uid(),
        date: String(form.get('date') || today()),
        type: 'Sortie',
        quantity,
        observation: `Vente ${clientName}`,
        referenceType: 'VENTE',
        referenceId: saleId,
        createdAt: stockMovement?.createdAt ?? now(),
      })
      await log(editingSale ? 'Modification' : 'Création', 'VENTE', saleId, `${quantity} bidon(s) pour ${clientName}, total ${total}`)
    })
    setEditingSale(null)
    setShowSaleForm(false)
    setToast(editingSale ? 'Vente modifiée.' : 'Vente enregistrée.')
  }

  async function cancelSale(sale: Sale) {
    if (!window.confirm('Annuler cette vente ? Le stock sera remis en entrée.')) return
    await db.transaction('rw', [db.sales, db.stockMovements, db.audit], async () => {
      await db.sales.update(sale.id, { status: 'Annulé', updatedAt: now() })
      await db.stockMovements.put({
        id: uid(),
        date: today(),
        type: 'Entrée',
        quantity: sale.quantity,
        observation: `Annulation vente ${sale.clientName}`,
        referenceType: 'VENTE',
        referenceId: sale.id,
        createdAt: now(),
      })
      await log('Annulation', 'VENTE', sale.id, `Vente annulée, ${sale.quantity} bidon(s) remis en stock`)
    })
    setToast('Vente annulée et stock restauré.')
  }

  async function collectRemaining(sale: Sale) {
    await db.transaction('rw', [db.sales, db.audit], async () => {
      await db.sales.update(sale.id, {
        amountPaid: sale.total,
        paymentStatus: 'Oui',
        updatedAt: now(),
      })
      await log('Encaissement', 'VENTE', sale.id, `Solde encaissé : ${formatGNF(sale.total - sale.amountPaid)}`)
    })
    setToast('Solde encaissé.')
  }

  async function addStock(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const form = new FormData(event.currentTarget)
    const quantity = Number(form.get('quantity'))
    const type = String(form.get('type')) as StockMovement['type']
    if (quantity <= 0) return setToast('La quantité doit être supérieure à zéro.')
    if (editingMovement?.referenceType === 'VENTE') return setToast('Modifiez cette sortie depuis la vente correspondante.')
    const oldContribution = editingMovement ? (editingMovement.type === 'Entrée' ? editingMovement.quantity : -editingMovement.quantity) : 0
    const newContribution = type === 'Entrée' ? quantity : -quantity
    if (stock - oldContribution + newContribution < 0) return setToast('Ce mouvement rendrait le stock négatif.')
    const id = editingMovement?.id ?? uid()
    await db.transaction('rw', [db.stockMovements, db.audit], async () => {
      await db.stockMovements.put({
        id,
        date: String(form.get('date') || today()),
        type,
        quantity,
        observation: String(form.get('observation') || '').trim(),
        referenceType: type === 'Entrée' ? 'ENTREE' : 'AJUSTEMENT',
        createdAt: editingMovement?.createdAt ?? now(),
      })
      await log(editingMovement ? 'Modification' : 'Mouvement stock', 'STOCK', id, `${type} de ${quantity} bidon(s)`)
    })
    setEditingMovement(null)
    setShowStockForm(false)
    setToast(editingMovement ? 'Mouvement modifié.' : 'Mouvement enregistré.')
  }

  async function addDelivery(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const form = new FormData(event.currentTarget)
    const saleId = String(form.get('saleId'))
    const sale = sales.find((item) => item.id === saleId)
    if (!sale) return setToast('Sélectionnez une vente valide.')
    if (sale.zone === 'Retrait dépôt') return setToast('Cette vente est en retrait dépôt, aucune livraison ne peut y être associée.')
    const quantity = Number(form.get('quantity') || sale.quantity)
    const chargedToClient = Number(form.get('charged') || sale.shippingCharged)
    const realCost = Number(form.get('cost') || 0)
    if (!Number.isSafeInteger(quantity) || quantity <= 0 || !Number.isSafeInteger(chargedToClient) || chargedToClient < 0 || !Number.isSafeInteger(realCost) || realCost < 0) {
      return setToast('Vérifiez la quantité et les montants de la livraison.')
    }
    const id = editingDelivery?.id ?? uid()
    await db.transaction('rw', [db.deliveries, db.audit], async () => {
      await db.deliveries.put({
        id,
        date: String(form.get('date') || today()),
        saleId,
        clientName: sale.clientName,
        zone: sale.zone as Exclude<Zone, 'Retrait dépôt'>,
        quantity,
        place: String(form.get('place')).trim(),
        chargedToClient,
        realCost,
        status: String(form.get('status')) as Delivery['status'],
        createdAt: editingDelivery?.createdAt ?? now(),
        updatedAt: now(),
      })
      await log(editingDelivery ? 'Modification' : 'Création', 'LIVRAISON', id, `Livraison liée à la vente ${saleId}`)
    })
    setEditingDelivery(null)
    setToast(editingDelivery ? 'Livraison modifiée.' : 'Livraison enregistrée.')
  }

  async function completeDelivery(delivery: Delivery) {
    await db.deliveries.update(delivery.id, { status: 'Terminée', updatedAt: now() })
    await log('Modification', 'LIVRAISON', delivery.id, 'Livraison marquée terminée')
    setToast('Livraison terminée.')
  }

  async function addExpense(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const form = new FormData(event.currentTarget)
    const amount = Number(form.get('amount'))
    if (amount <= 0) return setToast('Saisissez un montant valide.')
    const id = editingExpense?.id ?? uid()
    await db.transaction('rw', [db.expenses, db.audit], async () => {
      await db.expenses.put({
        id,
        date: String(form.get('date') || today()),
        category: String(form.get('category')) as ExpenseCategory,
        description: String(form.get('description') || '').trim(),
        amount,
        createdAt: editingExpense?.createdAt ?? now(),
        updatedAt: now(),
      })
      await log(editingExpense ? 'Modification' : 'Création', 'DEPENSE', id, `${amount} GNF`)
    })
    setEditingExpense(null)
    setShowExpenseForm(false)
    setToast(editingExpense ? 'Dépense modifiée.' : 'Dépense enregistrée.')
  }

  async function saveSettings(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const form = new FormData(event.currentTarget)
    await db.transaction('rw', [db.settings, db.audit], async () => {
      await db.settings.put({
        id: 'settings',
        purchasePrice: Number(form.get('purchasePrice')),
        salePrice: Number(form.get('salePrice')),
        zone1: Number(form.get('zone1')),
        zone2: Number(form.get('zone2')),
        zone3: Number(form.get('zone3')),
        lowStockThreshold: Number(form.get('lowStockThreshold')),
        companyName: String(form.get('companyName')).trim(),
        phone: String(form.get('phone')).trim(),
      })
      await log('Modification', 'PARAMETRES', 'settings', 'Paramètres commerciaux modifiés')
    })
    setToast('Paramètres enregistrés.')
  }

  async function saveClient(event: React.FormEvent<HTMLFormElement>, existing?: Client | null) {
    event.preventDefault()
    const form = new FormData(event.currentTarget)
    const id = existing?.id ?? uid()
    const client: Client = {
      id,
      name: String(form.get('name') || '').trim(),
      phone: String(form.get('phone') || '').trim(),
      neighborhood: String(form.get('neighborhood') || '').trim(),
      address: String(form.get('address') || '').trim(),
      createdAt: existing?.createdAt ?? now(),
      updatedAt: now(),
    }
    if (!client.name) return setToast('Le nom du client est obligatoire.')
    await db.transaction('rw', [db.clients, db.sales, db.audit], async () => {
      await db.clients.put(client)
      if (existing) {
        await db.sales.where('clientId').equals(existing.id).modify({
          clientName: client.name,
          neighborhood: client.neighborhood,
          updatedAt: now(),
        })
      }
      await log(existing ? 'Modification' : 'Création', 'CLIENT', id, `Fiche client ${client.name}`)
    })
    setToast(existing ? 'Client modifié.' : 'Client ajouté.')
  }

  async function exportBackup() {
    const backup = {
      app: 'Huile Rouge Manager',
      version: 1,
      exportedAt: now(),
      settings: await db.settings.toArray(),
      clients: await db.clients.toArray(),
      sales: await db.sales.toArray(),
      deliveries: await db.deliveries.toArray(),
      stockMovements: await db.stockMovements.toArray(),
      expenses: await db.expenses.toArray(),
      audit: await db.audit.toArray(),
    }
    const checksum = await checksumJson(backup)
    const blob = new Blob([JSON.stringify({ ...backup, checksum }, null, 2)], { type: 'application/json' })
    downloadBlob(blob, `sauvegarde-huile-rouge-${today()}.json`)
    setToast('Sauvegarde exportée.')
  }

  async function restoreBackup(file: File) {
    try {
      const parsed = JSON.parse(await file.text()) as Record<string, unknown> & { checksum?: string }
      if (parsed.app !== 'Huile Rouge Manager' || !parsed.checksum) throw new Error('Format invalide')
      const valid = await verifyBackupIntegrity(parsed as unknown as { checksum: string })
      if (!valid) throw new Error('Empreinte incorrecte')
      const backup = JSON.parse(JSON.stringify(parsed)) as Record<string, unknown>
      delete backup.checksum
      if (!window.confirm('Remplacer toutes les données locales par cette sauvegarde ?')) return
      await db.transaction('rw', [db.settings, db.clients, db.sales, db.deliveries, db.stockMovements, db.expenses, db.audit], async () => {
        await Promise.all([
          db.settings.clear(), db.clients.clear(), db.sales.clear(), db.deliveries.clear(),
          db.stockMovements.clear(), db.expenses.clear(), db.audit.clear(),
        ])
        await db.settings.bulkPut((backup.settings as Settings[]) || [])
        await db.clients.bulkPut((backup.clients as never[]) || [])
        await db.sales.bulkPut((backup.sales as never[]) || [])
        await db.deliveries.bulkPut((backup.deliveries as never[]) || [])
        await db.stockMovements.bulkPut((backup.stockMovements as never[]) || [])
        await db.expenses.bulkPut((backup.expenses as never[]) || [])
        await db.audit.bulkPut((backup.audit as never[]) || [])
      })
      setToast('Sauvegarde restaurée.')
    } catch {
      setToast('Sauvegarde invalide ou corrompue.')
    }
  }

  async function importExcel(file: File) {
    try {
      const workbook = XLSX.read(await file.arrayBuffer(), { type: 'array', cellDates: true })
      const salesRows = workbook.Sheets['VENTES']
      const stockRows = workbook.Sheets['STOCK']
      const expenseRows = workbook.Sheets[workbook.SheetNames.find((name) => name.replace(' ', '').toUpperCase().startsWith('DEPENSE')) || '']
      const parameterSheetName = workbook.SheetNames.find((name) => name.includes('PARAM')) ?? ''
      const parameterRows = workbook.Sheets[parameterSheetName]
      if (!salesRows && !stockRows && !expenseRows) throw new Error('Feuilles introuvables')
      if (!window.confirm('Importer les données trouvées dans ce classeur ? Les données locales existantes seront conservées.')) return

      await db.transaction('rw', [db.settings, db.clients, db.sales, db.stockMovements, db.expenses, db.audit], async () => {
        if (parameterRows) {
          const matrix = XLSX.utils.sheet_to_json(parameterRows, { header: 1 }) as unknown[][]
          const values = new Map(matrix.filter((row) => row.length >= 2).map((row) => [String(row[0]), Number(row[1])]))
          await db.settings.put({
            ...settings,
            salePrice: values.get('Prix bidon 20L au dépôt (GNF)') || settings.salePrice,
            purchasePrice: values.get('Coût rendu Conakry / bidon (GNF)') || settings.purchasePrice,
            zone1: values.get('Livraison Zone 1 — proche (GNF)') || settings.zone1,
            zone2: values.get('Livraison Zone 2 — périphérie (GNF)') || settings.zone2,
            zone3: values.get('Livraison Zone 3 — éloigné (GNF)') || settings.zone3,
          })
        }
        if (stockRows) {
          const rows = XLSX.utils.sheet_to_json<Record<string, unknown>>(stockRows, { range: 2 })
          for (const row of rows) {
            const dateValue = row.Date as unknown
            const type = row['Entrée ou Sortie ?'] as 'Entrée' | 'Sortie'
            const quantity = Number(row['Nb bidons'])
            if (!dateValue || !type || !quantity) continue
            await db.stockMovements.put({
              id: uid(), date: excelDate(dateValue), type, quantity,
              observation: String(row.Observations || ''),
              referenceType: type === 'Entrée' ? 'ENTREE' : 'AJUSTEMENT',
              createdAt: now(),
            })
          }
        }
        if (expenseRows) {
          const rows = XLSX.utils.sheet_to_json<Record<string, unknown>>(expenseRows, { range: 2 })
          for (const row of rows) {
            const dateValue = row.Date
            const amount = Number(row['Montant sorti (GNF)'] || 0)
            if (!dateValue || !amount) continue
            await db.expenses.put({
              id: uid(), date: excelDate(dateValue),
              category: String(row['Catégorie'] || 'Divers') as ExpenseCategory,
              description: String(row.Description || ''),
              amount, createdAt: now(), updatedAt: now(),
            })
          }
        }
        if (salesRows) {
          const rows = XLSX.utils.sheet_to_json<Record<string, unknown>>(salesRows, { range: 2 })
          for (const row of rows) {
            const dateValue = row.Date
            const name = String(row.Client || '').trim()
            const quantity = Number(row['Nb bidons'])
            if (!dateValue || !name || !quantity) continue
            const clientId = uid()
            await db.clients.put({
              id: clientId, name, phone: '', neighborhood: String(row.Quartier || ''),
              address: '', createdAt: now(), updatedAt: now(),
            })
            const zone = String(row.Zone || 'Retrait dépôt') as Zone
            const unitPrice = Number(row['Prix bidons']) || settings.salePrice
            const shipping = Number(row['Livraison payée']) || 0
            const total = Number(row.TOTAL) || quantity * unitPrice + shipping
            const status = String(row['Payé ?'] || 'Non') as Sale['paymentStatus']
            await db.sales.put({
              id: uid(), date: excelDate(dateValue), clientId, clientName: name,
              neighborhood: String(row.Quartier || ''), zone, quantity, unitPrice,
              shippingCharged: shipping, total, paymentStatus: status,
              amountPaid: status === 'Oui' ? total : status === 'Partiel' ? 0 : 0,
              note: 'Importé depuis Excel', status: 'Actif', createdAt: now(), updatedAt: now(),
            })
          }
        }
        await log('Import', 'EXCEL', file.name, 'Données importées depuis le classeur')
      })
      setToast('Import Excel terminé.')
    } catch {
      setToast('Impossible de lire ce classeur Excel.')
    }
  }

  function exportExcel() {
    const workbook = XLSX.utils.book_new()
    XLSX.utils.book_append_sheet(workbook, XLSX.utils.json_to_sheet(sales.map((sale) => ({
      Date: sale.date, Client: sale.clientName, Quartier: sale.neighborhood, Zone: sale.zone,
      'Nb bidons': sale.quantity, 'Prix bidons': sale.unitPrice,
      'Livraison payée': sale.shippingCharged, TOTAL: sale.total, 'Payé ?': sale.paymentStatus,
      'Montant encaissé': sale.amountPaid,
    }))), 'VENTES')
    XLSX.utils.book_append_sheet(workbook, XLSX.utils.json_to_sheet(deliveries.map((delivery) => ({
      Date: delivery.date, Client: delivery.clientName, Zone: delivery.zone,
      'Nb bidons': delivery.quantity, 'Coût réel course': delivery.realCost,
      'Payé par le client': delivery.chargedToClient,
      'Gain / Perte': delivery.chargedToClient - delivery.realCost,
    }))), 'LIVRAISONS')
    XLSX.utils.book_append_sheet(workbook, XLSX.utils.json_to_sheet(movements.map((movement) => ({
      Date: movement.date, 'Entrée ou Sortie ?': movement.type,
      'Nb bidons': movement.quantity, Observations: movement.observation,
    }))), 'STOCK')
    XLSX.utils.book_append_sheet(workbook, XLSX.utils.json_to_sheet(expenses.map((expense) => ({
      Date: expense.date, Catégorie: expense.category,
      Description: expense.description, 'Montant sorti (GNF)': expense.amount,
    }))), 'DEPENSES')
    XLSX.writeFile(workbook, `rapport-huile-rouge-${today()}.xlsx`)
  }

  const navItems: Array<{ id: Page; label: string; icon: typeof Home }> = [
    { id: 'accueil', label: 'Accueil', icon: Home },
    { id: 'ventes', label: 'Ventes', icon: ShoppingCart },
    { id: 'stock', label: 'Stock', icon: Boxes },
    { id: 'finances', label: 'Finances', icon: WalletCards },
    { id: 'menu', label: 'Menu', icon: Menu },
  ]

  return (
    <div className="app-shell">
      <header className={`topbar ${page === 'accueil' ? 'home-topbar' : ''}`}>
        <div>
          <p className="eyebrow">{settings.companyName}</p>
          <div className="topbar-title">
            {page !== 'accueil' && <button className="back-button" onClick={goBack} aria-label="Retour"><ArrowLeft size={20} /><span>Retour</span></button>}
            <h1>{page === 'accueil' ? 'Votre activité' : pageTitle(page)}</h1>
          </div>
        </div>
        {page === 'accueil' && (
          <div className="date-chip" aria-label={`Aujourd’hui, ${accessibleDashboardDate}`}>
            <CalendarDays size={16} /><span>{dashboardDate}</span>
          </div>
        )}
      </header>

      <main className="content" key={`${page}-${page === 'menu' ? menuPage : ''}`}>
        {page === 'accueil' && (
          <Dashboard
            summary={summary} stock={stock} threshold={settings.lowStockThreshold}
            period={period} setPeriod={setPeriod} sales={filteredSales}
            onOpenSales={() => navigate('ventes')} onOpenStock={() => navigate('stock')}
            onNewSale={() => { setEditingSale(null); setShowSaleForm(true); navigate('ventes') }}
          />
        )}
        {page === 'ventes' && (
          <section>
            <div className="section-heading">
              <div><p className="eyebrow">Historique</p><h2>Ventes</h2></div>
              <button className="primary-button" onClick={() => { setEditingSale(null); setShowSaleForm(true) }}><Plus size={18} /> Nouvelle vente</button>
            </div>
            {showSaleForm && (
              <SaleForm key={editingSale?.id ?? 'new-sale'} settings={settings} clients={clients} stock={stock} sale={editingSale} onSubmit={addSale} onClose={() => { setShowSaleForm(false); setEditingSale(null) }} />
            )}
            <div className="list-card">
              {sales.length === 0 && <Empty text="Aucune vente enregistrée." />}
              {sales.map((sale) => (
                <article className="record" key={sale.id}>
                  <div className="record-main">
                    <span className={`status-badge ${sale.status === 'Annulé' ? 'muted' : sale.paymentStatus === 'Non' ? 'unpaid' : sale.paymentStatus === 'Partiel' ? 'partial' : 'paid'}`}>
                      {sale.status === 'Annulé' ? 'Annulée' : sale.paymentStatus}
                    </span>
                    <strong>{sale.clientName}</strong>
                    <small>{sale.date} · {sale.quantity} bidon(s) · {sale.zone}</small>
                  </div>
                  <div className="record-actions">
                    <strong>{formatGNF(sale.total)}</strong>
                    {sale.status === 'Actif' && sale.amountPaid < sale.total && (
                      <button className="text-button icon-text-button" onClick={() => collectRemaining(sale)}><Banknote size={16} /> Encaisser</button>
                    )}
                    {sale.status === 'Actif' && (
                      <button className="icon-button danger" aria-label="Annuler la vente" title="Annuler la vente" onClick={() => cancelSale(sale)}><CircleX size={18} /></button>
                    )}
                    {sale.status === 'Actif' && (
                      <button className="icon-button edit-button" aria-label="Modifier la vente" title="Modifier la vente" onClick={() => { setEditingSale(sale); setShowSaleForm(true) }}><Pencil size={16} /></button>
                    )}
                  </div>
                </article>
              ))}
            </div>
          </section>
        )}
        {page === 'stock' && (
          <section>
            <div className="section-heading">
              <div><p className="eyebrow">Inventaire</p><h2>{stock} bidons disponibles</h2></div>
              <button className="primary-button" onClick={() => { setEditingMovement(null); setShowStockForm(true) }}><PackagePlus size={18} /> Mouvement</button>
            </div>
            {stock <= settings.lowStockThreshold && (
              <div className="warning-banner">Stock faible : {stock} bidon(s) restant(s).</div>
            )}
            {showStockForm && (
              <StockForm key={editingMovement?.id ?? 'new-stock'} movement={editingMovement} onSubmit={addStock} onClose={() => { setShowStockForm(false); setEditingMovement(null) }} />
            )}
            <div className="list-card">
              {movements.map((movement) => (
                <article className="record" key={movement.id}>
                  <div className="record-main">
                    <strong>{movement.type} · {movement.quantity} bidon(s)</strong>
                    <small>{movement.date} · {movement.observation}</small>
                  </div>
                  <div className="inline-actions">
                    <History size={18} className="muted-icon" />
                    {movement.referenceType !== 'VENTE' && <button className="icon-button edit-button" aria-label="Modifier le mouvement" onClick={() => { setEditingMovement(movement); setShowStockForm(true) }}><Pencil size={16} /></button>}
                  </div>
                </article>
              ))}
              {movements.length === 0 && <Empty text="Aucun mouvement de stock." />}
            </div>
          </section>
        )}
        {page === 'finances' && (
          <Finances
            summary={summary} expenses={filteredExpenses} period={period} setPeriod={setPeriod}
            showExpenseForm={showExpenseForm} setShowExpenseForm={setShowExpenseForm}
            addExpense={addExpense} exportExcel={exportExcel} onEditExpense={(expense) => { setEditingExpense(expense); setShowExpenseForm(true) }} onCancelExpense={() => { setEditingExpense(null); setShowExpenseForm(false) }} editingExpense={editingExpense}
          />
        )}
        {page === 'menu' && (
          <section>
            <div className="menu-tabs">
              {[
                ['clients', Users, 'Clients'], ['livraisons', Truck, 'Livraisons'],
                ['depenses', ReceiptText, 'Dépenses'], ['parametres', SettingsIcon, 'Paramètres'],
                ['sauvegarde', Download, 'Sauvegarde'],
              ].map(([id, Icon, label]) => (
                <button key={String(id)} className={menuPage === id ? 'active' : ''} onClick={() => setMenuPage(id as MenuPage)}>
                  <Icon size={18} /> {String(label)}
                </button>
              ))}
            </div>
            {menuPage === 'clients' && <ClientsPage clients={clients} sales={sales} onSave={saveClient} />}
            {menuPage === 'livraisons' && (
              <DeliveriesPage sales={sales} deliveries={deliveries} editingDelivery={editingDelivery} setEditingDelivery={setEditingDelivery} addDelivery={addDelivery} completeDelivery={completeDelivery} />
            )}
            {menuPage === 'depenses' && (
              <ExpenseList expenses={expenses} addExpense={addExpense} editingExpense={editingExpense} onEdit={setEditingExpense} />
            )}
            {menuPage === 'parametres' && <SettingsPage settings={settings} onSubmit={saveSettings} />}
            {menuPage === 'sauvegarde' && (
              <BackupPage exportBackup={exportBackup} restoreBackup={restoreBackup} importExcel={importExcel} />
            )}
          </section>
        )}
      </main>

      <nav className="bottom-nav" aria-label="Navigation principale">
        {navItems.map(({ id, label, icon: Icon }) => (
          <button key={id} className={page === id ? 'active' : ''} onClick={() => navigate(id)}>
            <Icon size={21} />
            <span>{label}</span>
          </button>
        ))}
      </nav>
      {toast && <div className="toast">{toast}</div>}
    </div>
  )
}

function pageTitle(page: Page) {
  return { accueil: 'Tableau de bord', ventes: 'Ventes', stock: 'Gestion du stock', finances: 'Finances', menu: 'Menu' }[page]
}

function filterByPeriod<T extends { date: string }>(items: T[], period: Period): T[] {
  if (period === 'tout') return items
  const nowDate = new Date()
  const dateString = (item: T) => new Date(`${item.date}T00:00:00`)
  return items.filter((item) => {
    const date = dateString(item)
    if (period === 'jour') return date.toDateString() === nowDate.toDateString()
    if (period === 'semaine') {
      const start = new Date(nowDate)
      start.setDate(nowDate.getDate() - 6)
      return date >= start
    }
    return date.getMonth() === nowDate.getMonth() && date.getFullYear() === nowDate.getFullYear()
  })
}

function excelDate(value: unknown): string {
  if (value instanceof Date) return value.toISOString().slice(0, 10)
  if (typeof value === 'number') {
    const date = XLSX.SSF.parse_date_code(value)
    if (date) return `${date.y}-${String(date.m).padStart(2, '0')}-${String(date.d).padStart(2, '0')}`
  }
  return String(value)
}

function downloadBlob(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob)
  const anchor = document.createElement('a')
  anchor.href = url
  anchor.download = filename
  anchor.click()
  URL.revokeObjectURL(url)
}

function Dashboard({ summary, stock, threshold, period, setPeriod, sales, onOpenSales, onOpenStock, onNewSale }: {
  summary: ReturnType<typeof calculateFinancialSummary>
  stock: number
  threshold: number
  period: Period
  setPeriod: (period: Period) => void
  sales: Sale[]
  onOpenSales: () => void
  onOpenStock: () => void
  onNewSale: () => void
}) {
  return (
    <>
      <div className="dashboard-toolbar"><PeriodSelector period={period} setPeriod={setPeriod} /></div>
      <article className="revenue-card">
        <div className="revenue-card-heading">
          <div className="revenue-icon"><CircleDollarSign size={19} /></div>
          <span>Chiffre d’affaires</span>
        </div>
        <strong>{formatGNF(summary.revenue)}</strong>
        <small>Ventes enregistrées sur la période</small>
        <div className="revenue-card-divider" />
        <div className="revenue-card-metrics">
          <div><span>Montant encaissé</span><strong>{formatGNF(summary.collected)}</strong></div>
          <div><span>Reste à recevoir</span><strong>{formatGNF(summary.receivables)}</strong></div>
        </div>
      </article>
      <article className="profit-summary">
        <div className="profit-summary-title"><TrendingUp size={17} /><span>Rentabilité estimée</span></div>
        <div className="profit-summary-values">
          <div><small>Marge brute</small><strong>{formatGNF(summary.grossProfit)}</strong></div>
          <div className="profit-summary-divider" />
          <div><small>Bénéfice net</small><strong>{formatGNF(summary.netProfit)}</strong></div>
        </div>
        <div className="profit-expense"><span>Dépenses</span><strong>{formatGNF(summary.expenses)}</strong></div>
      </article>
      <div className="dashboard-actions">
        <button onClick={onOpenStock} className={stock <= threshold ? 'stock-alert' : ''}>
          <Boxes size={22} /><span><strong>{stock} bidons</strong><small>Stock disponible</small></span><ChevronRight size={18} />
        </button>
        <button onClick={onOpenSales}>
          <ShoppingCart size={22} /><span><strong>{summary.soldQuantity} bidons</strong><small>Quantité vendue</small></span><ChevronRight size={18} />
        </button>
      </div>
      <section className="section-block">
        <div className="section-heading compact">
          <h2>Dernières ventes</h2>
          <button className="text-button" onClick={onOpenSales}>Tout voir</button>
        </div>
        <div className="list-card compact-list">
          {sales.slice(0, 5).map((sale) => (
            <article className="record" key={sale.id}>
              <div className="record-main"><strong>{sale.clientName}</strong><small>{sale.date} · {sale.quantity} bidon(s)</small></div>
              <strong>{formatGNF(sale.total)}</strong>
            </article>
          ))}
          {sales.length === 0 && <Empty text="Aucune vente sur cette période." />}
        </div>
      </section>
      <button className="dashboard-fab" onClick={onNewSale} aria-label="Créer une vente" title="Créer une vente"><Plus size={25} /></button>
    </>
  )
}

function PeriodSelector({ period, setPeriod }: { period: Period; setPeriod: (period: Period) => void }) {
  return (
    <label className="period-filter">
      <CalendarDays size={17} aria-hidden="true" />
      <select aria-label="Période d’affichage" value={period} onChange={(event) => setPeriod(event.target.value as Period)}>
        <option value="jour">Aujourd’hui</option>
        <option value="semaine">7 derniers jours</option>
        <option value="mois">Ce mois</option>
        <option value="tout">Tout l’historique</option>
      </select>
      <ChevronDown size={16} aria-hidden="true" />
    </label>
  )
}

function SaleForm({ settings, clients, stock, sale, onSubmit, onClose }: {
  settings: Settings
  clients: Client[]
  stock: number
  sale: Sale | null
  onSubmit: (event: React.FormEvent<HTMLFormElement>) => void
  onClose: () => void
}) {
  const [clientId, setClientId] = useState(sale?.clientId ?? '')
  const [zone, setZone] = useState<Zone>(sale?.zone ?? 'Retrait dépôt')
  const [quantity, setQuantity] = useState(sale?.quantity ?? 1)
  const [unitPrice, setUnitPrice] = useState(sale?.unitPrice ?? settings.salePrice)
  const [paymentStatus, setPaymentStatus] = useState<Sale['paymentStatus']>(sale?.paymentStatus ?? 'Oui')
  const selected = clients.find((client) => client.id === clientId)
  const shipping = shippingForZone(zone, settings)
  const total = quantity * unitPrice + shipping
  return (
    <form className="form-card" onSubmit={onSubmit}>
      <div className="form-title"><h2>{sale ? 'Modifier la vente' : 'Nouvelle vente'}</h2><button type="button" className="icon-text-button" onClick={onClose}><ArrowLeft size={16} /> Retour</button></div>
      <div className="form-grid">
        <label>Date<input name="date" type="date" defaultValue={sale?.date ?? today()} required /></label>
        <label>Client
          <select value={clientId} onChange={(event) => setClientId(event.target.value)} name="clientId">
            <option value="">Nouveau client</option>
            {clients.map((client) => <option key={client.id} value={client.id}>{client.name}</option>)}
          </select>
        </label>
        {!clientId && <>
          <label>Nom du client<input name="clientName" defaultValue={sale?.clientName ?? ''} required /></label>
          <label>Téléphone<input name="phone" inputMode="tel" /></label>
        </>}
        {clientId && <input type="hidden" name="clientName" value={selected?.name || ''} />}
        <label>Quartier<input name="neighborhood" defaultValue={sale?.neighborhood || selected?.neighborhood || ''} /></label>
        <label>Adresse<input name="address" defaultValue={selected?.address || ''} /></label>
        <label>Zone
          <select name="zone" value={zone} onChange={(event) => setZone(event.target.value as Zone)}>
            <option>Retrait dépôt</option><option>Zone 1</option><option>Zone 2</option><option>Zone 3</option>
          </select>
        </label>
        <label>Prix du bidon (GNF)<input name="unitPrice" type="number" min="0" value={unitPrice} onChange={(event) => setUnitPrice(Number(event.target.value))} required /></label>
        <label>Nombre de bidons<input name="quantity" type="number" min="1" value={quantity} onChange={(event) => setQuantity(Number(event.target.value))} required /></label>
        <label>Paiement
          <select name="paymentStatus" value={paymentStatus} onChange={(event) => setPaymentStatus(event.target.value as Sale['paymentStatus'])}>
            <option value="Oui">Complet</option><option value="Partiel">Partiel</option><option value="Non">Non payé</option>
          </select>
        </label>
        {paymentStatus === 'Partiel' && <label>Montant encaissé<input name="amountPaid" type="number" min="0" max={total} defaultValue={sale?.amountPaid ?? 0} /></label>}
        <label className="full">Note<input name="note" defaultValue={sale?.note ?? ''} /></label>
      </div>
      <div className="sale-summary">
        <span>{quantity} × {formatGNF(unitPrice)}{zone !== 'Retrait dépôt' ? ` + livraison ${formatGNF(shipping)}` : ''}</span>
        <strong>{formatGNF(total)}</strong>
      </div>
      <p className="stock-caption">Stock après vente : {stock + (sale?.quantity ?? 0) - quantity} bidons</p>
      <button className="primary-button full-button" type="submit"><Save size={17} /> {sale ? 'Enregistrer les modifications' : 'Enregistrer la vente'}</button>
    </form>
  )
}

function StockForm({ movement, onSubmit, onClose }: {
  movement: StockMovement | null
  onSubmit: (event: React.FormEvent<HTMLFormElement>) => void
  onClose: () => void
}) {
  return (
    <form className="form-card" onSubmit={onSubmit}>
      <div className="form-title"><h2>{movement ? 'Modifier le mouvement' : 'Mouvement de stock'}</h2><button type="button" className="icon-text-button" onClick={onClose}><ArrowLeft size={16} /> Retour</button></div>
      <div className="form-grid">
        <label>Date<input name="date" type="date" defaultValue={movement?.date ?? today()} /></label>
        <label>Type<select name="type" defaultValue={movement?.type ?? 'Entrée'}><option>Entrée</option><option>Sortie</option></select></label>
        <label>Nombre de bidons<input name="quantity" type="number" min="1" defaultValue={movement?.quantity ?? ''} required /></label>
        <label>Observation<input name="observation" defaultValue={movement?.observation ?? ''} /></label>
      </div>
      <button className="primary-button full-button" type="submit"><Save size={17} /> {movement ? 'Enregistrer les modifications' : 'Enregistrer le mouvement'}</button>
    </form>
  )
}

function Finances({ summary, expenses, period, setPeriod, showExpenseForm, setShowExpenseForm, addExpense, exportExcel, editingExpense, onEditExpense, onCancelExpense }: {
  summary: ReturnType<typeof calculateFinancialSummary>
  expenses: Expense[]
  period: Period
  setPeriod: (period: Period) => void
  showExpenseForm: boolean
  setShowExpenseForm: (show: boolean) => void
  addExpense: (event: React.FormEvent<HTMLFormElement>) => void
  exportExcel: () => void
  editingExpense: Expense | null
  onEditExpense: (expense: Expense) => void
  onCancelExpense: () => void
}) {
  return (
    <section>
      <div className="finance-toolbar">
        <PeriodSelector period={period} setPeriod={setPeriod} />
        <button className="secondary-button" onClick={exportExcel}><Download size={17} /> Export Excel</button>
      </div>
      <div className="section-heading"><h2>Bilan financier</h2></div>
      <article className="finance-profit-highlight">
        <div className="finance-profit-title"><TrendingUp size={18} /><span>Bénéfice net estimé</span></div>
        <strong>{formatGNF(summary.netProfit)}</strong>
        <small>Après déduction des dépenses</small>
      </article>
      <div className="finance-highlights">
        <article><span>Chiffre d’affaires</span><strong>{formatGNF(summary.revenue)}</strong></article>
        <article><span>Montant encaissé</span><strong>{formatGNF(summary.collected)}</strong></article>
        <article><span>À recevoir</span><strong>{formatGNF(summary.receivables)}</strong></article>
        <article><span>Dépenses</span><strong>{formatGNF(summary.expenses)}</strong></article>
      </div>
      <details className="finance-details">
        <summary><span>Voir le détail du bilan</span><ChevronDown size={17} /></summary>
        <div className="finance-list">
          <FinanceRow label="Total des ventes" value={summary.revenue} />
          <FinanceRow label="Total encaissé" value={summary.collected} />
          <FinanceRow label="Créances clients" value={summary.receivables} />
          <FinanceRow label="Coût marchandises vendues" value={summary.costOfGoodsSold} />
          <FinanceRow label="Total des dépenses" value={summary.expenses} />
          <FinanceRow label="Coût réel des livraisons" value={summary.deliveryCost} />
          <FinanceRow label="Marge brute estimée" value={summary.grossProfit} emphasized />
          <FinanceRow label="Bénéfice net estimé" value={summary.netProfit} emphasized />
        </div>
      </details>
      <div className="section-heading">
        <h2>Dépenses</h2>
        <button className="primary-button" onClick={() => { onCancelExpense(); setShowExpenseForm(true) }}><Plus size={17} /> Ajouter</button>
      </div>
      {showExpenseForm && (
        <ExpenseForm key={editingExpense?.id ?? 'new-finance-expense'} expense={editingExpense} onSubmit={addExpense} onClose={onCancelExpense} modal />
      )}
      <div className="list-card">
        {expenses.map((expense) => (
          <article className="record" key={expense.id}>
            <div className="record-main"><strong>{expense.category}</strong><small>{expense.date} · {expense.description}</small></div>
            <div className="inline-actions"><strong>{formatGNF(expense.amount)}</strong><button className="icon-button edit-button" aria-label="Modifier la dépense" onClick={() => onEditExpense(expense)}><Pencil size={16} /></button></div>
          </article>
        ))}
        {expenses.length === 0 && <Empty text="Aucune dépense." />}
      </div>
    </section>
  )
}

function ExpenseForm({ expense, onSubmit, onClose, modal = false }: {
  expense: Expense | null
  onSubmit: (event: React.FormEvent<HTMLFormElement>) => void
  onClose: () => void
  modal?: boolean
}) {
  useEffect(() => {
    if (!modal) return
    const previousOverflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === 'Escape') onClose()
    }
    window.addEventListener('keydown', handleKeyDown)
    return () => {
      document.body.style.overflow = previousOverflow
      window.removeEventListener('keydown', handleKeyDown)
    }
  }, [modal, onClose])
  const form = (
    <form className="form-card" onSubmit={onSubmit}>
      <div className="form-title"><h2 id={modal ? 'expense-modal-title' : undefined}>{expense ? 'Modifier la dépense' : 'Nouvelle dépense'}</h2><button type="button" className="icon-button edit-button" aria-label="Fermer le formulaire" onClick={onClose}><X size={18} /></button></div>
      <div className="form-grid">
        <label>Date<input name="date" type="date" defaultValue={expense?.date ?? today()} /></label>
        <label>Catégorie<select name="category" defaultValue={expense?.category ?? expenseCategories[0]}>{expenseCategories.map((category) => <option key={category}>{category}</option>)}</select></label>
        <label>Montant (GNF)<input name="amount" type="number" min="1" defaultValue={expense?.amount ?? ''} required /></label>
        <label className="expense-description">Description<input name="description" defaultValue={expense?.description ?? ''} /></label>
      </div>
      <button className="primary-button full-button" type="submit"><Save size={17} /> {expense ? 'Enregistrer les modifications' : 'Enregistrer la dépense'}</button>
    </form>
  )
  return modal
    ? createPortal(
      <div className="modal-backdrop"><section className="expense-modal" role="dialog" aria-modal="true" aria-labelledby="expense-modal-title">{form}</section></div>,
      document.body,
    )
    : form
}

function FinanceRow({ label, value, emphasized = false }: { label: string; value: number; emphasized?: boolean }) {
  return <article className={emphasized ? 'finance-row emphasized' : 'finance-row'}><span>{label}</span><strong>{formatGNF(value)}</strong></article>
}

function ClientForm({ client, onSubmit, onClose }: {
  client: Client | null
  onSubmit: (event: React.FormEvent<HTMLFormElement>) => void
  onClose: () => void
}) {
  return (
    <form className="form-card" onSubmit={onSubmit}>
      <div className="form-title"><h2>{client ? 'Modifier le client' : 'Nouveau client'}</h2><button type="button" className="icon-text-button" onClick={onClose}><ArrowLeft size={16} /> Retour</button></div>
      <div className="form-grid">
        <label>Nom du client<input name="name" defaultValue={client?.name ?? ''} required /></label>
        <label>Téléphone<input name="phone" inputMode="tel" defaultValue={client?.phone ?? ''} /></label>
        <label>Quartier<input name="neighborhood" defaultValue={client?.neighborhood ?? ''} /></label>
        <label>Adresse<input name="address" defaultValue={client?.address ?? ''} /></label>
      </div>
      <button className="primary-button full-button" type="submit"><Save size={17} /> {client ? 'Enregistrer les modifications' : 'Ajouter le client'}</button>
    </form>
  )
}

function ClientsPage({ clients, sales, onSave }: {
  clients: Client[]
  sales: Sale[]
  onSave: (event: React.FormEvent<HTMLFormElement>, existing?: Client | null) => Promise<void>
}) {
  const [editing, setEditing] = useState<Client | null>(null)
  const [showForm, setShowForm] = useState(false)
  function submit(event: React.FormEvent<HTMLFormElement>) {
    void onSave(event, editing).then(() => {
      setEditing(null)
      setShowForm(false)
    })
  }
  return (
    <section>
      <div className="section-heading"><div><p className="eyebrow">Répertoire</p><h2>Clients</h2></div><button className="primary-button" onClick={() => { setEditing(null); setShowForm(true) }}><Plus size={17} /> Ajouter</button></div>
      {showForm && <ClientForm key={editing?.id ?? 'new-client'} client={editing} onSubmit={submit} onClose={() => { setEditing(null); setShowForm(false) }} />}
      <div className="list-card">
        {clients.map((client) => {
          const clientSales = sales.filter((sale) => sale.clientId === client.id && sale.status === 'Actif')
          const debt = clientSales.reduce((total, sale) => total + Math.max(0, sale.total - sale.amountPaid), 0)
          return (
            <article className="record" key={client.id}>
              <div className="record-main"><strong>{client.name}</strong><small>{client.phone || 'Sans téléphone'} · {client.neighborhood}</small></div>
              <div className="record-actions"><strong>{formatGNF(debt)}</strong><small>Dette</small><button className="icon-button edit-button" aria-label="Modifier le client" onClick={() => { setEditing(client); setShowForm(true) }}><Pencil size={16} /></button></div>
            </article>
          )
        })}
        {clients.length === 0 && <Empty text="Aucun client enregistré." />}
      </div>
    </section>
  )
}

function DeliveriesPage({ sales, deliveries, editingDelivery, setEditingDelivery, addDelivery, completeDelivery }: {
  sales: Sale[]
  deliveries: Delivery[]
  editingDelivery: Delivery | null
  setEditingDelivery: (delivery: Delivery | null) => void
  addDelivery: (event: React.FormEvent<HTMLFormElement>) => void
  completeDelivery: (delivery: Delivery) => void
}) {
  return (
    <section>
      <div className="section-heading"><div><p className="eyebrow">Courses</p><h2>Livraisons</h2></div></div>
      <form className="form-card" key={editingDelivery?.id ?? 'new-delivery'} onSubmit={addDelivery}>
        <div className="form-title"><h2>{editingDelivery ? 'Modifier la livraison' : 'Nouvelle livraison'}</h2>
          {editingDelivery && <button type="button" className="icon-text-button" onClick={() => setEditingDelivery(null)}><ArrowLeft size={16} /> Retour</button>}
        </div>
        <div className="form-grid">
          <label>Date<input name="date" type="date" defaultValue={editingDelivery?.date ?? today()} /></label>
          <label>Vente liée
            <select name="saleId" required defaultValue={editingDelivery?.saleId ?? ''}>
                    <option value="">Sélectionner</option>
                    {sales.filter((sale) => sale.status === 'Actif' || sale.id === editingDelivery?.saleId).map((sale) => <option value={sale.id} key={sale.id}>{sale.clientName} · {sale.date}</option>)}
            </select>
          </label>
          <label>Lieu<input name="place" required defaultValue={editingDelivery?.place ?? ''} /></label>
          <label>Nb bidons<input name="quantity" type="number" min="1" defaultValue={editingDelivery?.quantity ?? 1} /></label>
          <label>Payé par client (GNF)<input name="charged" type="number" min="0" defaultValue={editingDelivery?.chargedToClient ?? 0} /></label>
          <label>Coût réel (GNF)<input name="cost" type="number" min="0" defaultValue={editingDelivery?.realCost ?? 0} /></label>
          <label>État<select name="status" defaultValue={editingDelivery?.status ?? 'En attente'}><option>En attente</option><option>Terminée</option><option>Annulée</option></select></label>
        </div>
        <button className="primary-button full-button" type="submit"><Save size={17} /> {editingDelivery ? 'Enregistrer les modifications' : 'Enregistrer la livraison'}</button>
      </form>
      <div className="list-card">
        {deliveries.map((delivery) => (
          <article className="record" key={delivery.id}>
            <div className="record-main"><strong>{delivery.clientName}</strong><small>{delivery.date} · {delivery.place} · {delivery.status}</small></div>
            <div className="record-actions">
              <strong>{formatGNF(delivery.chargedToClient - delivery.realCost)}</strong>
              <button className="icon-button edit-button" aria-label="Modifier la livraison" onClick={() => setEditingDelivery(delivery)}><Pencil size={16} /></button>
              {delivery.status === 'En attente' && <button className="text-button icon-text-button" onClick={() => completeDelivery(delivery)}><CheckCircle2 size={16} /> Terminer</button>}
            </div>
          </article>
        ))}
        {deliveries.length === 0 && <Empty text="Aucune livraison." />}
      </div>
    </section>
  )
}

function ExpenseList({ expenses, addExpense, editingExpense, onEdit }: {
  expenses: Expense[]
  addExpense: (event: React.FormEvent<HTMLFormElement>) => void
  editingExpense: Expense | null
  onEdit: (expense: Expense | null) => void
}) {
  const [showForm, setShowForm] = useState(false)
  return (
    <section>
      <div className="section-heading"><h2>Dépenses</h2><button className="primary-button" onClick={() => { onEdit(null); setShowForm(true) }}><Plus size={17} /> Ajouter</button></div>
      {showForm && (
        <ExpenseForm key={editingExpense?.id ?? 'new-menu-expense'} expense={editingExpense} onSubmit={(event) => { addExpense(event); setShowForm(false) }} onClose={() => { setShowForm(false); onEdit(null) }} />
      )}
      <div className="list-card">
        {expenses.map((expense) => (
          <article className="record" key={expense.id}>
            <div className="record-main"><strong>{expense.category}</strong><small>{expense.date} · {expense.description}</small></div>
            <div className="inline-actions"><strong>{formatGNF(expense.amount)}</strong><button className="icon-button edit-button" aria-label="Modifier la dépense" onClick={() => { onEdit(expense); setShowForm(true) }}><Pencil size={16} /></button></div>
          </article>
        ))}
        {expenses.length === 0 && <Empty text="Aucune dépense." />}
      </div>
    </section>
  )
}

function SettingsPage({ settings, onSubmit }: { settings: Settings; onSubmit: (event: React.FormEvent<HTMLFormElement>) => void }) {
  return (
    <form className="form-card" onSubmit={onSubmit}>
      <div className="form-title"><h2>Paramètres commerciaux</h2></div>
      <div className="form-grid">
        <label>Nom de l’entreprise<input name="companyName" defaultValue={settings.companyName} /></label>
        <label>Téléphone<input name="phone" defaultValue={settings.phone} /></label>
        <label>Prix d’achat / bidon (GNF)<input name="purchasePrice" type="number" min="0" defaultValue={settings.purchasePrice} /></label>
        <label>Prix de vente / bidon (GNF)<input name="salePrice" type="number" min="0" defaultValue={settings.salePrice} /></label>
        <label>Livraison Zone 1 (GNF)<input name="zone1" type="number" min="0" defaultValue={settings.zone1} /></label>
        <label>Livraison Zone 2 (GNF)<input name="zone2" type="number" min="0" defaultValue={settings.zone2} /></label>
        <label>Livraison Zone 3 (GNF)<input name="zone3" type="number" min="0" defaultValue={settings.zone3} /></label>
        <label>Seuil stock faible<input name="lowStockThreshold" type="number" min="0" defaultValue={settings.lowStockThreshold} /></label>
      </div>
      <button className="primary-button full-button" type="submit">Enregistrer les paramètres</button>
    </form>
  )
}

function BackupPage({ exportBackup, restoreBackup, importExcel }: {
  exportBackup: () => void
  restoreBackup: (file: File) => void
  importExcel: (file: File) => void
}) {
  const restoreInput = useRef<HTMLInputElement>(null)
  const importInput = useRef<HTMLInputElement>(null)
  return (
    <section>
      <div className="section-heading"><div><p className="eyebrow">Données locales</p><h2>Sauvegarde et import</h2></div></div>
      <div className="backup-grid">
        <button onClick={exportBackup}><Download size={24} /><strong>Exporter la sauvegarde</strong><small>Toutes les données + intégrité</small></button>
        <button onClick={() => restoreInput.current?.click()}><RotateCcw size={24} /><strong>Restaurer</strong><small>Depuis un fichier JSON</small></button>
        <input ref={restoreInput} className="hidden" type="file" accept=".json,application/json" onChange={(event) => event.target.files?.[0] && restoreBackup(event.target.files[0])} />
        <button onClick={() => importInput.current?.click()}><Upload size={24} /><strong>Importer Excel</strong><small>VENTES, STOCK, DÉPENSES</small></button>
        <input ref={importInput} className="hidden" type="file" accept=".xlsx,.xls" onChange={(event) => event.target.files?.[0] && importExcel(event.target.files[0])} />
      </div>
      <div className="offline-note"><WifiOff size={20} /><p>Vos données restent sur cet appareil. Faites une sauvegarde régulière avant de changer de téléphone.</p></div>
    </section>
  )
}

function Empty({ text }: { text: string }) {
  return <div className="empty">{text}</div>
}

export default App
