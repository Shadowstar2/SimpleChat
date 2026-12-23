export interface Env {
  SUPABASE_URL: string;
  SUPABASE_SERVICE_ROLE_KEY: string;
  ASSETS: { fetch(request: Request): Promise<Response> };
}

type SupabaseErrorResponse = { message?: string; details?: string; error_description?: string; msg?: string };

const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), {
  status,
  headers: {
    'content-type': 'application/json; charset=utf-8',
    'cache-control': 'no-store',
    'access-control-allow-origin': '*',
    'access-control-allow-headers': 'content-type,authorization',
    'access-control-allow-methods': 'GET,POST,OPTIONS',
  },
});

const serviceHeaders = (env: Env) => ({
  apikey: env.SUPABASE_SERVICE_ROLE_KEY,
  authorization: `Bearer ${env.SUPABASE_SERVICE_ROLE_KEY}`,
});

async function responseError(response: Response, fallback: string): Promise<string> {
  const data = await response.json().catch(() => ({})) as SupabaseErrorResponse;
  return data.message || data.details || data.error_description || data.msg || `${fallback} (${response.status}).`;
}

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const url = new URL(request.url);
    if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers: {
      'access-control-allow-origin': '*',
      'access-control-allow-headers': 'content-type,authorization',
      'access-control-allow-methods': 'GET,POST,OPTIONS',
    } });
    if (url.pathname === '/api/health') return json({ ok: true, version: '1.0.0' });

    if (url.pathname === '/api/auth/username-available' && request.method === 'POST') {
      try {
        const body = await request.json() as { username?: string };
        const username = body.username?.trim().toLowerCase() || '';
        if (!/^[a-z0-9_]{3,20}$/.test(username)) return json({ error: 'Enter a valid username.' }, 400);
        const response = await fetch(
          `${env.SUPABASE_URL}/rest/v1/profiles?select=id&username=eq.${encodeURIComponent(username)}&limit=1`,
          { headers: serviceHeaders(env) },
        );
        if (!response.ok) {
          const message = await responseError(response, 'Supabase username lookup failed');
          console.error('Supabase username availability lookup failed', message);
          return json({ error: message }, 503);
        }
        const matches = await response.json() as Array<{ id: string }>;
        return json({ available: matches.length === 0 });
      } catch (error) {
        console.error('Username availability request failed', error);
        return json({ error: error instanceof Error ? error.message : String(error) }, 400);
      }
    }

    if (url.pathname === '/api/auth/username-login' && request.method === 'POST') {
      try {
        const body = await request.json() as { username?: string; password?: string };
        const username = body.username?.trim().toLowerCase() || '';
        const password = body.password || '';
        if (!/^[a-z0-9_]{3,20}$/.test(username) || !password) return json({ error: 'Enter a valid username and password.' }, 400);
        const lookup = await fetch(`${env.SUPABASE_URL}/rest/v1/rpc/lookup_auth_email`, {
          method: 'POST',
          headers: { ...serviceHeaders(env), 'content-type': 'application/json' },
          body: JSON.stringify({ p_username: username }),
        });
        if (!lookup.ok) {
          const message = await responseError(lookup, 'Supabase username lookup failed');
          console.error('Supabase username login lookup failed', message);
          return json({ error: message }, 503);
        }
        const email = await lookup.json() as string | null;
        if (!email) return json({ error: 'No account found. If you signed up with Google, set a password in Settings first.' }, 401);
        const response = await fetch(`${env.SUPABASE_URL}/auth/v1/token?grant_type=password`, {
          method: 'POST',
          headers: { apikey: env.SUPABASE_SERVICE_ROLE_KEY, 'content-type': 'application/json' },
          body: JSON.stringify({ email, password }),
        });
        const data = await response.json() as any;
        if (!response.ok) {
          const message = data.error_description || data.msg || data.message || 'Invalid username or password.';
          console.error('Supabase password sign-in failed', data);
          return json({ error: message }, 401);
        }
        return json({ session: {
          access_token: data.access_token,
          refresh_token: data.refresh_token,
          expires_in: data.expires_in,
          expires_at: data.expires_at,
          token_type: data.token_type,
          user: data.user,
        } });
      } catch (error) {
        console.error('Username login request failed', error);
        return json({ error: error instanceof Error ? error.message : String(error) }, 400);
      }
    }

    return env.ASSETS.fetch(request);
  },
};
