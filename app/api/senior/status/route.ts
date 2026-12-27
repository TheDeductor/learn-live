import { connection } from "next/server";
import { isSeniorModeEnabled } from "@/lib/senior/flag";

/** Reports whether Senior Mode (SENIOR_MODE=1) is enabled on this server. */
export async function GET() {
  await connection();
  return Response.json(
    { enabled: isSeniorModeEnabled() },
    { headers: { "Cache-Control": "no-store" } },
  );
}
