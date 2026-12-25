import { NextRequest } from 'next/server';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { middleware } from '@/middleware';

const SECRET = 'secret-de-relais-de-test-assez-long-0001';

function relayedHeaders(headers: Record<string, string>) {
  const response = middleware(new NextRequest('https://tabilo.test/api/v1/auth/register', { headers }));
  return {
    secret: response.headers.get('x-middleware-request-x-tabilo-relay-secret'),
    clientIp: response.headers.get('x-middleware-request-x-tabilo-client-ip'),
  };
}

describe('relais de l’adresse du visiteur vers l’API', () => {
  afterEach(() => vi.unstubAllEnvs());

  it('transmet l’adresse du visiteur et remplace celle qu’il aurait forgée', () => {
    vi.stubEnv('API_RELAY_SECRET', SECRET);
    expect(relayedHeaders({ 'x-forwarded-for': '160.154.1.1', 'x-tabilo-client-ip': '1.2.3.4' })).toEqual({ secret: SECRET, clientIp: '160.154.1.1' });
  });

  it('ne transmet rien sans secret configuré', () => {
    vi.stubEnv('API_RELAY_SECRET', '');
    expect(relayedHeaders({ 'x-forwarded-for': '160.154.1.1' })).toEqual({ secret: null, clientIp: null });
  });
});
