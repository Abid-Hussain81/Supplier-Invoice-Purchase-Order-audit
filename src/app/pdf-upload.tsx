"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";

export function PdfUpload() {
  const router = useRouter();
  const [file, setFile] = useState<File | null>(null);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");

  async function upload(sample = false) {
    if (!sample && !file) return;
    setPending(true);
    setError("");
    try {
      const body = sample ? await fetch("/api/invoices/sample").then((result) => result.blob()) : file;
      const response = await fetch("/api/invoices/ingest", { method: "POST", body, headers: {
        "Content-Type": "application/pdf", "X-Invoice-Filename": sample ? "sample-invoice.pdf" : (file?.name.replace(/[^a-z0-9_.-]/gi, "_") ?? "invoice.pdf"),
      } });
      const result = await response.json();
      if (!response.ok) {
        setError(result.error ?? "The PDF could not be imported.");
        return;
      }
      router.push(`/?invoice=${encodeURIComponent(result.invoiceId)}`);
      router.refresh();
    } catch {
      setError("The PDF could not be imported. Check the local backend and try again.");
    } finally {
      setPending(false);
    }
  }

  return (
    <details className="entry-form pdf-upload" name="invoice-entry">
      <summary>Archive PDF locally</summary>
      <div className="entry-body">
        <p>Use a text PDF in the <a href="/api/invoices/sample">sample layout</a>, up to 4 MB. The audit runs after import.</p>
        <form onSubmit={(event) => { event.preventDefault(); void upload(); }}>
          <label>Invoice PDF
            <input type="file" accept="application/pdf,.pdf" onChange={(event) => setFile(event.target.files?.[0] ?? null)} />
          </label>
          <div className="form-actions">
            <button type="submit" className="primary-button" disabled={pending || !file}>{pending ? "Importing…" : "Import PDF"}</button>
            <button type="button" className="secondary-button" disabled={pending} onClick={() => void upload(true)}>Try sample PDF</button>
          </div>
        </form>
        {error && <p role="alert">{error}</p>}
      </div>
    </details>
  );
}
