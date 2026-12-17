import type { Expense, Sale, Settings, StockMovement, Zone } from './types';

export const sum = (values: number[]) => values.reduce((total, value) => total + value, 0);

export const formatGNF = (amount: number) =>
  `${new Intl.NumberFormat('fr-FR', { maximumFractionDigits: 0 }).format(Math.round(amount))} GNF`;

export function shippingForZone(zone: Zone, settings: Settings): number {
  if (zone === 'Zone 1') return settings.zone1;
  if (zone === 'Zone 2') return settings.zone2;
  if (zone === 'Zone 3') return settings.zone3;
  return 0;
}

export function stockBalance(movements: StockMovement[]): number {
  return sum(movements.map((movement) =>
    movement.type === 'Entrée' ? movement.quantity : -movement.quantity,
  ));
}

export interface FinancialSummary {
  revenue: number;
  collected: number;
  receivables: number;
  costOfGoodsSold: number;
  expenses: number;
  grossProfit: number;
  netProfit: number;
  soldQuantity: number;
  stock: number;
}

export function calculateFinancialSummary(
  sales: Sale[],
  movements: StockMovement[],
  expenses: Expense[],
  settings: Settings,
): FinancialSummary {
  const activeSales = sales.filter((sale) => sale.status === 'Actif');
  const revenue = sum(activeSales.map((sale) => sale.total));
  const collected = sum(activeSales.map((sale) => sale.amountPaid));
  const soldQuantity = sum(activeSales.map((sale) => sale.quantity));
  const allExpenses = sum(expenses.map((expense) => expense.amount));
  const grossProfit = sum(activeSales.map((sale) =>
    sale.quantity * (sale.unitPrice - settings.purchasePrice),
  ));

  return {
    revenue,
    collected,
    receivables: Math.max(0, revenue - collected),
    costOfGoodsSold: soldQuantity * settings.purchasePrice,
    expenses: allExpenses,
    grossProfit,
    netProfit: grossProfit - allExpenses,
    soldQuantity,
    stock: stockBalance(movements),
  };
}
