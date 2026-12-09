"use client";

import { useActionState, useState } from "react";
import { addPurchase } from "./purchase-actions";

type Field = { name: string; label: string; type?: "number"; min?: number; step?: number };

const fields: Field[] = [
  { name: "supplierName", label: "Supplier name" },
  { name: "sku", label: "SKU" },
  { name: "poNumber", label: "PO number" },
  { name: "receiptNumber", label: "Receipt number" },
  { name: "invoiceNumber", label: "Invoice number" },
  { name: "orderedQuantity", label: "Ordered quantity", type: "number", min: 1 },
  { name: "receivedQuantity", label: "Received quantity", type: "number", min: 0 },
  { name: "billedQuantity", label: "Billed quantity", type: "number", min: 1 },
  { name: "poUnitPrice", label: "PO unit price (USD)", type: "number", min: 0, step: 0.01 },
  { name: "invoiceUnitPrice", label: "Invoice unit price (USD)", type: "number", min: 0, step: 0.01 },
  { name: "tax", label: "Invoice tax (USD)", type: "number", min: 0, step: 0.01 },
];

export function PurchaseForm() {
  const [state, submit, pending] = useActionState(addPurchase, { error: "" });
  const [values, setValues] = useState<Record<string, string>>({ tax: "0" });

  return (
    <details className="entry-form" name="invoice-entry">
      <summary>Add purchase</summary>
      <div className="entry-body">
        <p>Use sample data to create a purchase order, receipt, and invoice for one SKU.</p>
        <form action={submit}>
          <div className="entry-fields">
            {fields.map(({ name, label, type, min, step }) => (
              <label key={name}>
                {label}
                <input
                  name={name}
                  type={type ?? "text"}
                  min={min}
                  max={type ? 1000000 : undefined}
                  maxLength={type ? undefined : 80}
                  step={step}
                  required
                  value={values[name] ?? ""}
                  onChange={(event) => {
                    const value = event.target.value;
                    setValues((previous) => ({ ...previous, [name]: value }));
                  }}
                />
              </label>
            ))}
          </div>
          {state.error && <p role="alert">{state.error}</p>}
          <div className="form-actions">
            <button className="primary-button" type="submit" disabled={pending}>{pending ? "Saving…" : "Save purchase"}</button>
          </div>
        </form>
      </div>
    </details>
  );
}
