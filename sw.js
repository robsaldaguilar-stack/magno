/*
 * MAGNO service worker (web build only).
 *
 * This file is a template: pwa/plugin.ts fills in VERSION, BUILT and PRECACHE after each
 * `npm run build:web` and writes the result to dist-web/sw.js.
 *
 * What it does: keeps a copy of the app itself (never of the journal, which lives in the
 * page's own storage) so MAGNO opens with no connection.
 *
 * The one rule: a running session is never interrupted. A new version is downloaded into its
 * own cache and waits; it takes over only when every MAGNO window has been closed, so the code
 * can never change underneath someone who is in the middle of an entry. That is why there is
 * no skipWaiting() here and why the page never reloads itself.
 *
 * Three more rules, each learned from how static hosts behave:
 *  - Every downloaded file is checked against the sha256 built into this file. A CDN may hand
 *    out this sw.js together with an older index.html (or the reverse); installing that mix
 *    would leave an app that cannot start. A mismatch fails the install as a whole, the cache
 *    that is in use is not touched, and the install is retried on a later visit.
 *  - The app page is stored under the scope URL ("./"), rebuilt from the verified bytes. Some
 *    hosts redirect /index.html to /; a response that was redirected cannot be used to answer a
 *    page load, so nothing redirected is ever stored.
 *  - Caches are named after this scope and this build. Cleaning up removes only older builds of
 *    this same scope: never another copy of the app under the same origin, and never a newer
 *    build that is still being installed.
 */

const VERSION = "11625ee0b12a";
const BUILT = "001796097949032";
const PRECACHE = {"apple-touch-icon.png":"e528c47c1f33a13a95788fd51709fa0b0e4a61901403633eac26e460e3c93f27","assets/archivo-latin-ext-wdth-normal-7khWdh9v.woff2":"5717f37059660ca5c899bad6c48ee22c3ac55cb3c484055241689d0f905a1a86","assets/archivo-latin-wdth-normal-DY7AcnAa.woff2":"e3a28eade21a900c7155a247757f4b2834c07bb7ef07ad7efa55cebaac1e8f5e","assets/index-BpGJL7k6.js":"dcdf461f3b538777f0828f5391288f15b1a269e300fc7a4ab292c9676b4aeaf5","assets/index-DHgbgIRt.css":"50fbb0f9545944f277d62b6fcbace89f8acb7fbf799d3bee40318018c99df1bf","assets/newsreader-latin-ext-wght-normal-C-3rgBeH.woff2":"ac6fa9ed533278f4c8fd3ae44a1fc78c7df736040237ab86fc1160d020af0af2","assets/newsreader-latin-wght-normal-CCVVNp6i.woff2":"62981321d9a3cc7a61a73792729043703fd6112da86e8ec848bb57f088578757","favicon.svg":"e25fd76c8eb20e1388517a4197431d27753066ef8f25652199d85ba26f1101ec","icon-192.png":"03efd9b52fa42ee96f5e2fe3ea209b1ef1898150c0229d04fef5e09617941d66","icon-512.png":"d55d661ca3b3af4d6119acbdc8e1e3bb2e307387e76a6b6c01d101140038ab0e","icon-maskable-512.png":"02b8c2ce634caaa6a30b557093e22e9b4d498a223bd93bb4119399493056b74b","index.html":"247f317838cb2904e08fd691fb06043c72a4b356a1130635c7a731f5bedefc91","manifest.webmanifest":"726d7499460704c4186613973bb6ce9b990ab4fa51086ab7091448dc35e82d10"};

const scope = self.registration.scope;
const scoped = (path) => new URL(path, scope).href;
// index.html is asked for as the scope URL itself, which is also how the page is opened.
const urlOf = (path) => (path === 'index.html' ? scope : scoped(path));
const SHELL = scope;

