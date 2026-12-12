import { randomUUID } from "node:crypto";
import { demoInvoicePdf } from "../../../../server/demo-invoice";
import { extractInvoiceFields, IntakeError, pdfLimit, readBody } from "../../../../server/invoice-intake";

const uncached = { "Cache-Control": "no-store" };

export function GET() {
  const invoiceNumber = `INV-DEMO-${randomUUID().slice(0, 8).toUpperCase()}`;
  const pdf = demoInvoicePdf({
    supplierName: "Northstar Packaging (demo)", invoiceNumber, poNumber: "PO-1001", currency: "USD",
    items: [{ sku: "SKU-1001", quantity: 12, unitPriceCents: 1450 }],
    subtotalCents: 17400, taxCents: 0, totalCents: 17400, warnings: [],
  });
  return new Response(pdf, { headers: {
    ...uncached, "Content-Type": "application/pdf", "X-Content-Type-Options": "nosniff",
    "Content-Disposition": 'attachment; filename="sample-invoice.pdf"',
  } });
}

export async function POST(request: Request) {
  if (request.headers.get("Content-Type")?.split(";")[0] !== "application/pdf") {
    return Response.json({ error: "Choose a PDF file." }, { status: 415, headers: uncached });
  }
  try {
    const bytes = await readBody(request, pdfLimit);
    const data = await extractInvoiceFields(new Uint8Array(bytes));
    return Response.json({ data }, { headers: uncached });
  } catch (error) {
    const status = error instanceof IntakeError ? error.status : 500;
    const message = error instanceof IntakeError ? error.message : "The PDF could not be read. Try again.";
    return Response.json({ error: message }, { status, headers: uncached });
  }
}
