import { NextResponse, type NextRequest } from 'next/server';
import { updateSession } from '@/lib/supabase/session';

const PROTECTED = ['/cart', '/orders'];

function redirectTo(request: NextRequest, source: NextResponse, pathname: string, search = '') {
  const url = request.nextUrl.clone();
  url.pathname = pathname;
  url.search = search;
  const redirect = NextResponse.redirect(url);
  // bawa cookie session yang baru di-refresh
  source.cookies.getAll().forEach((c) => redirect.cookies.set(c));
  return redirect;
}

export async function proxy(request: NextRequest) {
  const { response, user } = await updateSession(request);
  const { pathname, search } = request.nextUrl;

  // ---- Area admin (path rahasia) ----
  const adminSlug = process.env.NEXT_PUBLIC_ADMIN_SECRET_PATH;
  const first = pathname.split('/')[1];
  if (adminSlug && first === adminSlug) {
    const isLoginPage = pathname === `/${adminSlug}` || pathname === `/${adminSlug}/`;
    if (!isLoginPage && !user) return redirectTo(request, response, `/${adminSlug}`);
    response.headers.set('X-Robots-Tag', 'noindex, nofollow, noarchive');
    response.headers.set('Cache-Control', 'no-store');
    return response;
  }

  // ---- Halaman customer yang butuh login ----
  if (!user && PROTECTED.some((p) => pathname === p || pathname.startsWith(`${p}/`))) {
    return redirectTo(request, response, '/login', `?next=${encodeURIComponent(pathname + search)}`);
  }

  return response;
}

export const config = {
  matcher: ['/((?!_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp|ico|txt|xml)$).*)'],
};
