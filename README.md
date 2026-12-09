# Supplier-Invoice-Purchase-Order-audit

An accounts payable portfolio project that checks whether a supplier invoice matches what a business ordered and what its warehouse received. It follows Project 1 on pages 1–3 of the local *Production AI Engineering Blueprints* PDF.

**Status** — Repository scaffold and learning roadmap. The application is planned.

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
| 1. Model the records | Initialize Next.js and Convex. Define purchase orders, receipts, invoices, and audit events. Seed five POs and receipts with synthetic data. | Find each invoice’s PO and receipt by reference and explain which fields belong to each record. |
| 2. Write the matching rules | Use fixture JSON to build pure TypeScript checks. Cover clean matches, overcharges, quantity mismatches, and duplicates. | Each fixture returns the expected decision and specific reasons without an AI call. |
| 3. Extract and ingest a PDF | Add a manual upload route, store the original, extract fields into the schema, and log processing latency. | A readable PDF produces validated fields. An unreadable or ambiguous PDF reaches the review queue. |
| 4. Build the review dashboard | Show the source PDF beside the invoice, PO, and receipt differences. Add review actions, summary metrics, and a one-click synthetic demo. | A reviewer can trace each discrepancy back to the source and see the final decision in the audit log. |
| 5. Automate ingestion and notifications | Connect n8n and add replay-safe ingestion and a simulated accounting or Slack notification. | Replaying the same event preserves a single invoice and a single notification. |
| 6. Deploy and verify the demo | Exercise edge cases, document the architecture, and deploy the synthetic demo. | Verify the full flow from upload or simulation to decision, review, and audit log. |

The blueprint lists three clean invoices and three exception cases, despite saying five sample PDFs. Use six fixture cases, with the duplicate case reusing a previously processed invoice.
