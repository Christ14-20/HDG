export type Zone = 'Retrait dépôt' | 'Zone 1' | 'Zone 2' | 'Zone 3'
export type PaymentStatus = 'Oui' | 'Partiel' | 'Non'
export type DeliveryStatus = 'En attente' | 'Terminée' | 'Annulée'
export type ExpenseCategory =
  | 'Achat huile'
  | 'Transport approvisionnement'
  | 'Bidon vide'
  | 'Stockage'
  | 'Livraison clients'
  | 'Manutention'
  | 'Communication'
  | 'Divers'

export interface Settings {
  id: 'settings'
  purchasePrice: number
  salePrice: number
  zone1: number
  zone2: number
  zone3: number
  lowStockThreshold: number
  companyName: string
  phone: string
}

export interface Client {
  id: string
  name: string
  phone: string
  neighborhood: string
  address: string
  createdAt: string
  updatedAt: string
}

export interface Sale {
  id: string
  date: string
  clientId: string
  clientName: string
  neighborhood: string
  zone: Zone
  quantity: number
  unitPrice: number
  shippingCharged: number
  total: number
  paymentStatus: PaymentStatus
  amountPaid: number
  note: string
  status: 'Actif' | 'Annulé'
  createdAt: string
  updatedAt: string
}

export interface Delivery {
  id: string
  date: string
  saleId: string
  clientName: string
  zone: Exclude<Zone, 'Retrait dépôt'>
  quantity: number
  place: string
  chargedToClient: number
  realCost: number
  status: DeliveryStatus
  createdAt: string
  updatedAt: string
}

export interface StockMovement {
  id: string
  date: string
  type: 'Entrée' | 'Sortie'
  quantity: number
  observation: string
  referenceType?: 'VENTE' | 'AJUSTEMENT' | 'ENTREE'
  referenceId?: string
  createdAt: string
}

export interface Expense {
  id: string
  date: string
  category: ExpenseCategory
  description: string
  amount: number
  receiptName?: string
  createdAt: string
  updatedAt: string
}

export interface AuditEntry {
  id: string
  date: string
  action: string
  entityType: string
  entityId: string
  details: string
}
