import { extractText, getDocumentProxy } from "unpdf";
import { z } from "zod";

const centsFormat = "(?:USD[ \\t]*)?\\$?([0-9][0-9,]*\\.[0-9]{2})";
const itemPattern = new RegExp(`^([A-Z0-9_.-]+)[ \\t]+(\\d+)[ \\t]+${centsFormat}[ \\t]+${centsFormat}$`, "i");
const amount = z.number().int().min(0).max(100_000_000_000_000);
const fields = z.object({
  supplierName: z.string().trim().min(1).max(80), invoiceNumber: z.string().trim().min(1).max(80),
  poNumber: z.string().trim().max(80), currency: z.literal("USD"),
  items: z.array(z.object({
    sku: z.string().trim().min(1).max(80), quantity: z.number().int().min(1).max(1_000_000),
    unitPriceCents: z.number().int().min(0).max(100_000_000),
  })).min(1).max(100),
  subtotalCents: amount, taxCents: amount, totalCents: amount, warnings: z.array(z.string()),
});

function money(value: string) {
  const [whole, cents] = value.replaceAll(",", "").split(".");
  return Number(whole) * 100 + Number(cents);
}

export function parseInvoiceText(text: string) {
  const lines = text.split(/\r?\n/).map((line) => line.trim());
  const label = (pattern: RegExp) => lines.map((line) => line.match(pattern)?.[1]).find(Boolean);
  const totals = (name: string) => {
    const value = label(new RegExp(`^${name}\\s*:\\s*${centsFormat}$`, "i"));
    return value ? money(value) : undefined;
  };
  const warnings: string[] = [];
  const items = lines.flatMap((line) => {
    const match = line.match(itemPattern);
    if (!match) return [];
    const [, sku, count, price, printedLineTotal] = match;
    const quantity = Number(count);
    const unitPriceCents = money(price);
    if (quantity * unitPriceCents !== money(printedLineTotal)) {
      warnings.push(`${sku}: the printed line total differs from quantity × unit price.`);
    }
    return [{ sku, quantity, unitPriceCents }];
  });

  const supplierName = label(/^(?:supplier|vendor)\s*:\s*(.+)$/i);
  const invoiceNumber = label(/^invoice(?:\s+(?:number|no\.?|#))?\s*:\s*(.+)$/i)?.toUpperCase();
  const poNumber = label(/^(?:PO|purchase order)(?:\s+(?:number|no\.?|#))?\s*:\s*(.+)$/i) ?? "";
  const currency = label(/^currency\s*:\s*([A-Z]{3})$/i)?.toUpperCase();
  return fields.safeParse({
    supplierName, invoiceNumber, poNumber, currency, items, warnings,
    subtotalCents: totals("subtotal"), taxCents: totals("tax"), totalCents: totals("total"),
  });
}

export async function readInvoicePdf(bytes: Uint8Array) {
  const document = await getDocumentProxy(bytes, { useWorkerFetch: false, maxImageSize: 16_777_216 });
  try {
    if (document.numPages > 10) throw new Error("The invoice has more than ten pages.");
    const { text } = await extractText(document, { mergePages: true });
    return parseInvoiceText(text);
  } finally {
    await document.loadingTask.destroy();
  }
}
