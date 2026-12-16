import { describe, expect, it } from 'vitest'
import {
  calculateFinancialSummary,
  shippingForZone,
  stockBalance,
  unpaidSalesAmount,
} from './calculations'
import type { Delivery, Expense, Sale, Settings, StockMovement } from './types'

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
}

describe('calculs commerciaux', () => {
  it('reprend les tarifs du classeur par zone', () => {
    expect(shippingForZone('Retrait dépôt', settings)).toBe(0)
    expect(shippingForZone('Zone 1', settings)).toBe(25000)
    expect(shippingForZone('Zone 2', settings)).toBe(50000)
    expect(shippingForZone('Zone 3', settings)).toBe(75000)
  })

  it('calcule le solde de stock avec les entrées et sorties', () => {
    const movements: StockMovement[] = [
      { id: '1', date: '2026-01-01', type: 'Entrée', quantity: 20, observation: '', createdAt: '' },
      { id: '2', date: '2026-01-02', type: 'Sortie', quantity: 7, observation: '', createdAt: '' },
    ]
    expect(stockBalance(movements)).toBe(13)
  })

  it('calcule correctement une vente partiellement payée', () => {
    const sales: Sale[] = [{
      id: '1', date: '2026-01-01', clientId: 'c1', clientName: 'Client',
      neighborhood: '', zone: 'Zone 1', quantity: 2, unitPrice: 300000,
      shippingCharged: 25000, total: 625000, paymentStatus: 'Partiel',
      amountPaid: 400000, note: '', status: 'Actif', createdAt: '', updatedAt: '',
    }]
    expect(unpaidSalesAmount(sales)).toBe(225000)
  })

  it('sépare chiffre d’affaires, créances et bénéfice net', () => {
    const sales: Sale[] = [{
      id: '1', date: '2026-01-01', clientId: 'c1', clientName: 'Client',
      neighborhood: '', zone: 'Zone 1', quantity: 2, unitPrice: 300000,
      shippingCharged: 25000, total: 625000, paymentStatus: 'Partiel',
      amountPaid: 400000, note: '', status: 'Actif', createdAt: '', updatedAt: '',
    }]
    const movements: StockMovement[] = []
    const expenses: Expense[] = [
      { id: 'e1', date: '2026-01-01', category: 'Livraison clients', description: '', amount: 15000, createdAt: '', updatedAt: '' },
    ]
    const deliveries: Delivery[] = []
    const summary = calculateFinancialSummary(sales, movements, expenses, deliveries, settings)
    expect(summary.revenue).toBe(625000)
    expect(summary.collected).toBe(400000)
    expect(summary.receivables).toBe(225000)
    expect(summary.costOfGoodsSold).toBe(360000)
    expect(summary.grossProfit).toBe(240000)
    expect(summary.netProfit).toBe(225000)
  })

  it('utilise le prix réel de chaque vente lorsque son prix a été modifié', () => {
    const sale: Sale = {
      id: 'discounted', date: '2026-01-01', clientId: 'c1', clientName: 'Client',
      neighborhood: '', zone: 'Retrait dépôt', quantity: 1, unitPrice: 280000,
      shippingCharged: 0, total: 280000, paymentStatus: 'Oui',
      amountPaid: 280000, note: '', status: 'Actif', createdAt: '', updatedAt: '',
    }
    const summary = calculateFinancialSummary([sale], [], [], [], settings)
    expect(summary.grossProfit).toBe(100000)
  })
})
