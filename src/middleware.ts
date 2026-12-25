import { NextResponse, type NextRequest } from 'next/server';

/** Sans cette adresse, l'API voit celle de Vercel pour tous les visiteurs, qui partagent alors les mêmes limites de débit. */
export function middleware(request: NextRequest) {
  const relaySecret = process.env.API_RELAY_SECRET;
  const clientIp = request.headers.get('x-forwarded-for')?.split(',')[0].trim();
  if (!relaySecret || !clientIp) return NextResponse.next();

  const headers = new Headers(request.headers);
  headers.set('x-tabilo-relay-secret', relaySecret);
  headers.set('x-tabilo-client-ip', clientIp);
  return NextResponse.next({ request: { headers } });
}

export const config = { matcher: '/api/:path*' };
