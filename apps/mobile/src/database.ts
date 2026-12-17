import * as SQLite from 'expo-sqlite';
import type {
  Client, Delivery, Expense, Sale, Settings, StockMovement,
} from './types';
import { stockBalance } from './calculations';

let databasePromise: Promise<SQLite.SQLiteDatabase> | null = null;
const today = () => new Date().toISOString().slice(0, 10);
const now = () => new Date().toISOString();
export const uid = () => `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;

export async function getDatabase() {
  if (!databasePromise) {
    databasePromise = openDatabase();
  }
  return databasePromise;
}

async function openDatabase() {
  const db = await SQLite.openDatabaseAsync('huile_rouge_manager.db');
  await db.execAsync(`
    PRAGMA journal_mode = WAL;
    PRAGMA foreign_keys = ON;
    CREATE TABLE IF NOT EXISTS app_migrations (
      version INTEGER PRIMARY KEY,
      applied_at TEXT NOT NULL
    );
  `);
  await migrate(db);
  await seedSettings(db);
  return db;
}

async function migrate(db: SQLite.SQLiteDatabase) {
  const result = await db.getFirstAsync<{ version: number }>(
    'SELECT MAX(version) AS version FROM app_migrations',
  );
  if ((result?.version ?? 0) >= 1) return;

  await db.withTransactionAsync(async () => {
    await db.execAsync(`
      CREATE TABLE IF NOT EXISTS settings (
        id TEXT PRIMARY KEY,
        purchase_price INTEGER NOT NULL,
        sale_price INTEGER NOT NULL,
        zone1 INTEGER NOT NULL,
        zone2 INTEGER NOT NULL,
        zone3 INTEGER NOT NULL,
        low_stock_threshold INTEGER NOT NULL,
        company_name TEXT NOT NULL,
        phone TEXT NOT NULL
      );
      CREATE TABLE IF NOT EXISTS clients (
        id TEXT PRIMARY KEY,
        name TEXT NOT NULL,
        phone TEXT NOT NULL,
        neighborhood TEXT NOT NULL,
        address TEXT NOT NULL,
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL
      );
      CREATE TABLE IF NOT EXISTS sales (
        id TEXT PRIMARY KEY,
        date TEXT NOT NULL,
        client_id TEXT NOT NULL,
        client_name TEXT NOT NULL,
        neighborhood TEXT NOT NULL,
        zone TEXT NOT NULL,
        quantity INTEGER NOT NULL,
        unit_price INTEGER NOT NULL,
        shipping_charged INTEGER NOT NULL,
        total INTEGER NOT NULL,
        payment_status TEXT NOT NULL,
        amount_paid INTEGER NOT NULL,
        note TEXT NOT NULL,
        status TEXT NOT NULL,
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL,
        FOREIGN KEY(client_id) REFERENCES clients(id)
      );
      CREATE TABLE IF NOT EXISTS stock_movements (
        id TEXT PRIMARY KEY,
        date TEXT NOT NULL,
        type TEXT NOT NULL,
        quantity INTEGER NOT NULL,
        observation TEXT NOT NULL,
        reference_type TEXT,
        reference_id TEXT,
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL
      );
      CREATE TABLE IF NOT EXISTS deliveries (
        id TEXT PRIMARY KEY,
        date TEXT NOT NULL,
        sale_id TEXT NOT NULL,
        client_name TEXT NOT NULL,
        place TEXT NOT NULL,
        zone TEXT NOT NULL,
        quantity INTEGER NOT NULL,
        charged_to_client INTEGER NOT NULL,
        real_cost INTEGER NOT NULL,
        status TEXT NOT NULL,
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL,
        FOREIGN KEY(sale_id) REFERENCES sales(id)
      );
      CREATE TABLE IF NOT EXISTS expenses (
        id TEXT PRIMARY KEY,
        date TEXT NOT NULL,
        category TEXT NOT NULL,
        description TEXT NOT NULL,
        amount INTEGER NOT NULL,
        receipt_uri TEXT,
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL
      );
      CREATE TABLE IF NOT EXISTS audit (
        id TEXT PRIMARY KEY,
        date TEXT NOT NULL,
        action TEXT NOT NULL,
        entity_type TEXT NOT NULL,
        entity_id TEXT NOT NULL,
        details TEXT NOT NULL
      );
      CREATE INDEX IF NOT EXISTS idx_sales_date ON sales(date);
      CREATE INDEX IF NOT EXISTS idx_sales_client ON sales(client_id);
      CREATE INDEX IF NOT EXISTS idx_stock_date ON stock_movements(date);
      CREATE INDEX IF NOT EXISTS idx_expenses_date ON expenses(date);
      CREATE INDEX IF NOT EXISTS idx_deliveries_status ON deliveries(status);
      INSERT OR IGNORE INTO app_migrations(version, applied_at) VALUES (1, '${now()}');
    `);
  });
}

async function seedSettings(db: SQLite.SQLiteDatabase) {
  await db.runAsync(`
    INSERT OR IGNORE INTO settings (
      id, purchase_price, sale_price, zone1, zone2, zone3,
      low_stock_threshold, company_name, phone
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
  `, 'settings', 180000, 300000, 25000, 50000, 75000, 10, 'Huile Rouge Manager', '');
}

export async function getSettings(): Promise<Settings> {
  const db = await getDatabase();
  const row = await db.getFirstAsync<{
    id: 'settings'; purchase_price: number; sale_price: number; zone1: number;
    zone2: number; zone3: number; low_stock_threshold: number; company_name: string; phone: string;
  }>('SELECT * FROM settings WHERE id = ?', 'settings');
  if (!row) {
    await seedSettings(db);
    return getSettings();
  }
  return {
    id: 'settings',
    purchasePrice: row.purchase_price,
    salePrice: row.sale_price,
    zone1: row.zone1,
    zone2: row.zone2,
    zone3: row.zone3,
    lowStockThreshold: row.low_stock_threshold,
    companyName: row.company_name,
    phone: row.phone,
  };
}

export async function saveSettings(settings: Settings): Promise<void> {
  const db = await getDatabase();
  await db.runAsync(`
    UPDATE settings SET purchase_price=?, sale_price=?, zone1=?, zone2=?, zone3=?,
      low_stock_threshold=?, company_name=?, phone=? WHERE id='settings'
  `, settings.purchasePrice, settings.salePrice, settings.zone1, settings.zone2,
  settings.zone3, settings.lowStockThreshold, settings.companyName, settings.phone);
  await audit('Modification', 'PARAMETRES', 'settings', 'Paramètres commerciaux modifiés');
}

export async function getClients(): Promise<Client[]> {
  const db = await getDatabase();
  const rows = await db.getAllAsync<{
    id: string; name: string; phone: string; neighborhood: string; address: string;
    created_at: string; updated_at: string;
  }>('SELECT * FROM clients ORDER BY name ASC');
  return rows.map((row) => ({
    id: row.id, name: row.name, phone: row.phone, neighborhood: row.neighborhood,
    address: row.address, createdAt: row.created_at, updatedAt: row.updated_at,
  }));
}

export async function saveClient(input: Omit<Client, 'createdAt' | 'updatedAt'> & Partial<Pick<Client, 'createdAt' | 'updatedAt'>>): Promise<Client> {
  const db = await getDatabase();
  const createdAt = input.createdAt ?? now();
  const updatedAt = now();
  await db.runAsync(`
    INSERT INTO clients(id,name,phone,neighborhood,address,created_at,updated_at)
    VALUES(?,?,?,?,?,?,?)
    ON CONFLICT(id) DO UPDATE SET name=excluded.name, phone=excluded.phone,
      neighborhood=excluded.neighborhood, address=excluded.address, updated_at=excluded.updated_at
  `, input.id, input.name, input.phone, input.neighborhood, input.address, createdAt, updatedAt);
  await audit(input.createdAt ? 'Modification' : 'Création', 'CLIENT', input.id, `Fiche client ${input.name}`);
  return { ...input, createdAt, updatedAt };
}

export async function getSales(): Promise<Sale[]> {
  const db = await getDatabase();
  const rows = await db.getAllAsync<{
    id: string; date: string; client_id: string; client_name: string; neighborhood: string;
    zone: Sale['zone']; quantity: number; unit_price: number; shipping_charged: number;
    total: number; payment_status: Sale['paymentStatus']; amount_paid: number; note: string;
    status: Sale['status']; created_at: string; updated_at: string;
  }>('SELECT * FROM sales ORDER BY date DESC, created_at DESC');
  return rows.map((row) => ({
    id: row.id, date: row.date, clientId: row.client_id, clientName: row.client_name,
    neighborhood: row.neighborhood, zone: row.zone, quantity: row.quantity,
    unitPrice: row.unit_price, shippingCharged: row.shipping_charged, total: row.total,
    paymentStatus: row.payment_status, amountPaid: row.amount_paid, note: row.note,
    status: row.status, createdAt: row.created_at, updatedAt: row.updated_at,
  }));
}

export async function getStockMovements(): Promise<StockMovement[]> {
  const db = await getDatabase();
  const rows = await db.getAllAsync<{
    id: string; date: string; type: StockMovement['type']; quantity: number;
    observation: string; reference_type: StockMovement['referenceType']; reference_id: string | null;
    created_at: string; updated_at: string;
  }>('SELECT * FROM stock_movements ORDER BY date DESC, created_at DESC');
  return rows.map((row) => ({
    id: row.id, date: row.date, type: row.type, quantity: row.quantity,
    observation: row.observation, referenceType: row.reference_type, referenceId: row.reference_id,
    createdAt: row.created_at, updatedAt: row.updated_at,
  }));
}

export async function getExpenses(): Promise<Expense[]> {
  const db = await getDatabase();
  const rows = await db.getAllAsync<{
    id: string; date: string; category: Expense['category']; description: string; amount: number;
    receipt_uri: string | null; created_at: string; updated_at: string;
  }>('SELECT * FROM expenses ORDER BY date DESC, created_at DESC');
  return rows.map((row) => ({
    id: row.id, date: row.date, category: row.category, description: row.description,
    amount: row.amount, receiptUri: row.receipt_uri, createdAt: row.created_at, updatedAt: row.updated_at,
  }));
}

export async function getDeliveries(): Promise<Delivery[]> {
  const db = await getDatabase();
  const rows = await db.getAllAsync<{
    id: string; date: string; sale_id: string; client_name: string; place: string;
    zone: Delivery['zone']; quantity: number; charged_to_client: number; real_cost: number;
    status: Delivery['status']; created_at: string; updated_at: string;
  }>('SELECT * FROM deliveries ORDER BY date DESC, created_at DESC');
  return rows.map((row) => ({
    id: row.id, date: row.date, saleId: row.sale_id, clientName: row.client_name,
    place: row.place, zone: row.zone, quantity: row.quantity,
    chargedToClient: row.charged_to_client, realCost: row.real_cost, status: row.status,
    createdAt: row.created_at, updatedAt: row.updated_at,
  }));
}

export async function createSale(input: {
  date: string; clientId: string; clientName: string; neighborhood: string; zone: Sale['zone'];
  quantity: number; unitPrice: number; shippingCharged: number; paymentStatus: Sale['paymentStatus'];
  amountPaid: number; note: string;
}) {
  const db = await getDatabase();
  const movements = await getStockMovements();
  const available = stockBalance(movements);
  if (input.quantity > available) throw new Error('Stock insuffisant pour cette vente.');

  const total = input.quantity * input.unitPrice + input.shippingCharged;
  const amountPaid = input.paymentStatus === 'Oui'
    ? total
    : input.paymentStatus === 'Non'
      ? 0
      : Math.max(0, Math.min(input.amountPaid, total));
  const saleId = uid();
  await db.withTransactionAsync(async () => {
    await db.runAsync(`
      INSERT INTO sales(id,date,client_id,client_name,neighborhood,zone,quantity,unit_price,
        shipping_charged,total,payment_status,amount_paid,note,status,created_at,updated_at)
      VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)
    `, saleId, input.date, input.clientId, input.clientName, input.neighborhood,
    input.zone, input.quantity, input.unitPrice, input.shippingCharged, total,
    input.paymentStatus, amountPaid, input.note, 'Actif', now(), now());
    await db.runAsync(`
      INSERT INTO stock_movements(id,date,type,quantity,observation,reference_type,reference_id,created_at,updated_at)
      VALUES(?,?,?,?,?,?,?,?,?)
    `, uid(), input.date, 'Sortie', input.quantity, `Vente ${input.clientName}`,
    'VENTE', saleId, now(), now());
  });
  await audit('Création', 'VENTE', saleId, `${input.quantity} bidon(s) pour ${input.clientName}, total ${total}`);
  return saleId;
}

export async function cancelSale(sale: Sale): Promise<void> {
  const db = await getDatabase();
  await db.withTransactionAsync(async () => {
    await db.runAsync("UPDATE sales SET status='Annulé', updated_at=? WHERE id=?", now(), sale.id);
    await db.runAsync(`
      INSERT INTO stock_movements(id,date,type,quantity,observation,reference_type,reference_id,created_at,updated_at)
      VALUES(?,?,?,?,?,?,?,?,?)
    `, uid(), today(), 'Entrée', sale.quantity, `Annulation vente ${sale.clientName}`,
    'VENTE', sale.id, now(), now());
  });
  await audit('Annulation', 'VENTE', sale.id, `Vente annulée, ${sale.quantity} bidon(s) remis en stock`);
}

export async function collectSale(sale: Sale): Promise<void> {
  const db = await getDatabase();
  await db.runAsync(
    "UPDATE sales SET amount_paid=?, payment_status='Oui', updated_at=? WHERE id=?",
    sale.total, now(), sale.id,
  );
  await audit('Encaissement', 'VENTE', sale.id, `Solde encaissé : ${sale.total - sale.amountPaid}`);
}

export async function createStockMovement(input: {
  date: string; type: 'Entrée' | 'Sortie'; quantity: number; observation: string;
}) {
  const db = await getDatabase();
  const movements = await getStockMovements();
  const current = stockBalance(movements);
  const resulting = input.type === 'Entrée' ? current + input.quantity : current - input.quantity;
  if (resulting < 0) throw new Error('Ce mouvement rendrait le stock négatif.');
  const id = uid();
  await db.withTransactionAsync(async () => {
    await db.runAsync(`
      INSERT INTO stock_movements(id,date,type,quantity,observation,reference_type,reference_id,created_at,updated_at)
      VALUES(?,?,?,?,?,?,?,?,?)
    `, id, input.date, input.type, input.quantity, input.observation,
    input.type === 'Entrée' ? 'ENTREE' : 'AJUSTEMENT', null, now(), now());
  });
  await audit('Mouvement stock', 'STOCK', id, `${input.type} de ${input.quantity} bidon(s)`);
  return id;
}

export async function saveExpense(input: {
  id?: string; date: string; category: Expense['category']; description: string; amount: number;
}) {
  const db = await getDatabase();
  const id = input.id ?? uid();
  await db.runAsync(`
    INSERT INTO expenses(id,date,category,description,amount,receipt_uri,created_at,updated_at)
    VALUES(?,?,?,?,?,?,?,?)
    ON CONFLICT(id) DO UPDATE SET date=excluded.date, category=excluded.category,
      description=excluded.description, amount=excluded.amount, updated_at=excluded.updated_at
  `, id, input.date, input.category, input.description, input.amount, null, now(), now());
  await audit(input.id ? 'Modification' : 'Création', 'DEPENSE', id, `${input.amount} GNF`);
  return id;
}

export async function saveDelivery(input: {
  id?: string; date: string; saleId: string; clientName: string; place: string;
  zone: Delivery['zone']; quantity: number; chargedToClient: number; realCost: number;
  status: Delivery['status'];
}) {
  const db = await getDatabase();
  const id = input.id ?? uid();
  await db.runAsync(`
    INSERT INTO deliveries(id,date,sale_id,client_name,place,zone,quantity,charged_to_client,real_cost,status,created_at,updated_at)
    VALUES(?,?,?,?,?,?,?,?,?,?,?,?)
    ON CONFLICT(id) DO UPDATE SET date=excluded.date, place=excluded.place, zone=excluded.zone,
      quantity=excluded.quantity, charged_to_client=excluded.charged_to_client,
      real_cost=excluded.real_cost, status=excluded.status, updated_at=excluded.updated_at
  `, id, input.date, input.saleId, input.clientName, input.place, input.zone,
  input.quantity, input.chargedToClient, input.realCost, input.status, now(), now());
  await audit(input.id ? 'Modification' : 'Création', 'LIVRAISON', id, `Livraison liée à la vente ${input.saleId}`);
  return id;
}

export async function completeDelivery(delivery: Delivery): Promise<void> {
  const db = await getDatabase();
  await db.runAsync("UPDATE deliveries SET status='Livrée', updated_at=? WHERE id=?", now(), delivery.id);
  await audit('Modification', 'LIVRAISON', delivery.id, 'Livraison marquée livrée');
}

export async function audit(action: string, entityType: string, entityId: string, details: string) {
  const db = await getDatabase();
  await db.runAsync(
    'INSERT INTO audit(id,date,action,entity_type,entity_id,details) VALUES(?,?,?,?,?,?)',
    uid(), now(), action, entityType, entityId, details,
  );
}

export async function stockBalanceFromDatabase(): Promise<number> {
  return stockBalance(await getStockMovements());
}

export async function exportBackupData() {
  const db = await getDatabase();
  return {
    app: 'Huile Rouge Manager',
    version: 1,
    exportedAt: now(),
    settings: await db.getAllAsync('SELECT * FROM settings'),
    clients: await db.getAllAsync('SELECT * FROM clients'),
    sales: await db.getAllAsync('SELECT * FROM sales'),
    stockMovements: await db.getAllAsync('SELECT * FROM stock_movements'),
    deliveries: await db.getAllAsync('SELECT * FROM deliveries'),
    expenses: await db.getAllAsync('SELECT * FROM expenses'),
    audit: await db.getAllAsync('SELECT * FROM audit'),
  };
}

export async function restoreBackupData(backup: unknown): Promise<void> {
  if (!backup || typeof backup !== 'object') throw new Error('Format de sauvegarde invalide.');
  const value = backup as {
    app?: string;
    version?: number;
    settings?: Array<Record<string, unknown>>;
    clients?: Array<Record<string, unknown>>;
    sales?: Array<Record<string, unknown>>;
    stockMovements?: Array<Record<string, unknown>>;
    deliveries?: Array<Record<string, unknown>>;
    expenses?: Array<Record<string, unknown>>;
    audit?: Array<Record<string, unknown>>;
  };
  if (value.app !== 'Huile Rouge Manager' || value.version !== 1) {
    throw new Error('Cette sauvegarde n’appartient pas à Huile Rouge Manager.');
  }

  const db = await getDatabase();
  await db.withTransactionAsync(async () => {
    await db.execAsync(`
      DELETE FROM audit;
      DELETE FROM deliveries;
      DELETE FROM stock_movements;
      DELETE FROM sales;
      DELETE FROM expenses;
      DELETE FROM clients;
      DELETE FROM settings;
    `);

    for (const row of value.settings ?? []) {
      await db.runAsync(`
        INSERT OR REPLACE INTO settings(id,purchase_price,sale_price,zone1,zone2,zone3,low_stock_threshold,company_name,phone)
        VALUES(?,?,?,?,?,?,?,?,?)
      `, String(row.id), Number(row.purchase_price), Number(row.sale_price), Number(row.zone1),
      Number(row.zone2), Number(row.zone3), Number(row.low_stock_threshold),
      String(row.company_name), String(row.phone));
    }
    for (const row of value.clients ?? []) {
      await db.runAsync(`
        INSERT OR REPLACE INTO clients(id,name,phone,neighborhood,address,created_at,updated_at)
        VALUES(?,?,?,?,?,?,?)
      `, String(row.id), String(row.name), String(row.phone), String(row.neighborhood),
      String(row.address), String(row.created_at), String(row.updated_at));
    }
    for (const row of value.sales ?? []) {
      await db.runAsync(`
        INSERT OR REPLACE INTO sales(id,date,client_id,client_name,neighborhood,zone,quantity,unit_price,shipping_charged,total,payment_status,amount_paid,note,status,created_at,updated_at)
        VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)
      `, String(row.id), String(row.date), String(row.client_id), String(row.client_name),
      String(row.neighborhood), String(row.zone), Number(row.quantity), Number(row.unit_price),
      Number(row.shipping_charged), Number(row.total), String(row.payment_status),
      Number(row.amount_paid), String(row.note), String(row.status),
      String(row.created_at), String(row.updated_at));
    }
    for (const row of value.stockMovements ?? []) {
      await db.runAsync(`
        INSERT OR REPLACE INTO stock_movements(id,date,type,quantity,observation,reference_type,reference_id,created_at,updated_at)
        VALUES(?,?,?,?,?,?,?,?,?)
      `, String(row.id), String(row.date), String(row.type), Number(row.quantity),
      String(row.observation), row.reference_type ? String(row.reference_type) : null,
      row.reference_id ? String(row.reference_id) : null, String(row.created_at), String(row.updated_at));
    }
    for (const row of value.deliveries ?? []) {
      await db.runAsync(`
        INSERT OR REPLACE INTO deliveries(id,date,sale_id,client_name,place,zone,quantity,charged_to_client,real_cost,status,created_at,updated_at)
        VALUES(?,?,?,?,?,?,?,?,?,?,?,?)
      `, String(row.id), String(row.date), String(row.sale_id), String(row.client_name),
      String(row.place), String(row.zone), Number(row.quantity), Number(row.charged_to_client),
      Number(row.real_cost), String(row.status), String(row.created_at), String(row.updated_at));
    }
    for (const row of value.expenses ?? []) {
      await db.runAsync(`
        INSERT OR REPLACE INTO expenses(id,date,category,description,amount,receipt_uri,created_at,updated_at)
        VALUES(?,?,?,?,?,?,?,?)
      `, String(row.id), String(row.date), String(row.category), String(row.description),
      Number(row.amount), row.receipt_uri ? String(row.receipt_uri) : null,
      String(row.created_at), String(row.updated_at));
    }
  });
  await seedSettings(db);
  await audit('Restauration', 'SAUVEGARDE', 'backup', 'Sauvegarde restaurée');
}

