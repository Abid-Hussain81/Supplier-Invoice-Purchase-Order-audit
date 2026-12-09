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

export function demoInvoicePdf() {
  const lines = [
    "SYNTHETIC SUPPLIER INVOICE", `Supplier: ${demoInvoice.supplierName}`,
    `Invoice: ${demoInvoice.invoiceNumber}`, `PO: ${demoInvoice.poNumber}`, "Currency: USD",
    "SKU          Qty       Unit price       Line total", "PACK-PDF     10        $14.50           $145.00",
    "Subtotal: $145.00", "Tax: $12.00", "Total: $157.00",
  ];
  const content = `BT /F1 13 Tf 50 760 Td 24 TL\n${lines.map((line, index) => `${index ? "T* " : ""}(${line}) Tj`).join("\n")}\nET\n`;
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
