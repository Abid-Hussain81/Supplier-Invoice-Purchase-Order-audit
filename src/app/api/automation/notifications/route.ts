import { internal } from "../../../../../convex/_generated/api";
import { isAutomation, localPdfEnabled, runLocalInternal } from "../../../../server/local-workspace";

function authorized(request: Request) {
  return localPdfEnabled() && isAutomation(request);
}

export async function GET(request: Request) {
  if (!authorized(request)) return Response.json({ error: "Unauthorized." }, { status: 401 });
  return Response.json({ events: await runLocalInternal(internal.notifications.pending, {}) });
}

export async function POST(request: Request) {
  if (!authorized(request)) return Response.json({ error: "Unauthorized." }, { status: 401 });
  const data: unknown = await request.json().catch(() => null);
  if (!data || typeof data !== "object" || !("eventId" in data) || typeof data.eventId !== "string") {
    return Response.json({ error: "Missing event ID." }, { status: 400 });
  }
  const result = await runLocalInternal(internal.notifications.recordDelivery, { eventId: data.eventId });
  return Response.json(result, { status: result.found ? 200 : 404 });
}
