type QuantityItem = { sku: string; quantity: number };
type PricedItem = QuantityItem & { unitPriceCents: number };
type PurchaseOrder = { supplierName: string; currency: string; items: PricedItem[] };
type Invoice = PurchaseOrder & { subtotalCents: number; taxCents: number; totalCents: number };
type DeliveryReceipt = { items: QuantityItem[] };
type Finding = { code: string; message: string };

const unitPriceToleranceCents = 1;
const dollars = new Intl.NumberFormat("en-US", { currency: "USD", style: "currency" });

function money(cents: number) {
  return dollars.format(cents / 100);
}

function groupBySku<Item extends QuantityItem>(items: Item[]) {
  const bySku = new Map<string, Item[]>();
  for (const item of items) {
    const existing = bySku.get(item.sku);
    if (existing) {
      existing.push(item);
    } else {
      bySku.set(item.sku, [item]);
    }
  }
  return bySku;
}

function quantity(items: QuantityItem[]) {
  return items.reduce((sum, item) => sum + item.quantity, 0);
}

function checkInvoiceAmounts(invoice: Invoice, findings: Finding[]) {
  const lineSubtotal = invoice.items.reduce((sum, item) => sum + item.quantity * item.unitPriceCents, 0);
  const amounts = [invoice.subtotalCents, invoice.taxCents, invoice.totalCents, lineSubtotal, lineSubtotal + invoice.taxCents];
  const validAmounts = amounts.every((cents) => Number.isSafeInteger(cents) && cents >= 0);
  const validLines = invoice.items.every((item) => Number.isSafeInteger(item.quantity) && item.quantity > 0
    && Number.isSafeInteger(item.unitPriceCents) && item.unitPriceCents >= 0);
  if (!invoice.items.length || !validLines || !validAmounts) {
    findings.push({ code: "INVALID_INVOICE_VALUES", message: "The invoice has missing or invalid line items or amounts." });
    return;
  }

  if (lineSubtotal !== invoice.subtotalCents) {
    findings.push({ code: "SUBTOTAL_MISMATCH", message: `The line items add up to ${money(lineSubtotal)}. The invoice subtotal is ${money(invoice.subtotalCents)}.` });
  }
  const expectedTotal = lineSubtotal + invoice.taxCents;
  if (expectedTotal !== invoice.totalCents) {
    findings.push({ code: "TOTAL_MISMATCH", message: `The invoice total is ${money(invoice.totalCents)}. Line items plus tax add up to ${money(expectedTotal)}.` });
  }
}

export function reconcileInvoice({ invoice, purchaseOrder, deliveryReceipt, isDuplicate }: {
  invoice: Invoice;
  purchaseOrder: PurchaseOrder | null;
  deliveryReceipt: DeliveryReceipt | null;
  isDuplicate: boolean;
}): { status: "AUTO_APPROVED" | "NEEDS_REVIEW"; findings: Finding[] } {
  const findings: Finding[] = [];

  if (isDuplicate) {
    findings.push({ code: "DUPLICATE_INVOICE", message: "Another invoice has the same number for this supplier." });
  }
  if (!purchaseOrder) {
    findings.push({ code: "MISSING_PURCHASE_ORDER", message: "No purchase order is linked to this invoice." });
  } else {
    if (invoice.supplierName.trim().toLowerCase() !== purchaseOrder.supplierName.trim().toLowerCase()) {
      findings.push({ code: "SUPPLIER_MISMATCH", message: "The invoice supplier differs from the purchase order supplier." });
    }
    if (invoice.currency !== purchaseOrder.currency) {
      findings.push({ code: "CURRENCY_MISMATCH", message: "The invoice and purchase order use different currencies." });
    }
  }
  if (!deliveryReceipt) {
    findings.push({ code: "MISSING_DELIVERY_RECEIPT", message: "No delivery receipt is linked to this invoice." });
  }

  checkInvoiceAmounts(invoice, findings);
  const orderedBySku = groupBySku(purchaseOrder?.items ?? []);
  const receivedBySku = groupBySku(deliveryReceipt?.items ?? []);

  for (const [sku, billedItems] of groupBySku(invoice.items)) {
    const billed = quantity(billedItems);
    const orderedItems = orderedBySku.get(sku);
    if (purchaseOrder && !orderedItems) {
      findings.push({ code: "SKU_NOT_ORDERED", message: `${sku} is billed but is missing from the purchase order.` });
    }
    if (orderedItems) {
      const ordered = quantity(orderedItems);
      if (billed > ordered) {
        findings.push({ code: "ORDERED_QUANTITY_EXCEEDED", message: `${sku}: billed ${billed} units, but only ${ordered} were ordered.` });
      }
      const orderedPrice = orderedItems[0].unitPriceCents;
      const ambiguousPrice = orderedItems.some((item) => item.unitPriceCents !== orderedPrice);
      if (ambiguousPrice) {
        findings.push({ code: "AMBIGUOUS_ORDER_PRICE", message: `${sku} has multiple unit prices on the purchase order.` });
      } else {
        const mismatch = billedItems.find((item) => Math.abs(item.unitPriceCents - orderedPrice) > unitPriceToleranceCents);
        if (mismatch) {
          findings.push({ code: "PRICE_MISMATCH", message: `${sku}: invoice price ${money(mismatch.unitPriceCents)} per unit vs. ${money(orderedPrice)} on the purchase order.` });
        }
      }
    }
    if (deliveryReceipt) {
      const received = quantity(receivedBySku.get(sku) ?? []);
      if (billed !== received) {
        findings.push({ code: "RECEIVED_QUANTITY_MISMATCH", message: `${sku}: billed ${billed} units, but ${received} were received.` });
      }
    }
  }

  return { status: findings.length ? "NEEDS_REVIEW" : "AUTO_APPROVED", findings };
}
