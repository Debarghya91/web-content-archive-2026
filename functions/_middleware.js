// Canonical host redirect: duplicate hosts -> www.paymentstraininghub.com.
// Cloudflare Pages _redirects does NOT support domain-level sources, so this
// middleware carries the redirect. Covers .in hosts, apex .com, and the
// production pages.dev duplicate (paymentforge.pages.dev), which was
// ranking above the real domain and splitting SEO authority. Preview
// deployment subdomains are untouched. Path and query are preserved.
const DUPLICATE_HOSTS = new Set([
  "www.paymentstraininghub.in",
  "paymentstraininghub.in",
  "paymentstraininghub.com",
  "paymentforge.pages.dev",
]);
export async function onRequest(context) {
  const url = new URL(context.request.url);
  if (DUPLICATE_HOSTS.has(url.hostname.toLowerCase())) {
    url.hostname = "www.paymentstraininghub.com";
    url.protocol = "https:";
    url.port = "";
    return Response.redirect(url.toString(), 301);
  }
  return context.next();
}
