import { route, parseBody } from "@/lib/api";
import { clientIp } from "@/lib/auth";
import { createRequest, requestInput } from "@/lib/services/requests";

export const POST = route("request.create", async (req, user) => {
  const input = await parseBody(req, requestInput);
  const r = await createRequest(user, input, await clientIp());
  return { id: r.id, trackingId: r.trackingId };
});
