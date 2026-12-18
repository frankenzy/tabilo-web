import { describe, expect, it } from 'vitest';
import nextConfig from '../next.config';

describe('En-têtes de sécurité', () => {
  it('CA-027-10 — le navigateur peut demander la position (zone de l’établissement), caméra et micro restent fermés', async () => {
    const rules = await nextConfig.headers!();
    const policy = rules.find((rule) => rule.source === '/(.*)')!.headers.find((header) => header.key === 'Permissions-Policy')!.value;
    expect(policy).toContain('geolocation=(self)');
    expect(policy).toContain('camera=()');
    expect(policy).toContain('microphone=()');
  });
});
