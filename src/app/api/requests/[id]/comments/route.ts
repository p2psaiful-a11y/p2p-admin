import { z } from "zod";
import { route, parseBody } from "@/lib/api";
import { prisma } from "@/lib/db";
import { getVisibleRequest } from "@/lib/services/requests";
import { notifyUsers, notifyRoles } from "@/lib/notify";
import { can } from "@/lib/permissions";

const schema = z.object({ body: z.string().trim().min(1, "Write a comment").max(3000) });

export const POST = route<{ id: string }>(null, async (req, user, { id }) => {
  const { body } = await parseBody(req, schema);
  const r = await getVisibleRequest(user, id);
  const c = await prisma.requestComment.create({ data: { requestId: id, authorId: user.id, body } });
  const n = { type: "COMMENT", title: `New comment on ${r.trackingId}`, message: `${user.name}: ${body.slice(0, 140)}`, link: `/requests/${id}` };
  if (can(user, "request.review")) {
    await notifyUsers([r.requesterId, r.assignedToId].filter((x): x is string => !!x && x !== user.id), n);
  } else {
    await notifyRoles(["ADMIN", "MANAGER"], n, user.id);
  }
  return c;
});
