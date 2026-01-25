/**
 * Next.js Middleware
 * x402 payment protocol is handled in API routes for peer-to-peer agent payments
 */

import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";

export function middleware(request: NextRequest) {
  // x402 payment verification is handled in service-agent-service.ts
  // using direct EIP-712 signature verification (no third-party facilitator)
  return NextResponse.next();
}

export const config = {
  matcher: [
    /*
     * Match all request paths except:
     * - _next/static (static files)
     * - _next/image (image optimization files)
     * - favicon.ico (favicon file)
     */
    "/((?!_next/static|_next/image|favicon.ico).*)",
  ],
};
