import { route, parseBody } from "@/lib/api";
import { clientIp } from "@/lib/auth";
import { transitionInput, transitionRequest } from "@/lib/services/requests";

export const POST = route<{ id: string }>(null, async (req, user, { id }) => {
  const input = await parseBody(req, transitionInput);
  const r = await transitionRequest(user, id, input, await clientIp());
  return { id: r.id, status: r.status };
});
