// Lesson video Range proxy (27 Dec 2026).
//
// Root cause of the repeated seek/play failures: the videos Pages
// project (paymentforge-videos.pages.dev) ignores Range and returns
// HTTP 200 with the full MP4, so Chrome cannot seek the progressive
// stream; every client-side workaround (blob fetch, native preview
// seek, play gating) deadlocked or froze the timer. The www domain
// serves Range correctly (206), so lesson MP4s are served from here:
// one media element, native seek, Coursera pattern, no blob code.
//
// The full file is cached at the edge keyed by the versioned URL
// (?v=cache-bust), so a replaced video gets a fresh key and repeat
// seeks never re-fetch upstream. Only lesson MP4 names are proxied.
import { entitlementForRequest, canPlayMedia, FREE_OPEN_LESSONS, deniedResponse, privateHeaders } from "../_entitlement.js";
const UPSTREAM = "https://paymentforge-videos.pages.dev/";

export async function onRequest(context) {
  const { request, params, waitUntil, env } = context;
  const file = String(params.file || "");
  if (!/^[a-z0-9-]+\.mp4$/i.test(file)) {
    return new Response("Not found", { status: 404 });
  }
  if (request.method !== "GET" && request.method !== "HEAD") {
    return new Response("Method not allowed", { status: 405 });
  }
  const lessonId = file.replace(/\.mp4$/i, "");
  // Open free lessons play signed-out; sign-in free lessons need a
  // verified free account; everything else needs purchase entitlement.
  const entitlement = FREE_OPEN_LESSONS.has(lessonId)
    ? null
    : await entitlementForRequest(request);
  if (!canPlayMedia(entitlement, lessonId)) return deniedResponse(entitlement, "media");

  const cache = caches.default;
  const cacheKey = new Request(request.url, { method: "GET" });
  let full = await cache.match(cacheKey);
  if (!full) {
    const upstream = await fetch(UPSTREAM + file, { headers: env && env.MEDIA_ORIGIN_SECRET ? { "X-Media-Origin-Secret": env.MEDIA_ORIGIN_SECRET } : {} });
    if (!upstream.ok) {
      return new Response("Video not found", { status: upstream.status === 404 ? 404 : 502 });
    }
    const headers = new Headers();
    headers.set("Content-Type", "video/mp4");
    headers.set("Cache-Control", "private, no-store, max-age=0");
    const etag = upstream.headers.get("ETag");
    if (etag) headers.set("ETag", etag);
    full = new Response(upstream.body, { status: 200, headers });
    waitUntil(cache.put(cacheKey, full.clone()));
  }

  const buf = await full.arrayBuffer();
  const total = buf.byteLength;
  const baseHeaders = privateHeaders({
    "Content-Type": "video/mp4",
    "Accept-Ranges": "bytes",
  });
  const etag = full.headers.get("ETag");
  if (etag) baseHeaders["ETag"] = etag;

  const range = request.headers.get("Range");
  const m = range && /^bytes=(\d*)-(\d*)$/.exec(range.trim());
  if (m && (m[1] !== "" || m[2] !== "")) {
    let start, end;
    if (m[1] === "") {
      const suffix = parseInt(m[2], 10);
      start = Math.max(0, total - suffix);
      end = total - 1;
    } else {
      start = parseInt(m[1], 10);
      end = m[2] === "" ? total - 1 : Math.min(parseInt(m[2], 10), total - 1);
    }
    if (start > end || start >= total) {
      return new Response(null, {
        status: 416,
        headers: { ...baseHeaders, "Content-Range": `bytes */${total}` },
      });
    }
    const slice = buf.slice(start, end + 1);
    return new Response(request.method === "HEAD" ? null : slice, {
      status: 206,
      headers: {
        ...baseHeaders,
        "Content-Range": `bytes ${start}-${end}/${total}`,
        "Content-Length": String(slice.byteLength),
      },
    });
  }

  return new Response(request.method === "HEAD" ? null : buf, {
    status: 200,
    headers: { ...baseHeaders, "Content-Length": String(total) },
  });
}
