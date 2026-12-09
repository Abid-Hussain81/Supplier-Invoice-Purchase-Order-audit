import { timingSafeEqual } from "node:crypto";
import { getFunctionName, type FunctionArgs, type FunctionReference, type FunctionReturnType } from "convex/server";
import { convexToJson, jsonToConvex, type JSONValue } from "convex/values";

function isLoopback(url: URL) {
  return ["localhost", "127.0.0.1", "[::1]"].includes(url.hostname);
}

function localConnection() {
  const url = process.env.CONVEX_SELF_HOSTED_URL;
  const key = process.env.CONVEX_SELF_HOSTED_ADMIN_KEY;
  const appUrl = process.env.NEXT_PUBLIC_CONVEX_URL;
  if (!url || !key || !appUrl || process.env.VERCEL) return null;
  const origin = new URL(url).origin;
  return isLoopback(new URL(origin)) && origin === new URL(appUrl).origin ? { origin, key } : null;
}

export function localPdfEnabled() {
  return Boolean(localConnection());
}

export function isLocalBrowser(request: Request) {
  const host = request.headers.get("Host");
  const origin = request.headers.get("Origin");
  if (!host || !origin) return false;
  try {
    const browser = new URL(origin);
    return isLoopback(browser) && browser.host === host;
  } catch {
    return false;
  }
}

export function isLocalRequest(request: Request) {
  const host = request.headers.get("Host");
  if (!host) return false;
  try {
    return isLoopback(new URL(`http://${host}`));
  } catch {
    return false;
  }
}

export function isAutomation(request: Request) {
  const token = process.env.INVOICE_AUTOMATION_TOKEN;
  if (!token) return false;
  const expected = Buffer.from(`Bearer ${token}`);
  const received = Buffer.from(request.headers.get("Authorization") ?? "");
  return received.length === expected.length && timingSafeEqual(received, expected);
}

export async function runLocalInternal<Ref extends FunctionReference<"query" | "mutation", "internal">>(
  ref: Ref,
  args: FunctionArgs<Ref>,
): Promise<FunctionReturnType<Ref>> {
  const connection = localConnection();
  if (!connection) throw new Error("The local Convex workspace is unavailable.");
  const response = await fetch(`${connection.origin}/api/function`, {
    method: "POST",
    headers: { "Content-Type": "application/json", Authorization: `Convex ${connection.key}` },
    body: JSON.stringify({ path: getFunctionName(ref), format: "convex_encoded_json", args: convexToJson(args) }),
    cache: "no-store",
  });
  const result = await response.json() as { status: string; value?: JSONValue };
  if (!response.ok || result.status !== "success" || result.value === undefined) {
    throw new Error("The local Convex operation failed.");
  }
  return jsonToConvex(result.value) as FunctionReturnType<Ref>;
}
