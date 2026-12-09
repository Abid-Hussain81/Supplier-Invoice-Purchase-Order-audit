import { demoInvoicePdf } from "../../../../server/demo-invoice";

export function GET() {
  return new Response(demoInvoicePdf(), { headers: {
    "Content-Type": "application/pdf",
    "Content-Disposition": 'attachment; filename="sample-invoice.pdf"',
    "X-Content-Type-Options": "nosniff",
  } });
}
