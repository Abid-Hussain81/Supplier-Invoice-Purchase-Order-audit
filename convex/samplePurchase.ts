import { internalMutation, query, type QueryCtx } from "./_generated/server.js";
import { insertPurchase, readPurchase } from "./purchases.ts";

const demoKey = "sample-purchase";

function findSampleInvoice(db: QueryCtx["db"]) {
  return db
    .query("invoices")
    .withIndex("by_demo_key", (index) => index.eq("demoKey", demoKey))
    .unique();
}

// Run from the Convex CLI to create synthetic records on a development deployment.
export const seed = internalMutation({
  args: {},
  handler: async ({ db }) => {
    const existingInvoice = await findSampleInvoice(db);
    if (existingInvoice) {
      return { invoiceId: existingInvoice._id };
    }

    return insertPurchase(db, {
      poNumber: "PO-1001",
      supplierName: "Northstar Packaging (demo)",
      receiptNumber: "GR-1001",
      invoiceNumber: "INV-1001",
      sku: "SKU-1001",
      orderedQuantity: 10,
      receivedQuantity: 10,
      billedQuantity: 10,
      poUnitPriceCents: 1200,
      invoiceUnitPriceCents: 1200,
      taxCents: 1200,
    }, demoKey, "SAMPLE_SEEDED");
  },
});

// The public demo reads a fixed synthetic invoice and its related records.
export const get = query({
  args: {},
  handler: async ({ db }) => {
    const invoice = await findSampleInvoice(db);
    return invoice ? readPurchase(db, invoice) : null;
  },
});
