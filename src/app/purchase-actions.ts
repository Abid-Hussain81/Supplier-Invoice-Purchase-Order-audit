"use server";

import { fetchMutation } from "convex/nextjs";
import { ConvexError } from "convex/values";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { api } from "../../convex/_generated/api";
import type { Id } from "../../convex/_generated/dataModel";
import type { InvoiceFields } from "../domain/invoice-fields";

function readText(form: FormData, key: string) {
  const value = form.get(key);
  return typeof value === "string" ? value.trim() : "";
}

function toCents(value: string) {
  if (!/^(?:\d{1,7}(?:\.\d{0,2})?|\.\d{1,2})$/.test(value)) {
    return NaN;
  }
  const [dollars, cents = ""] = value.split(".");
  return Number(dollars) * 100 + Number(cents.padEnd(2, "0"));
}

export async function addPurchase(_previous: { error: string }, form: FormData) {
  const poUnitPriceCents = toCents(readText(form, "poUnitPrice"));
  const invoiceUnitPriceCents = toCents(readText(form, "invoiceUnitPrice"));
  const taxCents = toCents(readText(form, "tax"));
  if ([poUnitPriceCents, invoiceUnitPriceCents, taxCents].some(Number.isNaN)) {
    return { error: "Enter dollar amounts with up to two decimal places, such as 12.50." };
  }

  const ordered = readText(form, "orderedQuantity");
  const received = readText(form, "receivedQuantity");
  const billed = readText(form, "billedQuantity");
  if (![ordered, received, billed].every((value) => /^\d{1,7}$/.test(value))) {
    return { error: "Enter whole numbers for all three quantities." };
  }

  let invoiceId: Id<"invoices">;
  try {
    ({ invoiceId } = await fetchMutation(api.purchases.create, { purchase: {
      supplierName: readText(form, "supplierName"),
      poNumber: readText(form, "poNumber"),
      receiptNumber: readText(form, "receiptNumber"),
      invoiceNumber: readText(form, "invoiceNumber"),
      sku: readText(form, "sku"),
      orderedQuantity: Number(ordered),
      receivedQuantity: Number(received),
      billedQuantity: Number(billed),
      poUnitPriceCents,
      invoiceUnitPriceCents,
      taxCents,
    } }));
  } catch (error) {
    return { error: error instanceof ConvexError && typeof error.data === "string"
      ? error.data
      : "Could not save the entry. Check that the local backend is running and try again." };
  }

  redirect(`/?invoice=${encodeURIComponent(invoiceId)}`);
}

export async function confirmPdfInvoice(purchaseOrderId: Id<"purchaseOrders">, data: InvoiceFields) {
  try {
    return await fetchMutation(api.purchases.saveExtractedInvoice, { purchaseOrderId, data });
  } catch (error) {
    return { error: error instanceof ConvexError && typeof error.data === "string"
      ? error.data : "The invoice could not be saved. Try again." };
  }
}

export async function runAudit(invoiceId: string, _previous: { error: string }) {
  try {
    await fetchMutation(api.purchases.audit, { invoiceId });
  } catch (error) {
    return { error: error instanceof ConvexError && typeof error.data === "string"
      ? error.data
      : "Could not run the audit. Check the local backend and try again." };
  }

  revalidatePath("/");
  redirect(`/?invoice=${encodeURIComponent(invoiceId)}`);
}

export async function reviewInvoice(invoiceId: string, _previous: { error: string }, form: FormData) {
  const decision = form.get("decision");
  if (decision !== "APPROVED" && decision !== "REJECTED") return { error: "Choose an approval decision." };
  try {
    await fetchMutation(api.purchases.review, { invoiceId, decision, note: readText(form, "note") });
  } catch (error) {
    return { error: error instanceof ConvexError && typeof error.data === "string"
      ? error.data : "The review decision could not be saved. Try again." };
  }
  revalidatePath("/");
  redirect(`/?invoice=${encodeURIComponent(invoiceId)}`);
}
