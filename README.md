# SimpleChat v1.0.0

A browser chat app for classmates, built with React, TypeScript, Vite, Tailwind CSS, Cloudflare Workers, and Supabase.

## Supabase setup

1. Create a Supabase project. In **SQL Editor**, run `supabase/migrations/202612220001_simplechat.sql` in full. The migration creates the tables, policies, grants, triggers, DM helper, and Realtime publication entries.
2. In **Authentication → Providers → Google**, enable Google. Add the Google client ID and secret from Google Cloud Console. Add your Supabase callback URL (`https://<project-ref>.supabase.co/auth/v1/callback`) to Google’s authorized redirect URIs. Add your deployed app URL and `http://localhost:5173/auth/callback` to Supabase’s redirect URL allowlist.
3. Copy `.env.example` to `.env` and set `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY`. Copy `.dev.vars.example` to `.dev.vars` and set `SUPABASE_URL` and `SUPABASE_SERVICE_ROLE_KEY`. Keep `.dev.vars` and `.env` private.
4. Install dependencies with `npm install`, then run `npm run dev`. For local Worker API testing, run `npm run build` and `npx wrangler dev`; Vite serves the frontend in ordinary development mode.

## Deploy

Set the production `SUPABASE_URL` Worker variable and `SUPABASE_SERVICE_ROLE_KEY` secret (`npx wrangler secret put SUPABASE_SERVICE_ROLE_KEY`), then run `npm run deploy`. Static assets come from `dist`, and the Worker serves `/api/*` endpoints with SPA fallback for browser routes.

## Notes

Google and email/password accounts can set or change a password under profile settings, then use username/password login. The Worker resolves usernames through a service-role-only RPC and never returns account emails to the browser. Email confirmation behavior follows the Supabase project’s Auth settings. Voice calling and role-management UI are outside v1.0.0.

Username-only signup uses a deterministic address (`<username>@users.simplechat.local`) and requires Supabase email confirmations to be disabled because that address cannot receive mail. Users may provide a real email for standard Supabase confirmation. Username-only sign-in first tries the deterministic address, then uses the Worker lookup for accounts created with a real email.
