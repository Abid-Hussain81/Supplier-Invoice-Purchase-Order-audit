import { fetchQuery } from "convex/nextjs";
import type { FunctionReturnType } from "convex/server";
import Link from "next/link";
import { connection } from "next/server";
import { api } from "../../convex/_generated/api";
import { localPdfEnabled } from "../server/local-workspace";
import { AuditButton } from "./audit-button";
import { DocumentPreview } from "./document-preview";
import { PdfUpload } from "./pdf-upload";
import { PdfInvoiceReview } from "./pdf-invoice-review";
import { PurchaseForm } from "./purchase-form";
import { PurchaseGlossary } from "./purchase-glossary";
import { ReviewForm } from "./review-form";

const dollars = new Intl.NumberFormat("en-US", { style: "currency", currency: "USD" });
const eventLabels: Record<string, string> = {
  SAMPLE_SEEDED: "Sample purchase created",
  DEMO_ENTRY_CREATED: "Purchase entered",
  PDF_INGESTED: "PDF imported",
  AUDIT_AUTO_APPROVED: "Invoice passed matching",
  AUDIT_NEEDS_REVIEW: "Audit flagged discrepancies",
  REVIEW_APPROVED: "Reviewer approved invoice",
  REVIEW_REJECTED: "Reviewer rejected invoice",
  APPROVAL_NOTIFICATION_DELIVERED: "Simulated approval notification recorded",
};

type Purchase = NonNullable<FunctionReturnType<typeof api.purchases.get>>;
type Status = Purchase["invoice"]["status"];

const statusLabels: Record<Status, string> = {
  PENDING: "Pending audit",
  AUTO_APPROVED: "Auto-approved",
  APPROVED: "Approved",
  NEEDS_REVIEW: "Needs review",
  REJECTED: "Rejected",
};

const auditMessages: Record<Status, string> = {
  PENDING: "Compare prices, quantities, and totals and check for duplicate invoices.",
  AUTO_APPROVED: "The invoice passed the matching checks.",
  APPROVED: "Approved after manual review.",
  NEEDS_REVIEW: "Review the findings before deciding whether to approve.",
  REJECTED: "Rejected after manual review.",
};

function StatusLabel({ status }: { status: Status }) {
  return <span className="status" data-status={status}>{statusLabels[status]}</span>;
}

export default async function Home({ searchParams }: {
  searchParams: Promise<{ invoice?: string | string[] }>;
}) {
  await connection();

  if (!process.env.NEXT_PUBLIC_CONVEX_URL) {
    return (
      <main>
        <h1>Supplier Invoice Auditor</h1>
        <p>Start the local backend with <code>npm run backend</code>, then restart Next.js.</p>
      </main>
    );
  }

  const [{ invoice: requestedId }, entries, matches] = await Promise.all([
    searchParams,
    fetchQuery(api.purchases.list),
    fetchQuery(api.purchases.matchOptions),
  ]);
  const selectedId = typeof requestedId === "string" ? requestedId : entries[0]?._id;
  const purchase = selectedId ? await fetchQuery(api.purchases.get, { invoiceId: selectedId }) : null;
  const showPdfTools = localPdfEnabled();

  return (
    <>
      <header className="masthead">
        <div className="masthead-inner">
          <Link href="/" className="brand">
            <span className="brand-mark" aria-hidden="true"><span /></span>
            Supplier Invoice Auditor
          </Link>
          <a href="#invoice-glossary" className="glossary-link">Glossary</a>
        </div>
      </header>

      <main>
        <div className="workspace-heading">
          <div>
            <h1>Invoice workspace</h1>
            <p>Compare supplier invoices with purchase orders and delivery receipts.</p>
          </div>
          <div className="purchase-tools">
            <PdfInvoiceReview key={"pdf-review:" + selectedId} matches={matches} />
            <PurchaseForm key={"manual:" + selectedId} />
            {showPdfTools && <PdfUpload key={"pdf:" + selectedId} />}
          </div>
        </div>

        <dl className="queue-overview" aria-label="Invoice totals by status">
          <div><dt>Total invoices</dt><dd>{entries.length}</dd></div>
          <div><dt>Needs review</dt><dd>{entries.filter(({ status }) => status === "NEEDS_REVIEW").length}</dd></div>
          <div><dt>Approved</dt><dd>{entries.filter(({ status }) => status === "APPROVED" || status === "AUTO_APPROVED").length}</dd></div>
        </dl>

        <div className="workspace">
          <nav className="panel invoice-panel" aria-labelledby="saved-invoices">
            <h2 id="saved-invoices">Saved invoices</h2>
            {entries.length ? (
              <ul className="invoice-list">
                {entries.map((entry) => (
                  <li key={entry._id}>
                    <Link href={"/?invoice=" + encodeURIComponent(entry._id)} prefetch={false}
                      aria-current={entry._id === selectedId ? "page" : undefined}>
                      <strong>{entry.invoiceNumber}</strong>
                      <span className="supplier-name">{entry.supplierName}</span>
                      <StatusLabel status={entry.status} />
                    </Link>
                  </li>
                ))}
              </ul>
            ) : <p>No invoices yet. Add a purchase to create the first one.</p>}
          </nav>
          {purchase ? <PurchaseDetails purchase={purchase} showSource={showPdfTools} /> : (
            <div className="panel empty-invoice">
              <p>{selectedId ? "Invoice not found. Choose a saved invoice." : "Add a purchase to start comparing records."}</p>
            </div>
          )}
        </div>
        <PurchaseGlossary />
      </main>
    </>
  );
}

