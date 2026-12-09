const terms = [
  ["Supplier", "The business that sells the goods and sends the invoice."],
  ["SKU · Stock Keeping Unit", "A code for a specific product or variant, such as PACK-1002."],
  ["PO · Purchase Order", "The buyer’s record of what was ordered, how many units, and at what agreed price."],
  ["Delivery receipt", "The buyer’s record of what actually arrived. The receipt number identifies that record."],
  ["Invoice", "The supplier’s bill. The invoice number identifies that bill for the supplier."],
  ["Line item", "One row for a product on a document, usually with a SKU and quantity."],
  ["Ordered, received, and billed", "How many units the buyer requested, how many arrived, and how many the supplier charged for."],
  ["Unit price", "The price for one unit. The PO lists the agreed price and the invoice lists the price charged."],
  ["Subtotal, tax, and total", "The line-item charges before tax, the tax amount, and the final amount including tax."],
  ["Three-way match", "Comparing the invoice, purchase order, and delivery receipt before approval."],
  ["Discrepancy", "A difference the auditor finds, such as 10 units billed when 8 arrived."],
  ["Duplicate invoice", "Another bill with the same invoice number for the same supplier."],
  ["Audit status", "Pending means the checks are still to run. Auto-approved means the checks passed. Needs review means a person should check the findings."],
  ["Audit log", "A saved history of events, including when a purchase was entered and what the audit decided."],
];

export function PurchaseGlossary() {
  return (
    <details className="glossary panel">
      <summary>Glossary</summary>
      <dl id="invoice-glossary">
        {terms.map(([term, meaning]) => (
          <div key={term}><dt>{term}</dt><dd>{meaning}</dd></div>
        ))}
      </dl>
    </details>
  );
}
