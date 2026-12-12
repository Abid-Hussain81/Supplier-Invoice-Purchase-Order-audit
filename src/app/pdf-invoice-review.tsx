"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import type { FunctionReturnType } from "convex/server";
import type { api } from "../../convex/_generated/api";
import { invoicePdfByteLimit, type InvoiceFields } from "../domain/invoice-fields";
import { confirmPdfInvoice } from "./purchase-actions";

type Match = FunctionReturnType<typeof api.purchases.matchOptions>[number];
const usd = new Intl.NumberFormat("en-US", { style: "currency", currency: "USD" });

export function PdfInvoiceReview({ matches }: { matches: Match[] }) {
  const router = useRouter();
  const [file, setFile] = useState<File | null>(null);
  const [invoice, setInvoice] = useState<InvoiceFields | null>(null);
  const [selectedOrder, setSelectedOrder] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function readPdf(sample = false) {
    if (!sample && !file) return;
    setBusy(true);
    setError("");
    setInvoice(null);
    setSelectedOrder("");
    try {
      const sampleResponse = sample ? await fetch("/api/invoices/read", { cache: "no-store" }) : null;
      if (sampleResponse && !sampleResponse.ok) throw new Error("The sample PDF is unavailable.");
      const body = sampleResponse ? await sampleResponse.blob() : file;
      if (!body || body.size > invoicePdfByteLimit) {
        setError("Choose a PDF no larger than 4 MB.");
        return;
      }
      const response = await fetch("/api/invoices/read", {
        method: "POST", headers: { "Content-Type": "application/pdf" }, body,
      });
      const result = await response.json() as { data?: InvoiceFields; error?: string };
      if (!response.ok || !result.data) {
        setError(result.error ?? "The PDF could not be read.");
        return;
      }
      const data = result.data;
      const likelyMatches = matches.filter(({ poNumber, supplierName }) =>
        poNumber.toLowerCase() === data.poNumber.toLowerCase()
        && supplierName.toLowerCase() === data.supplierName.toLowerCase());
      setSelectedOrder(likelyMatches.length === 1 ? likelyMatches[0]._id : "");
      setInvoice(data);
    } catch {
      setError("The PDF could not be read. Try again.");
    } finally {
      setBusy(false);
    }
  }

  async function save() {
    const match = matches.find(({ _id }) => _id === selectedOrder);
    if (!invoice || !match) return;
    setBusy(true);
    setError("");
    try {
      const result = await confirmPdfInvoice(match._id, invoice);
      if ("error" in result) {
        setError(result.error ?? "The invoice could not be saved.");
        return;
      }
      router.push(`/?invoice=${encodeURIComponent(result.invoiceId)}`);
      router.refresh();
    } catch {
      setError("The invoice could not be saved. Try again.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <details className="entry-form pdf-upload pdf-review" name="invoice-entry">
      <summary>Upload invoice PDF</summary>
      <div className="entry-body" aria-busy={busy}>
        <p>Use sample data in this shared demo. Choose a <a href="/api/invoices/read">text PDF in the sample layout</a>, up to 4 MB and 10 pages.</p>
        <form onSubmit={(event) => { event.preventDefault(); void readPdf(); }}>
          <label>Invoice PDF
            <input type="file" accept="application/pdf,.pdf" disabled={busy} onChange={(event) => {
              setFile(event.target.files?.[0] ?? null);
              setInvoice(null);
              setError("");
            }} />
          </label>
          <div className="form-actions">
            <button type="submit" className="primary-button" disabled={busy || !file}>Read PDF</button>
            <button type="button" className="secondary-button" disabled={busy} onClick={() => void readPdf(true)}>Try sample PDF</button>
          </div>
        </form>
        {invoice && (
          <form className="pdf-confirmation" onSubmit={(event) => { event.preventDefault(); void save(); }}>
            <h3>Review extracted invoice</h3>
            <dl className="records">
              <div><dt>Supplier</dt><dd>{invoice.supplierName}</dd></div>
              <div><dt>Invoice number</dt><dd>{invoice.invoiceNumber}</dd></div>
              <div><dt>PO on invoice</dt><dd>{invoice.poNumber || "Missing"}</dd></div>
            </dl>
            <ul className="extracted-items">
              {invoice.items.map(({ sku, quantity, unitPriceCents }, index) => (
                <li key={`${sku}:${index}`}>{sku} · {quantity} units at {usd.format(unitPriceCents / 100)} each</li>
              ))}
            </ul>
            <dl className="totals">
              <div><dt>Subtotal</dt><dd>{usd.format(invoice.subtotalCents / 100)}</dd></div>
              <div><dt>Tax</dt><dd>{usd.format(invoice.taxCents / 100)}</dd></div>
              <div><dt>Total</dt><dd>{usd.format(invoice.totalCents / 100)}</dd></div>
            </dl>
            {invoice.warnings.length > 0 && <ul>{invoice.warnings.map((warning, index) => <li key={index}>{warning}</li>)}</ul>}
            {matches.length ? <label>Purchase order and delivery receipt
              <select required disabled={busy} value={selectedOrder} onChange={(event) => setSelectedOrder(event.target.value)}>
                <option value="">Choose an order and receipt</option>
                {matches.map(({ _id, poNumber, receiptNumber, supplierName }) => (
                  <option key={_id} value={_id}>{poNumber} / {receiptNumber} — {supplierName}</option>
                ))}
              </select>
            </label> : <p>Use <strong>Add purchase</strong> to create an order and receipt first.</p>}
            <div className="form-actions">
              <button className="primary-button" type="submit" disabled={busy || !selectedOrder}>Confirm and save invoice</button>
            </div>
          </form>
        )}
        {busy && <p role="status">{invoice ? "Saving invoice…" : "Reading PDF…"}</p>}
        {error && <p role="alert">{error}</p>}
      </div>
    </details>
  );
}
