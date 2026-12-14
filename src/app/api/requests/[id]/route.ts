import { route, parseBody } from "@/lib/api";
import { clientIp } from "@/lib/auth";
import { requestInput, updateRequest } from "@/lib/services/requests";

export const PATCH = route<{ id: string }>(null, async (req, user, { id }) => {
  const input = await parseBody(req, requestInput);
  const r = await updateRequest(user, id, input, await clientIp());
  return { id: r.id };
});