// A short, stable name for this scope, so two copies of MAGNO on one origin never share caches.
function hashText(text) {
  let h1 = 0xdeadbeef;
  let h2 = 0x41c6ce57;
  for (let i = 0; i < text.length; i++) {
    const c = text.charCodeAt(i);
    h1 = Math.imul(h1 ^ c, 2654435761);
    h2 = Math.imul(h2 ^ c, 1597334677);
  }
  h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909);
  h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909);
  return (4294967296 * (2097151 & h2) + (h1 >>> 0)).toString(36);
}
const PREFIX = 'magno-' + hashText(scope) + '-';
// BUILT is a zero-padded millisecond time, so names sort in build order.
const CACHE = PREFIX + BUILT + '-' + VERSION;

async function sha256(buffer) {
  const digest = await crypto.subtle.digest('SHA-256', buffer);
  return Array.from(new Uint8Array(digest), (b) => b.toString(16).padStart(2, '0')).join('');
}

/**
 * Downloads one file of this build and checks it is exactly the one the build recorded. Returns
 * a clean Response made from the verified bytes (never "redirected", only the type kept).
 */
async function fetchVerified(path) {
  // "reload" skips the browser's HTTP cache. It cannot skip a CDN's, which is what the hash is for.
  const res = await fetch(new Request(urlOf(path), { cache: 'reload' }));
  if (!res.ok) throw new Error(path + ': ' + res.status);
  const bytes = await res.arrayBuffer();
  if ((await sha256(bytes)) !== PRECACHE[path]) throw new Error(path + ': not the file of this version');
  const headers = new Headers();
  const type = res.headers.get('content-type');
  if (type) headers.set('content-type', type);
  return new Response(bytes, { status: 200, headers });
}

self.addEventListener('install', (event) => {
  event.waitUntil(
    (async () => {
      // A half-filled cache of this same build (an earlier install that was cut short) is not reused.
      await caches.delete(CACHE);
      const cache = await caches.open(CACHE);
      try {
        // If any file is missing or different the install fails as a whole and is retried later.
        await Promise.all(Object.keys(PRECACHE).map(async (path) => cache.put(urlOf(path), await fetchVerified(path))));
      } catch (error) {
        await caches.delete(CACHE);
        throw error;
      }
    })(),
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    (async () => {
      // Reached only when no window is still running the previous version.
      try {
        const cache = await caches.open(CACHE);
        // This cache must be whole before it answers anything. Fill in what is missing, if it can
        // be done; if not (no connection), still activate: missing files fall back to the network.
        let whole = true;
        for (const path of Object.keys(PRECACHE)) {
          if (await cache.match(urlOf(path))) continue;
          try {
            await cache.put(urlOf(path), await fetchVerified(path));
          } catch {
            whole = false;
          }
        }
        // Clean up only older builds of this scope, and only once this cache is whole. Another
        // scope's caches are not ours, and a newer build of this scope may be installing right now.
        if (whole) {
          for (const key of await caches.keys()) {
            if (!key.startsWith(PREFIX) || key === CACHE) continue;
            const built = key.slice(PREFIX.length).split('-')[0];
            if (built < BUILT) await caches.delete(key);
          }
        }
      } catch {
        /* never let cleanup stop the worker from taking over */
      }
      await self.clients.claim();
    })(),
  );
});

self.addEventListener('fetch', (event) => {
  const request = event.request;
  if (request.method !== 'GET') return;
  const url = new URL(request.url);
  // Only this app's own files. Anything else goes to the network untouched.
  if (url.origin !== self.location.origin || !url.href.startsWith(scope)) return;
  event.respondWith(respond(request, url));
});

async function respond(request, url) {
  const cache = await caches.open(CACHE);

  // Opening the app: always the cached page of this version, which names this version's files.
  if (request.mode === 'navigate') {
    return (await cache.match(SHELL)) || fetch(request);
  }

  const hit = await cache.match(request, { ignoreSearch: true });
  if (hit) return hit;

  const response = await fetch(request);
  // Files with a content hash in their name never change: keep the ones fetched on demand
  // (for example a font subset for another alphabet).
  if (response.ok && response.type === 'basic' && !response.redirected && url.pathname.includes('/assets/')) {
    cache.put(request, response.clone()).catch(() => {});
  }
  return response;
}
