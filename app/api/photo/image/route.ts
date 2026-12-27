import { checkRateLimit } from "@/lib/guard";
import { photoHostAllowed } from "@/lib/pinned";
import { fetchPicture } from "@/lib/photoSearch";

/** Passes on a picture from one of the open libraries, so the student's browser never calls them. */
export async function GET(req: Request) {
  const limited = checkRateLimit(req, "picture", { max: 120 });
  if (limited) return limited;
  const address = new URL(req.url).searchParams.get("u") ?? "";
  if (!photoHostAllowed(address)) return new Response("Not a picture library.", { status: 400 });
  const picture = await fetchPicture(address, 9_000);
  if (!picture) return new Response("The picture did not load.", { status: 502 });
  return new Response(picture.body, {
    headers: {
      "Content-Type": picture.type,
      "Cache-Control": "public, max-age=604800, s-maxage=2592000, immutable",
      "Content-Security-Policy": "default-src 'none'",
      "X-Content-Type-Options": "nosniff",
    },
  });
}
