import { getToken } from 'next-auth/jwt';
import { NextRequest } from 'next/server';

async function handle(request: NextRequest, context: RouteContext<'/api/mail/[...path]'>) {
  const { path } = await context.params;
  const route = path.join('/');
  const method = request.method;
  const allowed = {
    GET: /^(analytics|profile|slack\/auth|(?:campaigns|emails)(?:\/[\da-f-]{36})?)$/,
    POST: /^(bulk|preview|schedule|slack\/disconnect)$/,
    PATCH: /^(?:campaigns|emails)\/[\da-f-]{36}$/,
    DELETE: /^emails(?:\/[\da-f-]{36})?$/,
  };
  if (!allowed[method as keyof typeof allowed]?.test(route)) return new Response(null, {status: 404});
  if (method !== 'GET' && request.headers.get('origin') !== new URL(process.env.NEXTAUTH_URL || request.url).origin)
    return new Response(null, {status: 403});
  const token = await getToken({ req: request });
  if (!token?.email || !token.sub) return new Response(null, {status: 401});
  const key = process.env.MAILFLOW_API_SECRET;
  if (!key) return Response.json({error: 'Mail service is not configured'}, {status: 503});

  const url = new URL('/api/' + route, process.env.BACKEND_URL || process.env.NEXT_PUBLIC_BACKEND_URL || 'http://localhost:4000');
  for (const field of ['status','query','sort','page','days']) {
    const value = request.nextUrl.searchParams.get(field);
    if (value) url.searchParams.set(field, value);
  }
  const account = {email: token.email, googleId: token.sub, name: token.name || token.email, avatar: token.picture};
  try {
    const response = await fetch(url, {
      method, cache: 'no-store', redirect: 'manual',
      headers: {
        Authorization: 'Bearer ' + key,
        'X-Mailflow-Account': Buffer.from(JSON.stringify(account)).toString('base64'),
        'Content-Type': 'application/json',
      },
      body: method === 'POST' || method === 'PATCH' ? await request.text() || '{}' : undefined,
    });
    const location = response.headers.get('location');
    if (route === 'slack/auth' && location?.startsWith('https://slack.com/')) return Response.redirect(location);
    return new Response(response.body, {
      status: response.status,
      headers: {
        'Content-Type': 'application/json', 'Cache-Control': 'private, no-store',
        ...(response.headers.has('retry-after') ? {'Retry-After':response.headers.get('retry-after')!} : {}),
      },
    });
  } catch {
    return Response.json({error: 'Mail service unavailable'}, {status: 502});
  }
}

export { handle as GET, handle as POST, handle as PATCH, handle as DELETE };
