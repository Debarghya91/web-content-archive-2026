import { BROCHURE_PDF_BASE64 } from "../_brochure-data.js";

const DEFAULT_SUPABASE_URL = "https://eofsotgclhwsdwvbbtib.supabase.co";
const DEFAULT_SUPABASE_PUBLISHABLE_KEY = "sb_publishable_4d5gOEpkTOMp7NadcV9ErA_Ujcc2ahU";

function json(status, code, message) {
  return new Response(JSON.stringify({ error: code, message }), {
    status,
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Cache-Control": "private, no-store, max-age=0",
      "X-Content-Type-Options": "nosniff",
    },
  });
}

function pdfBytes() {
  const binary = atob(BROCHURE_PDF_BASE64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) bytes[i] = binary.charCodeAt(i);
  return bytes;
}

export async function onRequestGet(context) {
  const authorization = context.request.headers.get("Authorization") || "";
  const match = /^Bearer\s+(.+)$/i.exec(authorization.trim());
  if (!match) {
    return json(401, "sign_in_required", "Sign up or sign in and verify your email to download the brochure.");
  }

  const supabaseUrl = String(context.env.SUPABASE_URL || DEFAULT_SUPABASE_URL).replace(/\/+$/, "");
  const publishableKey = context.env.SUPABASE_PUBLISHABLE_KEY || context.env.SUPABASE_ANON_KEY || DEFAULT_SUPABASE_PUBLISHABLE_KEY;
  let userResponse;
  try {
    userResponse = await fetch(`${supabaseUrl}/auth/v1/user`, {
      headers: {
        apikey: publishableKey,
        Authorization: `Bearer ${match[1]}`,
        Accept: "application/json",
      },
    });
  } catch {
    return json(503, "verification_unavailable", "Email verification could not be checked. Please try again.");
  }

  if (!userResponse.ok) {
    return json(401, "sign_in_required", "Sign up or sign in and verify your email to download the brochure.");
  }

  let user;
  try {
    user = await userResponse.json();
  } catch {
    return json(503, "verification_unavailable", "Email verification could not be checked. Please try again.");
  }

  if (!user || !(user.email_confirmed_at || user.confirmed_at)) {
    return json(403, "email_verification_required", "Verify your email address before downloading the brochure.");
  }

  return new Response(pdfBytes(), {
    status: 200,
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": 'attachment; filename="Payments-Training-Hub-Brochure.pdf"',
      "Cache-Control": "private, no-store, max-age=0",
      "X-Content-Type-Options": "nosniff",
      "X-Robots-Tag": "noindex, nofollow",
    },
  });
}

export async function onRequest(context) {
  if (context.request.method !== "GET") {
    return json(405, "method_not_allowed", "Use GET to download the brochure.");
  }
  return onRequestGet(context);
}
