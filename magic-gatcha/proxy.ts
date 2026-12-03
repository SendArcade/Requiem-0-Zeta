import { NextResponse, type NextRequest } from 'next/server'

export function proxy(request: NextRequest) {
  if (process.env.LANDING_PAGE_ONLY !== 'true') {
    return NextResponse.next()
  }

  return NextResponse.redirect(new URL('/', request.url))
}

export const config = {
  // Match every current and future page while leaving the landing page, APIs,
  // Next.js internals, and public files available.
  matcher: ['/((?!api|_next|.*\\..*$).+)'],
}
