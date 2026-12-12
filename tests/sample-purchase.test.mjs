import assert from "node:assert/strict";
import { test } from "node:test";
import { convexTest } from "convex-test";
import { api, internal } from "../convex/_generated/api.js";
import schema from "../convex/schema.ts";

const modules = {
  "../convex/_generated/api.js": () => import("../convex/_generated/api.js"),
  "../convex/samplePurchase.ts": () => import("../convex/samplePurchase.ts"),
  "../convex/purchases.ts": () => import("../convex/purchases.ts"),
  "../convex/notifications.ts": () => import("../convex/notifications.ts"),
};

test("adds and reads an independently entered purchase without losing the seed", async () => {
  const backend = convexTest(schema, modules);
  await backend.mutation(internal.samplePurchase.seed);
  const input = {
    supplierName: "Demo Paper Supply",
    poNumber: "PO-1002",
    receiptNumber: "GR-1002",
    invoiceNumber: "INV-1002",
    sku: "PAPER-01",
    orderedQuantity: 10,
    receivedQuantity: 8,
    billedQuantity: 10,
    poUnitPriceCents: 1200,
    invoiceUnitPriceCents: 1450,
    taxCents: 0,
  };

  await assert.rejects(
    backend.mutation(api.purchases.create, { purchase: { ...input, billedQuantity: 1.5 } }),
    /whole number/,
  );
  const { invoiceId } = await backend.mutation(api.purchases.create, { purchase: input });
  await assert.rejects(backend.mutation(api.purchases.create, { purchase: input }), /already exists/);

  const entries = await backend.query(api.purchases.list);
  assert.deepEqual(entries.map(({ invoiceNumber }) => invoiceNumber).sort(), ["INV-1001", "INV-1002"]);
  const { invoice, purchaseOrder, deliveryReceipt } = await backend.query(api.purchases.get, { invoiceId });
  assert.equal(invoice.status, "PENDING");
  assert.equal(invoice.totalCents, 14500);
  assert.equal(purchaseOrder.items[0].unitPriceCents, 1200);
  assert.equal(deliveryReceipt.items[0].quantity, 8);
  assert.equal(invoice.purchaseOrderId, purchaseOrder._id);
  assert.equal(deliveryReceipt.purchaseOrderId, purchaseOrder._id);

  const result = await backend.mutation(api.purchases.audit, { invoiceId });
  assert.equal(result.status, "NEEDS_REVIEW");
  assert.deepEqual(result.findings.map(({ code }) => code).sort(), ["PRICE_MISMATCH", "RECEIVED_QUANTITY_MISMATCH"]);
  assert.deepEqual(await backend.mutation(api.purchases.audit, { invoiceId }), result);
  const saved = await backend.query(api.purchases.get, { invoiceId });
  assert.equal(saved.invoice.status, "NEEDS_REVIEW");
  assert.deepEqual(saved.invoice.auditFindings, result.findings);
  const events = await backend.run(({ db }) => db.query("auditEvents")
    .withIndex("by_invoice", (index) => index.eq("invoiceId", invoiceId)).collect());
  assert.deepEqual(events.map(({ action }) => action), ["DEMO_ENTRY_CREATED", "AUDIT_NEEDS_REVIEW"]);

  const review = { invoiceId, decision: "APPROVED", note: "Confirmed with receiving." };
  assert.equal(await backend.mutation(api.purchases.review, review), "APPROVED");
  assert.equal(await backend.mutation(api.purchases.review, review), "APPROVED");
  await assert.rejects(backend.mutation(api.purchases.review, { ...review, decision: "REJECTED" }), /no longer open/);
  const [event] = await backend.query(internal.notifications.pending);
  assert.equal(event.invoiceId, invoiceId);
  assert.equal((await backend.query(internal.notifications.pending)).length, 1);
  assert.deepEqual(await backend.mutation(internal.notifications.recordDelivery, { eventId: event._id }), { found: true, delivered: true });
  assert.deepEqual(await backend.mutation(internal.notifications.recordDelivery, { eventId: event._id }), { found: true, delivered: false });
  assert.deepEqual(await backend.query(internal.notifications.pending), []);
});

