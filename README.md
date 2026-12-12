# Supplier Invoice Auditor

Check whether a supplier invoice matches what your business ordered and what the warehouse received. The audit flags discrepancies so you know which invoices need a closer look.

[Open the hosted demo](https://invoice-audit.aabidev.site/)

## Try an invoice audit

1. Open **Upload invoice PDF** and select **Try sample PDF**. The app reads a synthetic invoice and shows the supplier, invoice number, line items, and totals.
2. Review the extracted details and confirm **PO-1001 / GR-1001** under **Purchase order and delivery receipt**.
3. Click **Confirm and save invoice**, then **Run audit**.
4. Review the findings. The invoice bills 12 units at $14.50 each. The order and delivery receipt show 10 units at the agreed price of $12.00 each.
5. Add an optional note and select **Approve invoice** or **Reject invoice**. Open **Audit history** to see the decision.

**Add purchase** is the manual option. It creates a sample purchase order, delivery receipt, and invoice for one SKU.

## Upload another sample invoice

- Download an example using the **sample layout** link. Choose a USD invoice with selectable text in that layout, up to 4 MB and 10 pages.
- Click **Read PDF** and compare the extracted details with your document. Use **Add purchase** if the file is a scan or uses an unsupported layout.
- Choose an existing purchase order and its linked delivery receipt. The app suggests a pair when the supplier and PO number match a single record. Use **Add purchase** to create a new pair in the demo.
- Use synthetic or redacted data. The hosted workspace is shared. It saves the confirmed invoice fields and leaves the original PDF out of shared storage.

A **purchase order** records what was ordered and at what price. A **delivery receipt** records what arrived. A **supplier invoice** records what the supplier is asking to be paid. A **SKU** identifies the same item across the three records.

| Status | Meaning |
| --- | --- |
| Pending audit | The invoice is saved and ready to check. |
| Auto-approved | The invoice passed the matching checks. |
| Needs review | The audit found a discrepancy. |
| Approved or Rejected | A reviewer recorded a decision. |

The demo records decisions and audit history. It does not make payments.

## Run locally

Use Node.js 22.18 or newer. The commands below are for Windows PowerShell. On macOS or Linux, use `npm` in place of `npm.cmd` and `cd` in place of `Set-Location`.

```powershell
git clone https://github.com/Abid-Hussain81/Supplier-Invoice-Purchase-Order-audit.git
Set-Location Supplier-Invoice-Purchase-Order-audit
npm.cmd ci
npm.cmd run backend
```

If Convex offers **Start without an account**, select it to start a local backend. Wait for Convex to write the development configuration and leave that terminal open.

In a second terminal, open the same project directory and run:

```powershell
npm.cmd run seed
npm.cmd run dev -- --hostname 127.0.0.1 --port 3097
```

Open [the local app](http://127.0.0.1:3097/). Seeding creates the order and receipt used by **Try sample PDF**. If port 3097 is occupied, open the running app or choose another port and use the URL Next.js prints.

Run `npm.cmd test` for the automated checks and `npm.cmd run build` to verify a production build.

### Local PDF archive and automation

**Archive PDF locally** is available with a loopback self-hosted Convex instance and the local administration key configured. It saves the original file for preview and runs the audit after import. The optional n8n workflows relay local PDFs and record simulated approval notifications. [Self-hosted Convex](https://github.com/convex/convex-backend/tree/main/self-hosted) · [n8n setup](workflows/n8n/)

## Deploy a demo

Deploy the Convex functions and schema to a separate hosted Convex project and run `samplePurchase:seed` on that deployment. Import this repository in Vercel with the Next.js preset and set `NEXT_PUBLIC_CONVEX_URL` to the hosted Convex URL. After deploying, test **Try sample PDF**, **Run audit**, and **Audit history**. Keep local environment files and self-hosted admin keys on your machine.
