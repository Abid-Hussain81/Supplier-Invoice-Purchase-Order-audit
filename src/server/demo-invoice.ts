import type { InvoiceFields } from "../domain/invoice-fields.ts";

export const demoInvoice = {
  supplierName: "Harbor Demo Supplies",
  invoiceNumber: "INV-PDF-1001",
  poNumber: "PO-PDF-1001",
  currency: "USD" as const,
  items: [{ sku: "PACK-PDF", quantity: 10, unitPriceCents: 1450 }],
  subtotalCents: 14500,
  taxCents: 1200,
  totalCents: 15700,
  warnings: [],
};

export function demoInvoicePdf(invoice: InvoiceFields = demoInvoice) {
  const usd = (cents: number) => `$${(cents / 100).toFixed(2)}`;
  const lines = [
    "SYNTHETIC SUPPLIER INVOICE", `Supplier: ${invoice.supplierName}`,
    `Invoice: ${invoice.invoiceNumber}`, `PO: ${invoice.poNumber}`, "Currency: USD",
    "SKU          Qty       Unit price       Line total",
    ...invoice.items.map(({ sku, quantity, unitPriceCents }) =>
      `${sku}     ${quantity}     ${usd(unitPriceCents)}     ${usd(quantity * unitPriceCents)}`),
    `Subtotal: ${usd(invoice.subtotalCents)}`, `Tax: ${usd(invoice.taxCents)}`, `Total: ${usd(invoice.totalCents)}`,
  ];
  const content = `BT /F1 13 Tf 50 760 Td 24 TL\n${lines.map((line, index) => {
    const escaped = line.replace(/[\\()]/g, "\\$&");
    return `${index ? "T* " : ""}(${escaped}) Tj`;
  }).join("\n")}\nET\n`;
  const objects = [
    "<< /Type /Catalog /Pages 2 0 R >>",
    "<< /Type /Pages /Kids [3 0 R] /Count 1 >>",
    "<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Resources << /Font << /F1 4 0 R >> >> /Contents 5 0 R >>",
    "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>",
    `<< /Length ${content.length} >>\nstream\n${content}endstream`,
  ];
  let pdf = "%PDF-1.4\n";
  const offsets = objects.map((object, index) => {
    const offset = pdf.length;
    pdf += `${index + 1} 0 obj\n${object}\nendobj\n`;
    return `${String(offset).padStart(10, "0")} 00000 n \n`;
  });
  const xref = pdf.length;
  pdf += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n${offsets.join("")}trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF\n`;
  return new TextEncoder().encode(pdf);
}
