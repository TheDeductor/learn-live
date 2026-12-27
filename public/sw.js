/*
 * Makes the app open without internet, with every lesson the device has kept.
 * The page and lesson files come from the network first, so an update is never missed.
 * Built files and recorded voices never change under the same name, so those come from the device.
 */
const CACHE = "whiteboard-1";
const FOREVER = /^\/_next\/static\/|^\/ready\/.+\.mp3$|^\/photos\/|^\/api\/photo\/image$/;
const FRESH = /^\/ready\/.+\.json$|^\/(icon|apple-icon|manifest)/;
const SLOW_MS = 4000;

self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", (e) =>
  e.waitUntil(
    caches
      .keys()
      .then((names) => Promise.all(names.filter((n) => n.startsWith("whiteboard-") && n !== CACHE).map((n) => caches.delete(n))))
      .then(() => self.clients.claim()),
  ),
);

const keep = async (request, response) => {
  if (response.ok && response.status === 200) await (await caches.open(CACHE)).put(request, response.clone());
  return response;
};

async function deviceFirst(url) {
  return (await caches.match(url)) ?? keep(url, await fetch(url));
}

async function networkFirst(key, request) {
  const saved = await caches.match(key);
  const live = fetch(request).then((r) => keep(key, r));
  if (!saved) return live;
  live.catch(() => {});
  const slow = new Promise((done) => setTimeout(() => done(saved), SLOW_MS));
  return Promise.race([live.then((r) => (r.ok ? r : saved)), slow]).catch(() => saved);
}

/** Audio players ask for part of a file. Some refuse a whole one in reply. */
async function partOf(response, range) {
  const [, from, to] = range.match(/bytes=(\d+)-(\d*)/) ?? [];
  if (from === undefined || !response.ok) return response;
  const all = await response.arrayBuffer();
  const start = Number(from);
  const end = Math.min(to ? Number(to) : all.byteLength - 1, all.byteLength - 1);
  if (start > end) return new Response(null, { status: 416, headers: { "Content-Range": `bytes */${all.byteLength}` } });
  return new Response(all.slice(start, end + 1), {
    status: 206,
    headers: {
      "Content-Type": response.headers.get("Content-Type") ?? "audio/mpeg",
      "Content-Range": `bytes ${start}-${end}/${all.byteLength}`,
      "Content-Length": String(end - start + 1),
      "Accept-Ranges": "bytes",
    },
  });
}

self.addEventListener("fetch", (e) => {
  const { request } = e;
  const url = new URL(request.url);
  if (request.method !== "GET" || url.origin !== location.origin) return;
  if (request.mode === "navigate") {
    e.respondWith(networkFirst(url.pathname, request));
  } else if (FOREVER.test(url.pathname)) {
    const range = request.headers.get("range");
    e.respondWith(deviceFirst(url.pathname + url.search).then((r) => (range ? partOf(r, range) : r)));
  } else if (FRESH.test(url.pathname)) {
    e.respondWith(networkFirst(url.pathname, request));
  }
});

/** The page sends what to keep: its own files, and the lessons of the student's language. */
self.addEventListener("message", (e) => {
  const { files = [], lessons = [] } = e.data ?? {};
  e.waitUntil(
    (async () => {
      const cache = await caches.open(CACHE);
      const add = async (path) => {
        if (!(await cache.match(path))) await cache.add(path).catch(() => {});
      };
      for (const path of files) await add(path);
      for (const path of lessons) {
        await add(path);
        const lesson = await (await cache.match(path))?.json().catch(() => null);
        // One at a time, so a slow connection stays usable.
        for (const clip of Object.values(lesson?.clips ?? {})) await add(clip);
      }
    })(),
  );
});
