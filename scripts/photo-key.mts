/**
 * Registers this app with Openverse, so that photo searches are not held to the anonymous limit.
 *   npx tsx scripts/photo-key.mts "A unique app name" you@example.com
 * The key goes straight into .env.local and is never printed. Then click the link that Openverse sends by email.
 */
import { appendFileSync, existsSync, readFileSync } from "node:fs";

const [name, email] = process.argv.slice(2);
if (!name || !/^\S+@\S+\.\S+$/.test(email ?? "")) {
  console.log('Use: npx tsx scripts/photo-key.mts "A unique app name" you@example.com');
  process.exit(1);
}
const old = existsSync(".env.local") ? readFileSync(".env.local", "utf8") : "";
if (/^OPENVERSE_CLIENT_ID=\S/m.test(old)) {
  console.log("There is already an Openverse key in .env.local.");
  process.exit(0);
}
const res = await fetch("https://api.openverse.org/v1/auth_tokens/register/", {
  method: "POST",
  headers: { "Content-Type": "application/json" },
  body: JSON.stringify({ name, email, description: "Finds openly licensed photos for school lessons on a digital whiteboard, and shows the credit with each." }),
});
const made = (await res.json().catch(() => ({}))) as { client_id?: string; client_secret?: string };
if (!res.ok || !made.client_id || !made.client_secret) {
  console.log(`Openverse said no (${res.status}): ${JSON.stringify(made).slice(0, 300)}`);
  process.exit(1);
}
appendFileSync(".env.local", `${old && !old.endsWith("\n") ? "\n" : ""}OPENVERSE_CLIENT_ID=${made.client_id}\nOPENVERSE_CLIENT_SECRET=${made.client_secret}\n`);
console.log("The key is saved in .env.local. Now open the email from Openverse and click its link.");
