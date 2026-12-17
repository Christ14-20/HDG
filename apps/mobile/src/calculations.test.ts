import { describe, expect, it } from 'vitest';
import { calculateFinancialSummary, shippingForZone, stockBalance } from './calculations';
import type { Expense, Sale, Settings, StockMovement } from './types';

const settings: Settings = {
  id: 'settings',
  purchasePrice: 180000,
  salePrice: 300000,
  zone1: 25000,
  zone2: 50000,
  zone3: 75000,
  lowStockThreshold: 10,
  companyName: 'Test',
  phone: '',
};

describe('calculs natifs', () => {
  it('reprend les tarifs du classeur', () => {
    expect(shippingForZone('Retrait dépôt', settings)).toBe(0);
    expect(shippingForZone('Zone 1', settings)).toBe(25000);
    expect(shippingForZone('Zone 2', settings)).toBe(50000);
    expect(shippingForZone('Zone 3', settings)).toBe(75000);
  });

  it('calcule le solde du stock', () => {
    const movements: StockMovement[] = [
      { id: '1', date: '2026-12-16', type: 'Entrée', quantity: 20, observation: '', referenceType: 'ENTREE', referenceId: null, createdAt: '', updatedAt: '' },
      { id: '2', date: '2026-12-16', type: 'Sortie', quantity: 7, observation: '', referenceType: 'VENTE', referenceId: 'sale', createdAt: '', updatedAt: '' },
    ];
    expect(stockBalance(movements)).toBe(13);
  });

  it('sépare ventes, encaissements, créances, marge et bénéfice', () => {
    const sale: Sale = {
      id: 'sale', date: '2026-12-16', clientId: 'client', clientName: 'Client',
      neighborhood: '', zone: 'Zone 1', quantity: 2, unitPrice: 300000,
      shippingCharged: 25000, total: 625000, paymentStatus: 'Partiel',
      amountPaid: 400000, note: '', status: 'Actif', createdAt: '', updatedAt: '',
    };
    const expenses: Expense[] = [{
      id: 'expense', date: '2026-12-16', category: 'Livraison', description: '',
      amount: 15000, receiptUri: null, createdAt: '', updatedAt: '',
    }];
    const summary = calculateFinancialSummary([sale], [], expenses, settings);
    expect(summary.revenue).toBe(625000);
    expect(summary.collected).toBe(400000);
    expect(summary.receivables).toBe(225000);
    expect(summary.costOfGoodsSold).toBe(360000);
    expect(summary.grossProfit).toBe(240000);
    expect(summary.netProfit).toBe(225000);
  });

  it('n’autorise pas une créance négative', () => {
    const sale: Sale = {
      id: 'sale', date: '2026-12-16', clientId: 'client', clientName: 'Client',
      neighborhood: '', zone: 'Retrait dépôt', quantity: 1, unitPrice: 300000,
      shippingCharged: 0, total: 300000, paymentStatus: 'Oui',
      amountPaid: 350000, note: '', status: 'Actif', createdAt: '', updatedAt: '',
    };
    expect(calculateFinancialSummary([sale], [], [], settings).receivables).toBe(0);
  });
});