test("loads the three linked records and reuses them when seed is run again", async () => {
  const backend = convexTest(schema, modules);
  assert.equal(await backend.query(api.samplePurchase.get), null);

  const firstSeed = await backend.mutation(internal.samplePurchase.seed);
  const secondSeed = await backend.mutation(internal.samplePurchase.seed);
  const { invoice, purchaseOrder, deliveryReceipt } = await backend.query(api.samplePurchase.get);

  assert.equal(invoice._id, firstSeed.invoiceId);
  assert.equal(firstSeed.invoiceId, secondSeed.invoiceId);
  assert.equal(invoice.invoiceNumber, "INV-1001");
  assert.equal(invoice.purchaseOrderId, purchaseOrder._id);
  assert.equal(deliveryReceipt.purchaseOrderId, purchaseOrder._id);
  assert.equal(purchaseOrder.poNumber, "PO-1001");
  assert.equal(deliveryReceipt.receiptNumber, "GR-1001");
  assert.equal(invoice.supplierName, purchaseOrder.supplierName);
  assert.equal(invoice.items[0].sku, purchaseOrder.items[0].sku);
  assert.equal(invoice.items[0].sku, deliveryReceipt.items[0].sku);
  assert.equal(purchaseOrder.items[0].quantity, 10);
  assert.equal(deliveryReceipt.items[0].quantity, 10);
  assert.equal(invoice.items[0].quantity, 10);
  assert.equal(invoice.items[0].unitPriceCents, 1200);
  assert.equal(invoice.subtotalCents, 12000);
  assert.equal(invoice.taxCents, 1200);
  assert.equal(invoice.totalCents, 13200);
  assert.equal(invoice.status, "PENDING");

  const auditEvents = await backend.run(({ db }) => db.query("auditEvents").collect());
  assert.equal(auditEvents.length, 1);
  assert.equal(auditEvents[0].invoiceId, invoice._id);
  assert.equal(auditEvents[0].action, "SAMPLE_SEEDED");
});

test("confirms a parsed invoice against existing records without storing a PDF", async () => {
  const backend = convexTest(schema, modules);
  const { invoiceId: seededId } = await backend.mutation(internal.samplePurchase.seed);
  const [match] = await backend.query(api.purchases.matchOptions);
  assert.equal(match.poNumber, "PO-1001");
  assert.equal(match.receiptNumber, "GR-1001");

  const data = {
    invoiceNumber: "INV-UPLOAD-01", supplierName: match.supplierName, poNumber: "PO-DIFFERENT", currency: "USD",
    items: [{ sku: "SKU-1001", quantity: 12, unitPriceCents: 1450 }],
    subtotalCents: 17400, taxCents: 0, totalCents: 17400, warnings: ["Printed line total discrepancy."],
  };
  const input = { purchaseOrderId: match._id, data };
  await assert.rejects(backend.mutation(api.purchases.saveExtractedInvoice, {
    ...input, data: { ...data, items: [] },
  }), /invalid/);

  const { invoiceId } = await backend.mutation(api.purchases.saveExtractedInvoice, input);
  await assert.rejects(backend.mutation(api.purchases.saveExtractedInvoice, input), /already exists/);
  const saved = await backend.query(api.purchases.get, { invoiceId });
  assert.equal(saved.invoice.status, "PENDING");
  assert.equal(saved.invoice.source, undefined);
  assert.equal(saved.purchaseOrder._id, match._id);
  assert.equal(saved.deliveryReceipt.receiptNumber, "GR-1001");
  assert.equal(saved.events[0].action, "PDF_INGESTED");
  assert.equal((await backend.query(api.purchases.get, { invoiceId: seededId })).invoice.status, "PENDING");
  assert.equal((await backend.query(api.purchases.matchOptions)).length, 1);

  const result = await backend.mutation(api.purchases.audit, { invoiceId });
  assert.equal(result.status, "NEEDS_REVIEW");
  assert.ok(result.findings.some(({ code }) => code === "PO_NUMBER_MISMATCH"));
  assert.ok(result.findings.some(({ code }) => code === "EXTRACTION_WARNING"));
  assert.ok(result.findings.some(({ code }) => code === "PRICE_MISMATCH"));
});
