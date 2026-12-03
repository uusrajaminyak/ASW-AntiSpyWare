import { createClient } from "@supabase/supabase-js";

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL as string;
const supabaseAnonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY as string;

// Return a dummy client if env vars are not set (for UI preview without backend)
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const client: any =
  !supabaseUrl || supabaseUrl.includes("placeholder")
    ? {
        from: () => ({
          select: () => ({
            data: [],
            error: null,
            order: () => ({ limit: () => ({ data: [], error: null }) }),
            eq: () => ({ single: () => ({ data: null, error: null }) }),
          }),
          insert: () => ({
            data: null,
            error: null,
            select: () => ({ data: [], error: null }),
          }),
          delete: () => ({
            eq: () => ({ error: null }),
          }),
        }),
        channel: () => ({ on: () => ({ subscribe: () => ({}) }) }),
        removeChannel: () => {},
      }
    : createClient(supabaseUrl, supabaseAnonKey);

export const supabase = client;
