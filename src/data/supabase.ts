import { createClient } from '@supabase/supabase-js';

const url = import.meta.env.VITE_SUPABASE_URL?.trim();
const anonKey = import.meta.env.VITE_SUPABASE_ANON_KEY?.trim();

export const isSupabaseConfigured = Boolean(url && anonKey);
export const supabase = isSupabaseConfigured ? createClient(url!, anonKey!, {
  auth: { autoRefreshToken: true, persistSession: true, detectSessionInUrl: true },
}) : null;

export type ClubProfile = {
  id: string;
  full_name: string;
  phone: string;
  role: 'member' | 'admin' | 'main_admin';
  membership_status: 'pending' | 'active' | 'inactive';
  joined_at: string;
};
