import { ConvexError, v, type Infer } from "convex/values";
import type { Doc } from "./_generated/dataModel.js";
import { mutation, query, type MutationCtx, type QueryCtx } from "./_generated/server.js";
import { reconcileInvoice } from "../src/domain/reconcile.ts";

const purchaseFields = v.object({
  supplierName: v.string(),
  poNumber: v.string(),
  receiptNumber: v.string(),
  invoiceNumber: v.string(),
  sku: v.string(),
  orderedQuantity: v.number(),
  receivedQuantity: v.number(),
  billedQuantity: v.number(),
  poUnitPriceCents: v.number(),
  invoiceUnitPriceCents: v.number(),
  taxCents: v.number(),
});

type PurchaseInput = Infer<typeof purchaseFields>;

export async function insertPurchase(
  db: MutationCtx["db"],
  input: PurchaseInput,
  demoKey: string,
  action: "SAMPLE_SEEDED" | "DEMO_ENTRY_CREATED",
) {
  const { sku, supplierName, poNumber, receiptNumber, invoiceNumber, taxCents } = input;
  const purchaseOrderId = await db.insert("purchaseOrders", {
    poNumber,
    supplierName,
    currency: "USD",
    items: [{ sku, quantity: input.orderedQuantity, unitPriceCents: input.poUnitPriceCents }],
  });
  await db.insert("deliveryReceipts", {
    receiptNumber,
    purchaseOrderId,
    items: [{ sku, quantity: input.receivedQuantity }],
  });

  const subtotalCents = input.billedQuantity * input.invoiceUnitPriceCents;
  const invoiceId = await db.insert("invoices", {
    invoiceNumber,
    supplierName,
    purchaseOrderId,
    currency: "USD",
    items: [{ sku, quantity: input.billedQuantity, unitPriceCents: input.invoiceUnitPriceCents }],
    subtotalCents,
    taxCents,
    totalCents: subtotalCents + taxCents,
    status: "PENDING",
    demoKey,
  });
  await db.insert("auditEvents", { invoiceId, actor: "SYSTEM", action, occurredAt: Date.now() });
  return { invoiceId };
}

export async function readPurchase(db: QueryCtx["db"], invoice: Doc<"invoices">) {
  const purchaseOrderId = invoice.purchaseOrderId;
  if (!purchaseOrderId) {
    return { invoice, purchaseOrder: null, deliveryReceipt: null };
  }
  const [purchaseOrder, deliveryReceipt] = await Promise.all([
    db.get(purchaseOrderId),
    db.query("deliveryReceipts")
      .withIndex("by_purchase_order", (index) => index.eq("purchaseOrderId", purchaseOrderId))
      .unique(),
  ]);

  return { invoice, purchaseOrder, deliveryReceipt };
}

export async function findDemoInvoice(db: QueryCtx["db"], invoiceId: string) {
  const id = db.normalizeId("invoices", invoiceId);
  const invoice = id ? await db.get(id) : null;
  return invoice?.demoKey ? invoice : null;
}

function required(value: string, label: string) {
  const trimmed = value.trim();
  if (!trimmed || trimmed.length > 80) {
    throw new ConvexError(`${label} must contain 1 to 80 characters.`);
  }
  return trimmed;
}

export const create = mutation({
  args: { purchase: purchaseFields },
  handler: async ({ db }, { purchase }) => {
    const supplierName = required(purchase.supplierName, "Supplier name");
    const invoiceNumber = required(purchase.invoiceNumber, "Invoice number").toUpperCase();
    const input = {
      ...purchase,
      supplierName,
      invoiceNumber,
      poNumber: required(purchase.poNumber, "PO number"),
      receiptNumber: required(purchase.receiptNumber, "Receipt number"),
      sku: required(purchase.sku, "SKU"),
    };
    const quantities = [input.orderedQuantity, input.receivedQuantity, input.billedQuantity];
    if (quantities.some((quantity) => !Number.isInteger(quantity) || quantity < 0 || quantity > 1000000)
      || input.orderedQuantity === 0 || input.billedQuantity === 0) {
      throw new ConvexError("Quantities must be whole numbers up to 1,000,000. Ordered and billed quantities must be positive.");
    }
    const amounts = [input.poUnitPriceCents, input.invoiceUnitPriceCents, input.taxCents];
    if (amounts.some((cents) => !Number.isInteger(cents) || cents < 0 || cents > 100000000)) {
      throw new ConvexError("Unit prices and tax must be between $0 and $1,000,000 with up to two decimal places.");
    }

    const sameNumber = await db.query("invoices")
      .withIndex("by_invoice_number", (index) => index.eq("invoiceNumber", invoiceNumber))
      .collect();
    const supplierKey = supplierName.toLowerCase();
    if (sameNumber.some((invoice) => invoice.demoKey !== undefined && invoice.supplierName.toLowerCase() === supplierKey)) {
      throw new ConvexError("An invoice with that number already exists for this supplier.");
    }

    const demoKey = JSON.stringify([supplierKey, invoiceNumber]);
    return insertPurchase(db, input, demoKey, "DEMO_ENTRY_CREATED");
  },
});

