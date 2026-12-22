import { createClient } from '@supabase/supabase-js';
const url = import.meta.env.VITE_SUPABASE_URL as string | undefined;
const key = import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined;
export const supabase = url && key ? createClient(url, key) : null;
export type Profile = { id: string; username: string; display_name: string; avatar_url: string | null };
export type Channel = { id: string; name: string; type: 'group' | 'dm'; created_by: string; members?: { user_id: string; profile: Profile }[] };
export type Message = { id: string; channel_id: string; user_id: string; body: string; created_at: string; profile?: Profile };
