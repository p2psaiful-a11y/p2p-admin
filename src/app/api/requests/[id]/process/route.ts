import { route, parseBody } from "@/lib/api";
import { clientIp } from "@/lib/auth";
import { processInput, processRequest } from "@/lib/services/requests";

export const POST = route<{ id: string }>("request.process", async (req, user, { id }) => {
  const input = await parseBody(req, processInput);
  await processRequest(user, id, input, await clientIp());
  return { ok: true };
});
