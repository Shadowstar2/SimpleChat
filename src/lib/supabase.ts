import { createClient } from '@supabase/supabase-js';
const url = import.meta.env.VITE_SUPABASE_URL as string | undefined;
const key = import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined;
export const supabase = url && key ? createClient(url, key) : null;
export type Profile = { id: string; username: string; display_name: string; updated_at: string };
export type Conversation = { id: string; is_group: boolean; name: string; created_by: string; created_at: string; members?: { user_id: string; profile: Profile | null }[] };
export type Message = { id: string; conversation_id: string; sender_id: string; body: string; created_at: string; profile?: Profile | null };
