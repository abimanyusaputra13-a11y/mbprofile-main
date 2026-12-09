import { NextResponse, type NextRequest } from 'next/server';
import { createServerClient } from '@supabase/ssr';
import { isUserPlatformAdmin } from '@/lib/auth/session';

export async function proxy(request: NextRequest) {
  let response = NextResponse.next({
    request: {
      headers: request.headers,
    },
  });

  const rawUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const supabaseAnonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

  // If Supabase credentials are not set, allow request through gracefully
  if (!rawUrl || !supabaseAnonKey) {
    return response;
  }

  const supabaseUrl = rawUrl.replace(/\/rest\/v1\/?$/, '').replace(/\/+$/, '');

  const supabase = createServerClient(supabaseUrl, supabaseAnonKey, {
    cookies: {
      getAll() {
        return request.cookies.getAll();
      },
      setAll(cookiesToSet) {
        cookiesToSet.forEach(({ name, value }) => request.cookies.set(name, value));
        response = NextResponse.next({
          request,
        });
        cookiesToSet.forEach(({ name, value, options }) =>
          response.cookies.set(name, value, options)
        );
      },
    },
  });

  // Refresh auth session
  const {
    data: { user },
  } = await supabase.auth.getUser();

  const pathname = request.nextUrl.pathname;

  // Protect /admin routes (except /admin/login)
  if (pathname.startsWith('/admin') && pathname !== '/admin/login') {
    if (!user) {
      const loginUrl = new URL('/admin/login', request.url);
      loginUrl.searchParams.set('redirect', pathname);
      return NextResponse.redirect(loginUrl);
    }

    const adminCheck = await isUserPlatformAdmin(supabase, user.id);
    if (!adminCheck.isAdmin) {
      const loginUrl = new URL('/admin/login', request.url);
      loginUrl.searchParams.set('error', 'unauthorized');
      return NextResponse.redirect(loginUrl);
    }
  }

  // Only redirect /admin/login -> /admin when the user is actually an authorized platform admin
  if (pathname === '/admin/login' && user) {
    const adminCheck = await isUserPlatformAdmin(supabase, user.id);
    if (adminCheck.isAdmin) {
      return NextResponse.redirect(new URL('/admin', request.url));
    }
  }

  // Protect student/user account routes (/profile, /settings, /dashboard, /organization/*, /organisasi/daftar, /rekrutmen/*/daftar, /learning/*/belajar)
  if (
    pathname.startsWith('/profile') ||
    pathname.startsWith('/settings') ||
    pathname.startsWith('/dashboard') ||
    pathname.startsWith('/organization') ||
    pathname.startsWith('/organisasi/daftar') ||
    /^\/rekrutmen\/[^/]+\/daftar/.test(pathname) ||
    /^\/learning\/[^/]+\/belajar/.test(pathname)
  ) {
    if (!user) {
      const loginUrl = new URL('/login', request.url);
      loginUrl.searchParams.set('redirect', pathname);
      return NextResponse.redirect(loginUrl);
    }
  }

  // Redirect already-authenticated users away from guest auth pages
  if (
    user &&
    (pathname === '/login' || pathname === '/register' || pathname === '/forgot-password')
  ) {
    return NextResponse.redirect(new URL('/profile', request.url));
  }

  return response;
}

export const config = {
  matcher: [
    {
      source: '/((?!_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp)$).*)',
      missing: [
        { type: 'header', key: 'next-action' },
      ],
    },
  ],
};
