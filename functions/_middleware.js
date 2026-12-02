// Domain redirect: paymentstraininghub.in (www and apex) and the apex
// paymentstraininghub.com -> www.paymentstraininghub.com.
// Cloudflare Pages _redirects does NOT support domain-level sources, so this
// middleware carries the redirect. Apex .com must canonicalise to www
// because the Supabase sign-in session lives in localStorage, which is
// per-origin: a lesson opened on the apex saw no session and prompted
// signed-in users to sign in again. Path and query are preserved.
export async function onRequest(context) {
  var url = new URL(context.request.url);
  var host = url.hostname.toLowerCase();
  if (host === "www.paymentstraininghub.in" || host === "paymentstraininghub.in" || host === "paymentstraininghub.com") {
    url.hostname = "www.paymentstraininghub.com";
    return Response.redirect(url.toString(), 301);
  }
  return context.next();
}
