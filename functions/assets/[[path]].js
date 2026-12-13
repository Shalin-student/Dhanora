/**
 * Cloudflare Pages Function guard for `/assets/*`.
 * Ensures missing/retired hashed chunks return a genuine `404` with `Cache-Control: no-store`
 * instead of Cloudflare Pages' SPA `200 text/html` fallback (which breaks dynamic imports and poisons caches).
 */
export async function onRequest(context) {
  const res = await context.env.ASSETS.fetch(context.request);
  const contentType = String(res.headers.get('content-type') || '').toLowerCase();
  if (!res.ok || contentType.includes('text/html')) {
    return new Response('Asset Not Found', {
      status: 404,
      headers: {
        'Content-Type': 'text/plain; charset=utf-8',
        'Cache-Control': 'no-store',
        'X-Content-Type-Options': 'nosniff',
      },
    });
  }
  return res;
}
