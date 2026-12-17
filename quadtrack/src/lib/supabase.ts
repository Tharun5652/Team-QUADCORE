import { createClient } from '@supabase/supabase-js'
import type { Database } from '@/types/database'
import { config } from './config'

// The single Supabase client for the whole app. It only ever holds the publishable key;
// every privileged action is checked again inside the database.
export const supabase = createClient<Database>(
  config.supabaseUrl ?? 'http://missing-supabase-url.invalid',
  config.supabaseKey ?? 'missing-key',
  {
    auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true, flowType: 'pkce' },
    realtime: { params: { eventsPerSecond: 10 } },
  },
)