function PurchaseDetails({ purchase, showSource }: { purchase: Purchase; showSource: boolean }) {
  const { invoice, purchaseOrder, deliveryReceipt, events } = purchase;
  const findings = invoice.auditFindings ?? [];
  const sourceUrl = showSource && invoice.source
    ? "/api/invoices/source?invoice=" + encodeURIComponent(invoice._id)
    : null;

  return (
    <section className="panel purchase-panel" aria-labelledby="purchase-details">
      <header className="purchase-heading">
        <div>
          <h2 id="purchase-details">{invoice.invoiceNumber}</h2>
          <p>{invoice.supplierName} · {invoice.currency}</p>
        </div>
        <StatusLabel status={invoice.status} />
      </header>

      <dl className="records">
        <div>
          <dt>Purchase order</dt>
          <dd>{purchaseOrder?.poNumber ?? (invoice.extractedPoNumber ? invoice.extractedPoNumber + " (unlinked)" : "Missing")}</dd>
        </div>
        <div><dt>Delivery receipt</dt><dd>{deliveryReceipt?.receiptNumber ?? "Missing"}</dd></div>
        <div><dt>Invoice total</dt><dd>{dollars.format(invoice.totalCents / 100)}</dd></div>
      </dl>

      <section className="audit-result" data-status={invoice.status} aria-labelledby="audit-result">
        <div className="audit-result-heading">
          <div>
            <h3 id="audit-result">Audit result</h3>
            <p>{auditMessages[invoice.status]}</p>
          </div>
          {invoice.status === "PENDING" && <AuditButton key={invoice._id} invoiceId={invoice._id} />}
        </div>
        {findings.length > 0 && (
          <ul>{findings.map(({ code, message }) => <li key={code + ":" + message}>{message}</li>)}</ul>
        )}
        {invoice.status === "NEEDS_REVIEW" && <ReviewForm key={invoice._id} invoiceId={invoice._id} />}
        {invoice.review?.note && <p className="review-note"><strong>Review note</strong> {invoice.review.note}</p>}
      </section>

      <div className={sourceUrl ? "source-comparison" : "comparison-sections"}>
        {sourceUrl && (
          <section className="pdf-preview" aria-labelledby="source-document">
            <div className="document-heading">
              <h3 id="source-document">Original invoice</h3>
              <a href={sourceUrl} target="_blank" rel="noreferrer">Open PDF</a>
            </div>
            <DocumentPreview key={sourceUrl} src={sourceUrl} />
          </section>
        )}
        <div className="comparison-details">
          <section aria-labelledby="line-items">
            <h3 id="line-items">Line items</h3>
            <div className="table-scroll">
              <table>
                <thead>
                  <tr>
                    <th scope="col">SKU</th>
                    <th scope="col">Ordered</th>
                    <th scope="col">Received</th>
                    <th scope="col">Billed</th>
                    <th scope="col">PO unit price</th>
                    <th scope="col">Invoice unit price</th>
                  </tr>
                </thead>
                <tbody>
                  {invoice.items.map((item, index) => {
                    const ordered = purchaseOrder?.items.find(({ sku }) => sku === item.sku);
                    const received = deliveryReceipt?.items.find(({ sku }) => sku === item.sku);

                    return (
                      <tr key={item.sku + ":" + index}>
                        <th scope="row">{item.sku}</th>
                        <td data-label="Ordered">{ordered?.quantity ?? "—"}</td>
                        <td data-label="Received">{received?.quantity ?? "—"}</td>
                        <td data-label="Billed">{item.quantity}</td>
                        <td data-label="PO unit price">{ordered ? dollars.format(ordered.unitPriceCents / 100) : "—"}</td>
                        <td data-label="Invoice unit price">{dollars.format(item.unitPriceCents / 100)}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </section>
          <section aria-labelledby="invoice-totals">
            <h3 id="invoice-totals">Invoice totals</h3>
            <dl className="totals">
              <div><dt>Subtotal</dt><dd>{dollars.format(invoice.subtotalCents / 100)}</dd></div>
              <div><dt>Tax</dt><dd>{dollars.format(invoice.taxCents / 100)}</dd></div>
              <div><dt>Total</dt><dd>{dollars.format(invoice.totalCents / 100)}</dd></div>
            </dl>
          </section>
          <details className="audit-history">
            <summary>Audit history</summary>
            <ul>{events.map((event) => <li key={event._id}>{eventLabels[event.action] ?? "Invoice activity"}</li>)}</ul>
          </details>
        </div>
      </div>
    </section>
  );
}
