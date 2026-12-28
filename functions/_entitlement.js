// Server-side entitlement gate for paid lesson content (28 Dec 2026).
// The browser already mirrors its Supabase session into chunked first-party
// cookies (assets/auth.js). This module validates that session with Supabase
// Auth and reads user_purchases through RLS with the learner's own JWT.
// No service-role key and no client-supplied owned/admin flag is trusted.
const SUPABASE_URL = "https://eofsotgclhwsdwvbbtib.supabase.co";
const SUPABASE_ANON_KEY = "sb_publishable_4d5gOEpkTOMp7NadcV9ErA_Ujcc2ahU";
const COOKIE_BASE = "pth_auth_sb_eofsotgclhwsdwvbbtib_auth_token";

export const CHAPTER_GROUP = {"ch1":"group-1","ch2":"group-1","ch3":"group-1","ch4":"group-1","ch64":"group-1","ch69":"group-1","ch70":"group-1","ch9":"group-1","ch10":"group-1","ch11":"group-1","ch12":"group-1","ch33":"group-1","ch56":"group-1","ch57":"group-1","ch59":"group-1","ch61":"group-1","ch62":"group-1","ch74":"group-1","ch91":"group-1","ch92":"group-1","ch93":"group-1","ch5":"group-2","ch6":"group-2","ch7":"group-2","ch8":"group-2","ch38":"group-2","ch54":"group-2","ch39":"group-2","ch50":"group-2","ch51":"group-2","ch52":"group-2","ch53":"group-2","ch58":"group-2","ch60":"group-2","ch67":"group-2","ch13":"group-2","ch14":"group-2","ch15":"group-2","ch16":"group-2","ch94":"group-2","ch49":"group-2","ch66":"group-2","ch75":"group-2","ch17":"group-3","ch18":"group-3","ch21":"group-3","ch71":"group-3","ch90":"group-3","ch19":"group-3","ch20":"group-3","ch40":"group-3","ch44":"group-3","ch76":"group-3","ch77":"group-3","ch88":"group-3","ch89":"group-3","ch72":"group-3","ch23":"group-3","ch24":"group-3","ch41":"group-3","ch86":"group-3","ch87":"group-3","ch95":"group-3","ch73":"group-3","ch78":"group-3","ch81":"group-3","ch99":"group-3","ch22":"group-4","ch31":"group-4","ch32":"group-4","ch34":"group-4","ch63":"group-4","ch25":"group-4","ch26":"group-4","ch30":"group-4","ch35":"group-4","ch36":"group-4","ch42":"group-4","ch43":"group-4","ch46":"group-4","ch47":"group-4","ch48":"group-4","ch65":"group-4","ch80":"group-4","ch68":"group-4","ch79":"group-4","ch28":"group-5","ch45":"group-5","ch82":"group-5","ch83":"group-5","ch84":"group-5","ch29":"group-5","ch96":"group-5","ch97":"group-5","ch98":"group-5","ch100":"group-5","ch55":"group-5","ch27":"group-5","ch85":"group-5","ch101":"group-1","ch102":"group-1","ch103":"group-5","ch104":"group-4"};

function cookieMap(request) {
  const out = {};
  const raw = request.headers.get("Cookie") || "";
  for (const part of raw.split(";")) {
    const i = part.indexOf("=");
    if (i > 0) out[part.slice(0, i).trim()] = part.slice(i + 1).trim();
  }
  return out;
}

function sessionFromCookies(request) {
  try {
    const cookies = cookieMap(request);
    const count = parseInt(cookies[COOKIE_BASE + "_n"] || "0", 10);
    if (!Number.isInteger(count) || count < 1 || count > 32) return null;
    let encoded = "";
    for (let i = 0; i < count; i++) {
      const part = cookies[COOKIE_BASE + "_" + i];
      if (part == null) return null;
      encoded += part;
    }
    const session = JSON.parse(decodeURIComponent(encoded));
    if (!session || !session.access_token || !session.user || !session.user.id) return null;
    return session;
  } catch (_) {
    return null;
  }
}

async function fetchJson(url, token) {
  const response = await fetch(url, {
    headers: {
      apikey: SUPABASE_ANON_KEY,
      Authorization: "Bearer " + token,
      Accept: "application/json",
    },
  });
  if (!response.ok) return null;
  return response.json();
}

