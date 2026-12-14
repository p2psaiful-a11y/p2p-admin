import { route } from "@/lib/api";
import { globalSearch } from "@/lib/services/search";

export const GET = route(null, async (req, user) => {
  const q = new URL(req.url).searchParams.get("q")?.trim() ?? "";
  return globalSearch(user, q, 5);
});
