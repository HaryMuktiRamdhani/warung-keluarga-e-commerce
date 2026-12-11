import { NextResponse, type NextRequest } from 'next/server';
import { updateSession } from '@/lib/supabase/session';

const PROTECTED = ['/cart', '/orders', '/profile'];

function redirectTo(request: NextRequest, source: NextResponse, pathname: string, search = '') {
  const url = request.nextUrl.clone();
  url.pathname = pathname;
  url.search = search;
  const redirect = NextResponse.redirect(url);
  source.cookies.getAll().forEach((c) => redirect.cookies.set(c));
  return redirect;
}

export async function proxy(request: NextRequest) {
  const { pathname, search } = request.nextUrl;
  const adminSlug = process.env.NEXT_PUBLIC_ADMIN_SECRET_PATH;
  const first = pathname.split('/')[1];

  const isAdminRoute = Boolean(adminSlug && first === adminSlug);
  const isProtectedCustomer = PROTECTED.some((p) => pathname === p || pathname.startsWith(`${p}/`));

  // Cek apakah browser memiliki cookie sesi Supabase
  const hasAuthCookie = request.cookies.getAll().some((c) => c.name.startsWith('sb-'));

  // Jika rute publik DAN user belum punya cookie sesi, langsung lewati tanpa panggil Supabase!
  if (!isAdminRoute && !isProtectedCustomer && !hasAuthCookie) {
    return NextResponse.next();
  }

  const { response, user } = await updateSession(request);

  // ---- Area admin (path rahasia) ----
  if (isAdminRoute) {
    const isLoginPage = pathname === `/${adminSlug}` || pathname === `/${adminSlug}/`;
    if (!isLoginPage && !user) return redirectTo(request, response, `/${adminSlug}`);
    response.headers.set('X-Robots-Tag', 'noindex, nofollow, noarchive');
    response.headers.set('Cache-Control', 'no-store');
    return response;
  }

  // ---- Halaman customer yang butuh login ----
  if (!user && isProtectedCustomer) {
    return redirectTo(request, response, '/login', `?next=${encodeURIComponent(pathname + search)}`);
  }

  return response;
}

export const config = {
  matcher: ['/((?!_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp|ico|txt|xml)$).*)'],
};