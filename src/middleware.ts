import { NextRequest, NextResponse } from 'next/server';
import { SESSION_COOKIE_NAME } from '@/lib/session-shared';
import { verifySessionToken } from '@/lib/session-token';

export async function middleware(request: NextRequest) {
  const token = request.cookies.get(SESSION_COOKIE_NAME)?.value;
  const session = token ? await verifySessionToken(token) : null;

  if (!session) {
    return NextResponse.redirect(new URL('/login', request.url));
  }

  const requiredRole = request.nextUrl.pathname.startsWith('/admin') ? 'admin' : 'barber';
  if (session.role !== requiredRole) {
    return NextResponse.redirect(
      new URL(session.role === 'admin' ? '/admin' : '/barber', request.url)
    );
  }

  return NextResponse.next();
}

export const config = {
  matcher: ['/admin/:path*', '/barber/:path*'],
};
