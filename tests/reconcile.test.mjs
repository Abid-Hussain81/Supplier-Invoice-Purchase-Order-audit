import assert from "node:assert/strict";
import { test } from "node:test";
import { reconcileInvoice } from "../src/domain/reconcile.ts";

const item = { sku: "PACK-01", quantity: 10, unitPriceCents: 1200 };
const purchaseOrder = { supplierName: "Demo Supply", currency: "USD", items: [item] };
const deliveryReceipt = { items: [{ sku: item.sku, quantity: 10 }] };
const invoice = { ...purchaseOrder, subtotalCents: 12000, taxCents: 1200, totalCents: 13200 };

test("approves a match and accepts a one-cent unit-price difference", () => {
  for (const unitPriceCents of [1200, 1201]) {
    const subtotalCents = unitPriceCents * item.quantity;
    const result = reconcileInvoice({
      purchaseOrder,
      deliveryReceipt,
      invoice: { ...invoice, items: [{ ...item, unitPriceCents }], subtotalCents, totalCents: subtotalCents + 1200 },
      isDuplicate: false,
    });
    assert.deepEqual(result, { status: "AUTO_APPROVED", findings: [] });
  }
});

test("explains independent unit-price, received-quantity, and total discrepancies", () => {
  const result = reconcileInvoice({
    purchaseOrder,
    deliveryReceipt: { items: [{ sku: item.sku, quantity: 8 }] },
    invoice: { ...invoice, items: [{ ...item, unitPriceCents: 1450 }], subtotalCents: 14500, totalCents: 15000 },
    isDuplicate: false,
  });
  assert.equal(result.status, "NEEDS_REVIEW");
  assert.deepEqual(result.findings.map(({ code }) => code).sort(), ["PRICE_MISMATCH", "RECEIVED_QUANTITY_MISMATCH", "TOTAL_MISMATCH"]);
  assert.ok(result.findings.every(({ message }) => message.includes("PACK-01") || message.includes("$157.00")));
});

test("routes duplicates and missing linked records to review", () => {
  const result = reconcileInvoice({ purchaseOrder: null, deliveryReceipt: null, invoice, isDuplicate: true });
  assert.equal(result.status, "NEEDS_REVIEW");
  assert.deepEqual(result.findings.map(({ code }) => code).sort(), ["DUPLICATE_INVOICE", "MISSING_DELIVERY_RECEIPT", "MISSING_PURCHASE_ORDER"]);
});

test("matches an item billed across two lines against the combined quantity", () => {
  const result = reconcileInvoice({
    purchaseOrder, deliveryReceipt, isDuplicate: false,
    invoice: { ...invoice, items: [{ ...item, quantity: 6 }, { ...item, quantity: 4 }] },
  });
  assert.equal(result.status, "AUTO_APPROVED");
});