export const list = query({
  args: {},
  handler: async ({ db }) => {
    const invoices = await db.query("invoices")
      .withIndex("by_demo_key", (index) => index.gt("demoKey", undefined))
      .collect();

    return invoices.sort((first, second) => second._creationTime - first._creationTime)
      .map(({ _id, invoiceNumber, supplierName, status }) => ({ _id, invoiceNumber, supplierName, status }));
  },
});

export const get = query({
  args: { invoiceId: v.string() },
  handler: async ({ db }, { invoiceId }) => {
    const invoice = await findDemoInvoice(db, invoiceId);
    if (!invoice) return null;
    const [purchase, events] = await Promise.all([
      readPurchase(db, invoice),
      db.query("auditEvents").withIndex("by_invoice", (index) => index.eq("invoiceId", invoice._id)).order("desc").take(25),
    ]);
    return { ...purchase, events };
  },
});

export const audit = mutation({
  args: { invoiceId: v.string() },
  handler: async ({ db }, { invoiceId }) => {
    const invoice = await findDemoInvoice(db, invoiceId);
    if (!invoice) {
      throw new ConvexError("Invoice not found.");
    }
    return auditInvoice(db, invoice);
  },
});

export async function auditInvoice(db: MutationCtx["db"], invoice: Doc<"invoices">) {
  if (invoice.status !== "PENDING") {
    return { status: invoice.status, findings: invoice.auditFindings ?? [] };
  }

  const [{ purchaseOrder, deliveryReceipt }, sameNumber] = await Promise.all([
    readPurchase(db, invoice),
    db.query("invoices")
      .withIndex("by_invoice_number", (index) => index.eq("invoiceNumber", invoice.invoiceNumber))
      .collect(),
  ]);
  const supplier = invoice.supplierName.trim().toLowerCase();
  const isDuplicate = sameNumber.some((candidate) => candidate._id !== invoice._id
    && candidate.demoKey !== undefined && candidate.supplierName.trim().toLowerCase() === supplier);
  const match = reconcileInvoice({ invoice, purchaseOrder, deliveryReceipt, isDuplicate });
  const extractionFindings = (invoice.source?.warnings ?? []).map((message) => ({ code: "EXTRACTION_WARNING", message }));
  const findings = [...match.findings, ...extractionFindings];
  const status = findings.length ? "NEEDS_REVIEW" : "AUTO_APPROVED";

  await db.patch(invoice._id, { status, auditFindings: findings });
  await db.insert("auditEvents", {
    invoiceId: invoice._id,
    actor: "SYSTEM",
    action: `AUDIT_${status}`,
    occurredAt: Date.now(),
  });
  if (status === "AUTO_APPROVED") {
    await queueApproval(db, invoice);
  }
  return { status, findings };
}

async function queueApproval(db: MutationCtx["db"], invoice: Doc<"invoices">) {
  await db.insert("approvalNotifications", {
    invoiceId: invoice._id,
    invoiceNumber: invoice.invoiceNumber,
    supplierName: invoice.supplierName,
    totalCents: invoice.totalCents,
    status: "PENDING",
  });
}

export const review = mutation({
  args: { invoiceId: v.string(), decision: v.union(v.literal("APPROVED"), v.literal("REJECTED")), note: v.string() },
  handler: async ({ db }, { invoiceId, decision, note }) => {
    const invoice = await findDemoInvoice(db, invoiceId);
    if (!invoice) throw new ConvexError("Invoice not found.");
    if (invoice.status === decision) return invoice.status;
    if (invoice.status !== "NEEDS_REVIEW") throw new ConvexError("This invoice is no longer open for review.");
    const trimmed = note.trim();
    if (trimmed.length > 500) throw new ConvexError("Use at most 500 characters for the review note.");

    const occurredAt = Date.now();
    await db.patch(invoice._id, { status: decision, review: { note: trimmed, occurredAt } });
    await db.insert("auditEvents", {
      invoiceId: invoice._id, actor: "HUMAN_ADMIN", action: `REVIEW_${decision}`, note: trimmed, occurredAt,
    });
    if (decision === "APPROVED") {
      await queueApproval(db, invoice);
    }
    return decision;
  },
});
