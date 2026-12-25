'use client';

import { useCallback, useEffect, useState } from 'react';
import { Input } from '@/components/ui';
import { authApi } from '@/services/api';
import { applyLinkMemory, forgetLink, normalizeCode, percent, referralEntry, rememberedLink, rememberLink, type ReferralEntry } from '@/utils/referral';

type Check = { status: 'unchecked' } | { status: 'valid'; discountRateBps: number } | { status: 'invalid' };

export function ReferralCodeField({ onChange }: { onChange: (entry: ReferralEntry | null) => void }) {
  const [code, setCode] = useState('');
  const [check, setCheck] = useState<Check>({ status: 'unchecked' });

  const update = useCallback(
    (value: string) => {
      setCode(value.toUpperCase());
      setCheck({ status: 'unchecked' });
      onChange(referralEntry(value, rememberedLink()));
    },
    [onChange],
  );

  const verify = useCallback(async (value: string) => {
    const wanted = normalizeCode(value);
    if (!wanted) return null;
    try {
      const result = await authApi.checkReferralCode(wanted);
      setCheck(result.valid ? { status: 'valid', discountRateBps: result.discountRateBps } : { status: 'invalid' });
      return result;
    } catch {
      // Vérification impossible (réseau, limite atteinte) : l'API tranchera à l'inscription.
      return null;
    }
  }, []);

  useEffect(() => {
    const clicked = new URLSearchParams(window.location.search).get('code');
    if (clicked) rememberLink(clicked);
    const link = rememberedLink();
    if (!link) return;
    update(link.code);
    void verify(link.code).then((result) => {
      if (!result) return;
      applyLinkMemory(link, result.linkMemoryDays);
      if (rememberedLink()) return;
      forgetLink();
      update('');
    });
  }, [update, verify]);

  return (
    <Input
      label="Code de parrainage (facultatif)"
      name="referralCode"
      autoComplete="off"
      autoCapitalize="characters"
      maxLength={12}
      value={code}
      onChange={(event) => update(event.target.value)}
      onBlur={() => void verify(code)}
      error={check.status === 'invalid' ? 'Ce code n’est pas valide. Corrigez-le, ou continuez sans réduction.' : undefined}
      hint={check.status === 'valid' && check.discountRateBps > 0 ? `${percent(check.discountRateBps)} de réduction sur votre premier paiement.` : undefined}
    />
  );
}
