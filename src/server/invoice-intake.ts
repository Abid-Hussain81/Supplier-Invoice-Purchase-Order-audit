import { createHash } from "node:crypto";
import { internal } from "../../convex/_generated/api";
import type { Id } from "../../convex/_generated/dataModel";
import { invoicePdfByteLimit } from "../domain/invoice-fields";
import { demoInvoicePdf } from "./demo-invoice";
import { runLocalInternal } from "./local-workspace";
import { readInvoicePdf } from "./pdf-text";

export const pdfLimit = invoicePdfByteLimit;

export class IntakeError extends Error {
  constructor(message: string, readonly status = 400) { super(message); }
}

export function safeFilename(filename: string) {
  const safe = filename.replace(/[^a-z0-9_.-]/gi, "_").slice(0, 96);
  return safe.toLowerCase().endsWith(".pdf") ? safe : "invoice.pdf";
}

export async function ingestPdf(bytes: Uint8Array<ArrayBuffer>, filename: string) {
  validatePdf(bytes);
  const file = Buffer.from(bytes);
  const hash = createHash("sha256").update(file).digest("hex");
  const existing = await runLocalInternal(internal.pdfIntake.existing, { hash });
  if (existing) return existing;

  const isSample = file.equals(Buffer.from(demoInvoicePdf()));
  const data = await parsePdf(bytes.slice());
  const uploadUrl = await runLocalInternal(internal.pdfIntake.uploadUrl, {});
  const upload = await fetch(uploadUrl, {
    method: "POST", headers: { "Content-Type": "application/pdf" }, body: bytes, cache: "no-store",
  });
  if (!upload.ok) throw new IntakeError("The PDF could not be saved. Try again.", 502);
  const { storageId } = await upload.json() as { storageId: Id<"_storage"> };
  try {
    return await runLocalInternal(internal.pdfIntake.save, {
      hash, storageId, filename: safeFilename(filename), isSample, data,
    });
  } catch (error) {
    await runLocalInternal(internal.pdfIntake.discardUpload, { hash, storageId }).catch(() => undefined);
    throw error;
  }
}

function validatePdf(bytes: Uint8Array) {
  if (bytes.byteLength > pdfLimit) throw new IntakeError("Choose a PDF no larger than 4 MB.", 413);
  if (Buffer.from(bytes.subarray(0, 5)).toString("ascii") !== "%PDF-") {
    throw new IntakeError("Upload a valid PDF document.", 415);
  }
}

export async function extractInvoiceFields(bytes: Uint8Array) {
  validatePdf(bytes);
  return parsePdf(bytes);
}

async function parsePdf(bytes: Uint8Array) {
  const parsed = await readInvoicePdf(bytes).catch(() => null);
  if (!parsed?.success) {
    throw new IntakeError("Could not read the required invoice fields. Use a text PDF in the sample layout, up to 10 pages, or enter the invoice manually.", 422);
  }
  return parsed.data;
}

export async function readBody(request: Request, limit: number) {
  if (Number(request.headers.get("Content-Length")) > limit) throw new IntakeError("The upload is too large.", 413);
  const reader = request.body?.getReader();
  if (!reader) throw new IntakeError("Send an invoice PDF.");
  const chunks: Uint8Array[] = [];
  let size = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    size += value.length;
    if (size > limit) {
      await reader.cancel();
      throw new IntakeError("The upload is too large.", 413);
    }
    chunks.push(value);
  }
  return Buffer.concat(chunks, size);
}
