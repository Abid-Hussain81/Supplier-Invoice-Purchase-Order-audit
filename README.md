# Supplier-Invoice-Purchase-Order-audit

An accounts payable portfolio project that checks whether a supplier invoice matches what a business ordered and what its warehouse received. It follows Project 1 on pages 1–3 of the local *Production AI Engineering Blueprints* PDF.

**Status** — The local demo supports manual entry, text PDF intake, three-way auditing, reviewer decisions, and simulated approval notifications through n8n.

## Run the sample purchase

Use Node.js 22.18 or later and install dependencies with `npm ci`. For a new workspace, choose **Start without an account** when the Convex CLI prompts for a deployment.

1. Run `npm run backend` in one terminal and leave it running. Convex syncs the schema and writes the development URL to `.env.local`.
2. In another terminal, run `npm run seed`, then `npm run dev -- --hostname 127.0.0.1 --port 3097`. Open [the local demo](http://127.0.0.1:3097/).
3. Open **Add purchase**, enter sample details for one SKU in USD, and choose **Save purchase**. Select an invoice under **Saved invoices** to read its purchase order, receipt, line item, and totals. The seeded invoice is optional when using the form.
4. Run `npm test` to verify seeding, manual creation, and linked reads against Convex’s in-memory test backend. It also checks that invalid quantities and duplicate invoices are rejected. The test runs independently of the local Convex service.

## Run an audit

Select a **Pending audit** invoice and choose **Run audit**. The check compares the billed quantities with the delivery receipt, checks that billing stays within the ordered quantities, compares agreed and billed SKU prices, and recalculates the subtotal and total. It also checks supplier, currency, and duplicate invoice numbers for that supplier. The unit-price tolerance is one cent per unit.

The app saves either **Auto-approved** or **Needs review** along with its findings. The same Convex transaction records an audit event. Open **Glossary** on the page for the document, item, and status definitions.

- [`src/domain/reconcile.ts`](src/domain/reconcile.ts) contains the matching rules. It takes plain records and returns a decision and reasons without reading a database.
- [`convex/purchases.ts`](convex/purchases.ts) reads the saved records, calls the matching rules, and persists the decision and audit event together.

## Upload and review a PDF

1. Run the app against the local, self-hosted Convex instance. Open **Upload invoice PDF** and click **Try sample PDF**. The app reads text from the actual PDF and uses the printed invoice fields. The sample prepares a matching order and warehouse receipt with intentional price and quantity differences.
2. In the selected invoice, open the source PDF beside the audit findings. Enter an optional review note, then choose **Approve invoice** or **Reject invoice**. The decision is recorded in the audit log, and an approval creates one pending notification event.
3. Use the [n8n workflows](workflows/n8n/) to relay a PDF or dispatch a simulated approval notification. Replaying identical PDF bytes opens the existing invoice, and processing the same notification event twice keeps one delivery record.

The local parser accepts USD, text-based PDFs in the sample layout. It limits uploads to 4 MB and ten pages. Scans and other layouts can use manual entry. File uploads and PDF previews are enabled only with loopback self-hosted Convex. No invoice content is sent to a cloud model.

## Publish the synthetic demo

Use a separate hosted Convex project and a Vercel preview. Deploy the Convex functions to the hosted project, seed synthetic records, and give Vercel only that project’s `NEXT_PUBLIC_CONVEX_URL`. Deploy the Next.js app as a preview and verify that it displays the saved invoices and supports review. Keep the local `.env.local`, private PDF storage, and automation credentials out of the preview project. The hosted preview uses manual synthetic entries.

If Windows blocks the native Convex executable, the same app can use [self-hosted Convex in Docker](https://github.com/convex/convex-backend/tree/main/self-hosted). Set `NEXT_PUBLIC_CONVEX_URL` in `.env.local` to the backend URL alongside the two CLI settings from the self-hosting guide.

## Step 1 engineering notes

- [`convex/schema.ts`](convex/schema.ts) defines four tables. The invoice and receipt each store the purchase order’s Convex ID, while the SKU identifies the same item across all three documents.
- [`convex/samplePurchase.ts`](convex/samplePurchase.ts) creates the three records and an audit event in one transaction. It checks an indexed demo key before inserting, so rerunning the seed reuses the same records.
- [`convex/purchases.ts`](convex/purchases.ts) serves the demo entry form and invoice list. It saves the linked documents together and calculates totals from the invoice quantity, unit price, and tax. [`src/app/page.tsx`](src/app/page.tsx) reads them back and formats `13200` cents as `$132.00`.

## What the auditor checks

| Record | What it tells us |
| --- | --- |
| Supplier invoice | The supplier, invoice number, SKUs, quantities billed, unit prices, tax, and total |
| Purchase order (PO) | The supplier, currency, SKUs, quantities ordered, and agreed prices |
| Delivery receipt | The SKUs and quantities the warehouse received against the PO |

For example, if a PO orders 10 units at $12.00 and the warehouse receives 8, an invoice billing 10 units at $14.50 should enter the review queue with both a quantity mismatch and a price discrepancy.

## Planned workflow

1. Receive a supplier PDF through a manual upload. Add n8n email ingestion later.
2. Extract fields with a multimodal model and validate the result against a Zod schema.
3. Compare the extracted invoice with the PO and delivery receipt in TypeScript. Check for duplicate supplier invoice numbers, missing records, SKU and currency mismatches, price differences, quantity discrepancies, and invalid totals. Represent money in integer minor units for comparisons.
4. Mark an invoice `AUTO_APPROVED` after all required checks pass. Route ambiguous extraction and discrepancies to `NEEDS_REVIEW`, where a reviewer can inspect the original PDF and approve or reject the invoice.
5. Record decisions in an audit log. Use idempotency keys for ingestion and simulated approval notifications so retries do not create duplicates.

The model extracts fields. TypeScript determines the match outcome. For the first demo, assume one PO and one receipt per invoice and use synthetic documents and simulated accounting notifications.

## Repository structure

| Path | Purpose |
| --- | --- |
| [`src/app/`](src/app/) | Next.js upload, API routes, and reviewer dashboard |
| [`src/domain/`](src/domain/) | TypeScript types and pure three-way reconciliation rules |
| [`src/server/`](src/server/) | PDF extraction, ingestion orchestration, and server-only integrations |
| [`convex/`](convex/) | Database schema, file storage, audit events, and seed data |
| [`fixtures/`](fixtures/) | Synthetic invoices and their expected outcomes |
| [`workflows/n8n/`](workflows/n8n/) | Ingestion and notification workflow exports |
| [`tests/`](tests/) | Matching, extraction, and replay verification |

Planned stack — Next.js App Router, TypeScript, Tailwind CSS, shadcn/ui, Convex, Vercel AI SDK, Zod, Gemini, and n8n. The scaffold chooses Convex for database and PDF storage.

## Build and learn in steps

| Step | Build | Check before moving on |
| --- | --- | --- |
| 1. Model the records | Initialize Next.js and Convex. Define purchase orders, receipts, invoices, and audit events. Seed one complete synthetic purchase. | Load `INV-1001` with its purchase order and delivery receipt and explain which fields belong to each record. |
| 2. Write the matching rules | Expand the synthetic data and use fixture JSON to build pure TypeScript checks. Cover clean matches, overcharges, quantity mismatches, and duplicates. | Each fixture returns the expected decision and specific reasons without an AI call. |
| 3. Extract and ingest a PDF | Add a manual upload route, store the original, extract fields into the schema, and log processing latency. | A readable PDF produces validated fields. An unreadable or ambiguous PDF reaches the review queue. |
| 4. Build the review dashboard | Show the source PDF beside the invoice, PO, and receipt differences. Add review actions, summary metrics, and a one-click synthetic demo. | A reviewer can trace each discrepancy back to the source and see the final decision in the audit log. |
| 5. Automate ingestion and notifications | Connect n8n and add replay-safe ingestion and a simulated accounting or Slack notification. | Replaying the same event preserves a single invoice and a single notification. |
| 6. Deploy and verify the demo | Exercise edge cases, document the architecture, and deploy the synthetic demo. | Verify the full flow from upload or simulation to decision, review, and audit log. |

The blueprint lists three clean invoices and three exception cases, despite saying five sample PDFs. Use six fixture cases, with the duplicate case reusing a previously processed invoice.
