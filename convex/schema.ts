import { defineSchema, defineTable } from "convex/server";
import { v } from "convex/values";

const pricedItem = v.object({
  sku: v.string(),
  quantity: v.number(),
  unitPriceCents: v.number(),
});

export default defineSchema({
  purchaseOrders: defineTable({
    poNumber: v.string(),
    supplierName: v.string(),
    currency: v.literal("USD"),
    items: v.array(pricedItem),
  }).index("by_po_number", ["poNumber"]),
  deliveryReceipts: defineTable({
    receiptNumber: v.string(),
    purchaseOrderId: v.id("purchaseOrders"),
    items: v.array(v.object({ sku: v.string(), quantity: v.number() })),
  }).index("by_purchase_order", ["purchaseOrderId"]),
  invoices: defineTable({
    invoiceNumber: v.string(),
    supplierName: v.string(),
    purchaseOrderId: v.optional(v.id("purchaseOrders")),
    extractedPoNumber: v.optional(v.string()),
    extractionWarnings: v.optional(v.array(v.string())),
    currency: v.literal("USD"),
    items: v.array(pricedItem),
    subtotalCents: v.number(),
    taxCents: v.number(),
    totalCents: v.number(),
    status: v.union(
      v.literal("PENDING"),
      v.literal("AUTO_APPROVED"),
      v.literal("APPROVED"),
      v.literal("NEEDS_REVIEW"),
      v.literal("REJECTED"),
    ),
    auditFindings: v.optional(v.array(v.object({ code: v.string(), message: v.string() }))),
    review: v.optional(v.object({ note: v.string(), occurredAt: v.number() })),
    source: v.optional(v.object({
      storageId: v.id("_storage"),
      filename: v.string(),
      extraction: v.literal("local"),
      warnings: v.array(v.string()),
    })),
    sourceHash: v.optional(v.string()),
    demoKey: v.optional(v.string()),
  })
    .index("by_demo_key", ["demoKey"])
    .index("by_source_hash", ["sourceHash"])
    .index("by_invoice_number", ["invoiceNumber"]),
  auditEvents: defineTable({
    invoiceId: v.id("invoices"),
    actor: v.union(v.literal("SYSTEM"), v.literal("HUMAN_ADMIN")),
    action: v.string(),
    note: v.optional(v.string()),
    occurredAt: v.number(),
  }).index("by_invoice", ["invoiceId"]),
  approvalNotifications: defineTable({
    invoiceId: v.id("invoices"),
    invoiceNumber: v.string(),
    supplierName: v.string(),
    totalCents: v.number(),
    status: v.union(v.literal("PENDING"), v.literal("DELIVERED")),
    deliveredAt: v.optional(v.number()),
  }).index("by_status", ["status"]).index("by_invoice", ["invoiceId"]),
});
