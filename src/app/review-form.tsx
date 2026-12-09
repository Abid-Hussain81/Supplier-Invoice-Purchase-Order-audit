"use client";

import { useActionState, useState } from "react";
import { reviewInvoice } from "./purchase-actions";

export function ReviewForm({ invoiceId }: { invoiceId: string }) {
  const [state, action, pending] = useActionState(reviewInvoice.bind(null, invoiceId), { error: "" });
  const [note, setNote] = useState("");

  return (
    <form action={action} className="review-form">
      <label>Review note <span>(optional)</span>
        <textarea name="note" rows={2} maxLength={500} value={note} onChange={(event) => setNote(event.target.value)} />
      </label>
      <div className="form-actions">
        <button className="primary-button" type="submit" name="decision" value="APPROVED" disabled={pending}>Approve invoice</button>
        <button className="secondary-button" type="submit" name="decision" value="REJECTED" disabled={pending}>Reject invoice</button>
      </div>
      {state.error && <p role="alert">{state.error}</p>}
    </form>
  );
}
