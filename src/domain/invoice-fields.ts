import { z } from "zod";

const amount = z.number().int().min(0).max(100_000_000_000_000);

export const invoiceFields = z.object({
  supplierName: z.string().trim().min(1).max(80),
  invoiceNumber: z.string().trim().min(1).max(80),
  poNumber: z.string().trim().max(80),
  currency: z.literal("USD"),
  items: z.array(z.object({
    sku: z.string().trim().min(1).max(80),
    quantity: z.number().int().min(1).max(1_000_000),
    unitPriceCents: z.number().int().min(0).max(100_000_000),
  })).min(1).max(100),
  subtotalCents: amount,
  taxCents: amount,
  totalCents: amount,
  warnings: z.array(z.string().max(180)).max(100),
});

export type InvoiceFields = z.infer<typeof invoiceFields>;
export const invoicePdfByteLimit = 4 * 1024 * 1024;
