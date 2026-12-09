import { ConvexError, v } from "convex/values";
import { internalMutation, internalQuery, type QueryCtx } from "./_generated/server.js";
import { auditInvoice, findDemoInvoice } from "./purchases.ts";

function findByHash(db: QueryCtx["db"], hash: string) {
  return db.query("invoices").withIndex("by_source_hash", (index) => index.eq("sourceHash", hash)).unique();
}

export const existing = internalQuery({
  args: { hash: v.string() },
  handler: async ({ db }, { hash }) => {
    const invoice = await findByHash(db, hash);
    return invoice ? { invoiceId: invoice._id, status: invoice.status, replayed: true } : null;
  },
});

export const uploadUrl = internalMutation({ args: {}, handler: ({ storage }) => storage.generateUploadUrl() });

export const discardUpload = internalMutation({
  args: { hash: v.string(), storageId: v.id("_storage") },
  handler: async ({ db, storage }, { hash, storageId }) => {
    const saved = await findByHash(db, hash);
    if (saved?.source?.storageId !== storageId) await storage.delete(storageId);
  },
});

export const save = internalMutation({
  args: {
    hash: v.string(), storageId: v.id("_storage"), filename: v.string(),
    isSample: v.boolean(),
    data: v.object({
      supplierName: v.string(), invoiceNumber: v.string(), poNumber: v.string(), currency: v.literal("USD"),
      items: v.array(v.object({ sku: v.string(), quantity: v.number(), unitPriceCents: v.number() })),
      subtotalCents: v.number(), taxCents: v.number(), totalCents: v.number(), warnings: v.array(v.string()),
    }),
  },
  handler: async ({ db, storage }, { hash, storageId, filename, isSample, data }) => {
    const existing = await findByHash(db, hash);
    if (existing) {
      if (existing.source?.storageId !== storageId) await storage.delete(storageId);
      return { invoiceId: existing._id, status: existing.status, replayed: true };
    }
    if (!await db.system.get(storageId)) throw new ConvexError("The PDF upload could not be located.");

    const samePo = await db.query("purchaseOrders")
      .withIndex("by_po_number", (index) => index.eq("poNumber", data.poNumber)).collect();
    const orders = samePo.filter((order) => order.supplierName.toLowerCase() === data.supplierName.toLowerCase());
    const warnings = [...data.warnings];
    let purchaseOrderId = orders.length === 1 ? orders[0]._id : undefined;

    if (isSample && orders.length === 0) {
      purchaseOrderId = await db.insert("purchaseOrders", {
        poNumber: data.poNumber, supplierName: data.supplierName, currency: "USD",
        items: [{ sku: "PACK-PDF", quantity: 10, unitPriceCents: 1200 }],
      });
      await db.insert("deliveryReceipts", {
        receiptNumber: "GR-PDF-1001", purchaseOrderId, items: [{ sku: "PACK-PDF", quantity: 8 }],
      });
    }
    if (orders.length > 1) warnings.push("More than one purchase order matched the supplier and PO number.");
    const { supplierName, invoiceNumber, currency, items, subtotalCents, taxCents, totalCents } = data;
    const invoiceId = await db.insert("invoices", {
      supplierName, invoiceNumber, currency, items, subtotalCents, taxCents, totalCents, purchaseOrderId,
      extractedPoNumber: data.poNumber, sourceHash: hash, demoKey: `pdf:${hash}`, status: "PENDING",
      source: { storageId, filename, extraction: "local", warnings },
    });
    await db.insert("auditEvents", { invoiceId, actor: "SYSTEM", action: "PDF_INGESTED", occurredAt: Date.now() });
    const invoice = await db.get(invoiceId);
    if (!invoice) throw new ConvexError("The imported invoice could not be loaded.");
    const result = await auditInvoice(db, invoice);
    return { invoiceId, status: result.status, replayed: false };
  },
});

export const sourceFile = internalQuery({
  args: { invoiceId: v.string() },
  handler: async ({ db, storage }, { invoiceId }) => {
    const invoice = await findDemoInvoice(db, invoiceId);
    if (!invoice?.source) return null;
    const url = await storage.getUrl(invoice.source.storageId);
    return url ? { url, filename: invoice.source.filename } : null;
  },
});