export async function entitlementForRequest(request) {
  const denied = { signedIn: false, isAdmin: false, emailVerified: false, owned: new Set(), userId: null };
  const session = sessionFromCookies(request);
  if (!session) return denied;
  try {
    const user = await fetchJson(SUPABASE_URL + "/auth/v1/user", session.access_token);
    if (!user || user.id !== session.user.id) return denied;
    const isAdmin = !!(user.app_metadata && user.app_metadata.is_admin === true);
    const emailVerified = !!(user.email_confirmed_at || user.confirmed_at);
    if (isAdmin) return { signedIn: true, isAdmin: true, emailVerified, owned: new Set(), userId: user.id };
    const rows = await fetchJson(
      SUPABASE_URL + "/rest/v1/user_purchases?select=product_id,expires_at,status&user_id=eq." + encodeURIComponent(user.id),
      session.access_token
    );
    if (!Array.isArray(rows)) return { signedIn: true, isAdmin: false, emailVerified, owned: new Set(), userId: user.id };
    const owned = new Set();
    const now = Date.now();
    for (const row of rows) {
      if (String(row.status) !== "active") continue;
      if (row.expires_at && Date.parse(row.expires_at) <= now) continue;
      const pid = String(row.product_id || "")
        .replace(/^com\.paymentstraininghub\.app\./, "")
        .replace(/\.renewal$/, "")
        .toLowerCase();
      if (pid) owned.add(pid);
    }
    return { signedIn: true, isAdmin: false, emailVerified, owned, userId: user.id };
  } catch (_) {
    return denied;
  }
}

export function chapterOf(lessonId) {
  const m = /^(ch\d+)s\d+$/.exec(String(lessonId || ""));
  return m ? m[1] : null;
}

export function canReadLesson(entitlement, lessonId) {
  if (!entitlement) return false;
  if (entitlement.isAdmin) return true;
  const owned = entitlement.owned || new Set();
  if (owned.has("integrated") || owned.has("all-in-one") ||
      owned.has("all-in-one-upgrade") || owned.has("all-in-one-from-vault")) return true;
  const group = CHAPTER_GROUP[chapterOf(lessonId)];
  return !!(group && owned.has(group));
}

// Free 8 (28 Dec 2026 list): first 4 play with no sign-in, next 4 after
// free sign-in with a verified email. Media only; the paid lesson page,
// overview and transcript for these IDs stay behind the purchase gate.
export const FREE_OPEN_LESSONS = new Set(["ch6s1", "ch4s4", "ch16s2", "ch4s7"]);
export const FREE_SIGNIN_LESSONS = new Set(["ch4s5", "ch3s3", "ch6s2", "ch26s8"]);

export function canPlayMedia(entitlement, lessonId) {
  if (FREE_OPEN_LESSONS.has(lessonId)) return true;
  if (FREE_SIGNIN_LESSONS.has(lessonId) && entitlement &&
      (entitlement.isAdmin || (entitlement.signedIn && entitlement.emailVerified))) return true;
  return canReadLesson(entitlement, lessonId);
}

export function canReadCareerVault(entitlement) {
  if (!entitlement) return false;
  if (entitlement.isAdmin) return true;
  const owned = entitlement.owned || new Set();
  return owned.has("career-vault") || owned.has("all-in-one") ||
    owned.has("all-in-one-upgrade") || owned.has("all-in-one-from-vault");
}

export function hasAnyCourse(entitlement) {
  if (!entitlement) return false;
  if (entitlement.isAdmin) return true;
  for (const pid of entitlement.owned || []) {
    if (pid === "integrated" || pid === "all-in-one" || pid.startsWith("group-") || pid.startsWith("part-")) return true;
  }
  return false;
}

export function privateHeaders(extra = {}) {
  return {
    "Cache-Control": "private, no-store, max-age=0",
    "X-Robots-Tag": "noindex, nofollow",
    Vary: "Cookie",
    ...extra,
  };
}

export function deniedResponse(entitlement, kind = "lesson") {
  const signedIn = !!(entitlement && entitlement.signedIn);
  return new Response(JSON.stringify({ error: signedIn ? "purchase_required" : "sign_in_required", kind }), {
    status: signedIn ? 403 : 401,
    headers: privateHeaders({ "Content-Type": "application/json; charset=utf-8" }),
  });
}
