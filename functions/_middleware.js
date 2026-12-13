/**
 * Cloudflare Pages Middleware for accurate HTTP 404 responses on unknown routes.
 * Known SPA routes and static files pass through with HTTP 200; unknown paths
 * return the SPA's bilingual 404 Route Recovery UI with a real HTTP 404 status,
 * `noindex, nofollow`, and no canonical tag (preventing soft-404 indexing).
 */
const KNOWN_SPA_PATHS = new Set([
  '/',
  '/pricing',
  '/calculators',
  '/signin',
  '/signup',
  '/invite',
  '/reset-password',
  '/privacy',
  '/terms',
  '/refund-policy',
  '/contact',
  '/design-system',
  '/storybook',
  '/app',
]);

const STATIC_EXT_RE =
  /\.(?:js|mjs|css|png|jpg|jpeg|webp|avif|svg|ico|woff|woff2|json|webmanifest|txt|xml|html|map)$/i;

export async function onRequest(context) {
  const { request } = context;
  if (request.method.toUpperCase() !== 'GET') {
    return context.next();
  }

  const url = new URL(request.url);
  const cleanPath = url.pathname.replace(/\/+$/, '') || '/';

  if (
    cleanPath.startsWith('/api/') ||
    cleanPath === '/api' ||
    cleanPath.startsWith('/assets/') ||
    cleanPath.startsWith('/app/') ||
    KNOWN_SPA_PATHS.has(cleanPath) ||
    STATIC_EXT_RE.test(cleanPath)
  ) {
    return context.next();
  }

  // Unknown non-SPA path: serve the SPA shell with HTTP 404, noindex, and no canonical link
  const fallbackReq = new Request(new URL('/index.html', url.origin), { method: 'GET' });
  const assetRes = await context.env.ASSETS.fetch(fallbackReq);
  let html = await assetRes.text();
  html = html
    .replace(/<link\s+rel=["']canonical["'][^>]*>\s*/gi, '')
    .replace(
      /<meta\s+name=["']robots["'][^>]*>/i,
      '<meta name="robots" content="noindex, nofollow" />'
    );

  return new Response(html, {
    status: 404,
    headers: {
      'Content-Type': 'text/html; charset=utf-8',
      'Cache-Control': 'no-store',
      'X-Robots-Tag': 'noindex, nofollow',
    },
  });
}
