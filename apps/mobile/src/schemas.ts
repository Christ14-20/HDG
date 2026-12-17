import { z } from 'zod';

export const saleSchema = z.object({
  quantity: z.number().int().positive(),
  unitPrice: z.number().int().nonnegative(),
  amountPaid: z.number().int().nonnegative(),
});

export const stockMovementSchema = z.object({
  quantity: z.number().int().positive(),
  observation: z.string().max(500),
});

export const expenseSchema = z.object({
  amount: z.number().int().positive(),
  description: z.string().max(500),
});
