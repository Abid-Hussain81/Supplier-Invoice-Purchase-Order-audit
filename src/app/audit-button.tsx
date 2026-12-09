"use client";

import { useActionState } from "react";
import { runAudit } from "./purchase-actions";

export function AuditButton({ invoiceId }: { invoiceId: string }) {
  const [state, action, pending] = useActionState(runAudit.bind(null, invoiceId), { error: "" });

  return (
    <form action={action} className="audit-action">
      <button className="primary-button" type="submit" disabled={pending}>
        {pending ? "Checking…" : "Run audit"}
      </button>
      {state.error && <p role="alert">{state.error}</p>}
    </form>
  );
}
