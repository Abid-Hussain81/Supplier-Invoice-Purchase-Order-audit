import assert from "node:assert/strict";
import { test } from "node:test";
import { demoInvoice, demoInvoicePdf } from "../src/server/demo-invoice.ts";
import { parseInvoiceText, readInvoicePdf } from "../src/server/pdf-text.ts";
import { isLocalBrowser } from "../src/server/local-workspace.ts";

test("extracts the printed amounts and item from the actual synthetic PDF", async () => {
  const result = await readInvoicePdf(demoInvoicePdf());
  assert.equal(result.success, true, result.success ? undefined : JSON.stringify(result.error.issues));
  assert.deepEqual(result.data, demoInvoice);
});

test("does not invent amounts for an incomplete invoice", () => {
  const result = parseInvoiceText("Supplier: Sample Supply\nInvoice: INV-005\nCurrency: USD\n");
  assert.equal(result.success, false);
});

test("round-trips a sample PDF with a supplier name containing parentheses", async () => {
  const sample = { ...demoInvoice, supplierName: "Northstar Packaging (demo)" };
  const result = await readInvoicePdf(demoInvoicePdf(sample));
  assert.equal(result.success, true);
  assert.deepEqual(result.data, sample);
});

test("recognizes the browser origin even when Next normalizes its internal request URL", () => {
  const request = (origin) => new Request("http://localhost:3097/api/invoices/ingest", {
    headers: { Host: "127.0.0.1:3097", Origin: origin },
  });
  assert.equal(isLocalBrowser(request("http://127.0.0.1:3097")), true);
  assert.equal(isLocalBrowser(request("http://127.0.0.1:4000")), false);
  assert.equal(isLocalBrowser(request("https://example.test")), false);
});
