import { ingestPdf, IntakeError, pdfLimit, readBody } from "../../../../server/invoice-intake";
import { isAutomation, isLocalBrowser, localPdfEnabled } from "../../../../server/local-workspace";

export async function POST(request: Request) {
  if (!localPdfEnabled()) return Response.json({ error: "PDF intake is available in the local workspace." }, { status: 404 });
  const automated = isAutomation(request);
  if (!automated && !isLocalBrowser(request)) return Response.json({ error: "Unauthorized." }, { status: 401 });

  try {
    const contentType = request.headers.get("Content-Type")?.split(";")[0];
    if (contentType === "application/pdf") {
      const bytes = await readBody(request, pdfLimit);
      const filename = request.headers.get("X-Invoice-Filename") ?? "invoice.pdf";
      return Response.json(await ingestPdf(new Uint8Array(bytes), filename));
    }
    if (automated && contentType === "application/json") {
      const raw = await readBody(request, Math.ceil(pdfLimit / 3) * 4 + 1024);
      const data: unknown = JSON.parse(raw.toString("utf8"));
      if (!data || typeof data !== "object" || !("pdfBase64" in data) || typeof data.pdfBase64 !== "string") {
        throw new IntakeError("Provide a base64-encoded PDF in pdfBase64.");
      }
      const bytes = Buffer.from(data.pdfBase64, "base64");
      if (bytes.toString("base64") !== data.pdfBase64) throw new IntakeError("Provide valid base64 in pdfBase64.");
      const filename = "filename" in data && typeof data.filename === "string" ? data.filename : "invoice.pdf";
      return Response.json(await ingestPdf(new Uint8Array(bytes), filename));
    }
    return Response.json({ error: "Send an application/pdf request." }, { status: 415 });
  } catch (error) {
    if (error instanceof IntakeError) return Response.json({ error: error.message }, { status: error.status });
    if (error instanceof SyntaxError) return Response.json({ error: "Invalid JSON body." }, { status: 400 });
    return Response.json({ error: "Invoice intake failed. Check the local backend and try again." }, { status: 502 });
  }
}
