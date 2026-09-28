import { NextResponse } from 'next/server'
import type { NextRequest } from 'next/server'

/**
 * Frontend UX Route Guard Middleware
 *
 * NOTE: This middleware handles client-side UX navigation only.
 * The Node.js Express backend remains the final authoritative gate
 * via JWT verification and database-backed role queries.
 */
export function middleware(request: NextRequest) {
  const { pathname } = request.nextUrl
  const role = request.cookies.get('awaaz_role')?.value
  const hasToken = Boolean(request.cookies.get('awaaz_token')?.value || role)

  // 1. Admin & Staff operational portal protection
  if (pathname.startsWith('/admin')) {
    if (!role || role === 'citizen') {
      const loginUrl = new URL('/login', request.url)
      loginUrl.searchParams.set('from', pathname)
      return NextResponse.redirect(loginUrl)
    }
  }

  // 2. Profile and tracking protection
  if (pathname.startsWith('/profile') || pathname.startsWith('/awaaz/tracking') || pathname.startsWith('/awaaz/chat')) {
    if (!role && !hasToken) {
      const loginUrl = new URL('/login', request.url)
      loginUrl.searchParams.set('from', pathname)
      return NextResponse.redirect(loginUrl)
    }
  }

  // 3. Login page redirect if already authenticated
  if (pathname === '/login' && role) {
    if (['admin', 'senior', 'je', 'karamchari'].includes(role)) {
      return NextResponse.redirect(new URL('/admin', request.url))
    }
    return NextResponse.redirect(new URL('/', request.url))
  }

  return NextResponse.next()
}

export const config = {
  matcher: [
    '/admin/:path*',
    '/profile/:path*',
    '/awaaz/:path*',
    '/login'
  ]
}
