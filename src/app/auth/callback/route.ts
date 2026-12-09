import { NextResponse, type NextRequest } from 'next/server';
import { createClient } from '@/lib/supabase/server';
import { normalizeSafeRedirect } from '@/lib/validation';
import { logServerError } from '@/lib/errors';

/**
 * Handles Supabase Auth PKCE callback for email verification and password recovery links.
 */
export async function GET(request: NextRequest) {
  const { searchParams } = new URL(request.url);
  const code = searchParams.get('code');
  const next = normalizeSafeRedirect(searchParams.get('next'), '/profile');

  if (code) {
    const supabase = await createClient();
    if (supabase) {
      const { error } = await supabase.auth.exchangeCodeForSession(code);
      if (error) {
        logServerError('authCallback:exchangeCodeForSession', error);
        return NextResponse.redirect(new URL('/login?error=callback_failed', request.url));
      }
    }
  }

  return NextResponse.redirect(new URL(next, request.url));
}

