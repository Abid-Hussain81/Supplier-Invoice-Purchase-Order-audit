import { v } from "convex/values";
import { internalMutation, internalQuery } from "./_generated/server.js";

export const pending = internalQuery({
  args: {},
  handler: ({ db }) => db.query("approvalNotifications")
    .withIndex("by_status", (index) => index.eq("status", "PENDING")).take(50),
});

export const recordDelivery = internalMutation({
  args: { eventId: v.string() },
  handler: async ({ db }, { eventId }) => {
    const id = db.normalizeId("approvalNotifications", eventId);
    const event = id ? await db.get(id) : null;
    if (!event) return { found: false, delivered: false };
    if (event.status === "DELIVERED") return { found: true, delivered: false };
    const occurredAt = Date.now();
    await db.patch(event._id, { status: "DELIVERED", deliveredAt: occurredAt });
    await db.insert("auditEvents", { invoiceId: event.invoiceId, actor: "SYSTEM", action: "APPROVAL_NOTIFICATION_DELIVERED", occurredAt });
    return { found: true, delivered: true };
  },
});
