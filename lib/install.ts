import { READY } from "./ready";
import type { LangCode } from "./langs";

/** Installing on a phone, and keeping lessons for when there is no internet. */

type InstallEvent = Event & { prompt: () => Promise<void>; userChoice: Promise<{ outcome: string }> };

let offer: InstallEvent | null = null;
const watchers = new Set<() => void>();
const tell = () => watchers.forEach((w) => w());

export const isInstalled = () =>
  window.matchMedia("(display-mode: standalone)").matches || (navigator as { standalone?: boolean }).standalone === true;

/** iPhones and iPads have no install question. Newer iPads call themselves a Mac, but have touch. */
const isApplePhone = () => /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);

export type InstallWay = "ask" | "steps" | null;
export const installWay = (): InstallWay => (isInstalled() ? null : offer ? "ask" : isApplePhone() ? "steps" : null);

export function watchInstall(done: () => void) {
  watchers.add(done);
  return () => void watchers.delete(done);
}

export function watchOnline(done: () => void) {
  window.addEventListener("online", done);
  window.addEventListener("offline", done);
  return () => {
    window.removeEventListener("online", done);
    window.removeEventListener("offline", done);
  };
}

export async function askInstall() {
  const event = offer;
  if (!event) return;
  await event.prompt();
  await event.userChoice;
  offer = null;
  tell();
}

/** Lessons are a few MB, so they are fetched ahead only on a device where the app is installed. */
export async function keepLessons(lang: LangCode) {
  if (!("serviceWorker" in navigator)) return;
  const worker = (await navigator.serviceWorker.ready).active;
  worker?.postMessage({ lessons: READY.filter((n) => n.lang === lang).map((n) => `/ready/${n.id}.json`) });
}

export function setUpOffline(lang: () => LangCode): () => void {
  const onOffer = (e: Event) => {
    e.preventDefault();
    offer = e as InstallEvent;
    tell();
  };
  const onDone = () => {
    offer = null;
    tell();
    void keepLessons(lang());
  };
  window.addEventListener("beforeinstallprompt", onOffer);
  window.addEventListener("appinstalled", onDone);
  if (process.env.NODE_ENV === "production" && "serviceWorker" in navigator) {
    navigator.serviceWorker.register("/sw.js", { updateViaCache: "none" }).then(
      async () => {
        const worker = (await navigator.serviceWorker.ready).active;
        // The first visit loads its files before the worker is there to see them.
        const loaded = performance.getEntriesByType("resource").map((r) => new URL(r.name));
        worker?.postMessage({ files: ["/", ...new Set(loaded.filter((u) => u.origin === location.origin && u.pathname.startsWith("/_next/static/")).map((u) => u.pathname + u.search))] });
      },
      () => {
        // Private windows can refuse. The app works, only not without internet.
      },
    );
  }
  return () => {
    window.removeEventListener("beforeinstallprompt", onOffer);
    window.removeEventListener("appinstalled", onDone);
  };
}
