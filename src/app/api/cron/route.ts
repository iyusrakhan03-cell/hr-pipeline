import { runAutomations } from "@/lib/automations";

// For a real scheduler (e.g. Vercel Cron every 15 minutes) so replies and
// follow-ups are handled even when nobody has the app open.
// Call with header "Authorization: Bearer <CRON_SECRET>".
export async function GET(req: Request) {
  const secret = process.env.CRON_SECRET;
  if (!secret || req.headers.get("authorization") !== `Bearer ${secret}`) {
    return new Response("Unauthorized", { status: 401 });
  }
  const result = await runAutomations({ forceInbox: true });
  return Response.json(result);
}
