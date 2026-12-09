import { internal } from "../../../../../convex/_generated/api";
import { safeFilename } from "../../../../server/invoice-intake";
import { isLocalRequest, localPdfEnabled, runLocalInternal } from "../../../../server/local-workspace";

export async function GET(request: Request) {
  if (!localPdfEnabled() || !isLocalRequest(request)) return new Response(null, { status: 404 });
  const invoiceId = new URL(request.url).searchParams.get("invoice");
  if (!invoiceId) return new Response(null, { status: 404 });
  const source = await runLocalInternal(internal.pdfIntake.sourceFile, { invoiceId });
  if (!source) return new Response(null, { status: 404 });
  const file = await fetch(source.url, { cache: "no-store" });
  if (!file.ok) return new Response(null, { status: 502 });
  return new Response(file.body, { headers: {
    "Content-Type": "application/pdf", "Content-Disposition": `inline; filename="${safeFilename(source.filename)}"`,
    "X-Content-Type-Options": "nosniff", "Cache-Control": "private, no-store", "Content-Security-Policy": "frame-ancestors 'self'",
  } });
}
