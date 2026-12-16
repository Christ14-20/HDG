import Dexie, { type EntityTable } from 'dexie'
import type {
  AuditEntry,
  Client,
  Delivery,
  Expense,
  Sale,
  Settings,
  StockMovement,
} from './types'

const db = new Dexie('HuileRougeManagerDB') as Dexie & {
  settings: EntityTable<Settings, 'id'>
  clients: EntityTable<Client, 'id'>
  sales: EntityTable<Sale, 'id'>
  deliveries: EntityTable<Delivery, 'id'>
  stockMovements: EntityTable<StockMovement, 'id'>
  expenses: EntityTable<Expense, 'id'>
  audit: EntityTable<AuditEntry, 'id'>
}

db.version(1).stores({
  settings: 'id',
  clients: 'id, name, phone, neighborhood, createdAt',
  sales: 'id, date, clientId, zone, paymentStatus, status, createdAt',
  deliveries: 'id, date, saleId, zone, status, createdAt',
  stockMovements: 'id, date, type, referenceType, referenceId, createdAt',
  expenses: 'id, date, category, createdAt',
  audit: 'id, date, entityType, entityId, action',
})

export default db
