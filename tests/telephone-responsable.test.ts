import { describe, expect, it } from 'vitest';
import { profileSchema, registerSchema } from '@/contracts';
import { formatPhone } from '@/utils/phone';

const REGISTRATION = {
  organizationName: 'Chez Awa SARL', establishmentName: 'Chez Awa', firstName: 'Awa', lastName: 'Koné', email: 'awa@example.ci', password: 'Motdepasse-solide-1',
};

describe('Spec 055 — téléphone du responsable', () => {
  it('CA-055-02 — inscription bloquée sans téléphone', () => {
    const parsed = registerSchema.safeParse({ ...REGISTRATION, phone: '' });
    expect(parsed.success).toBe(false);
    expect(parsed.error?.issues[0]).toMatchObject({ path: ['phone'], message: 'Numéro ivoirien à 10 chiffres.' });
  });

  it('CA-055-03 — formats acceptés, réduits aux 10 chiffres', () => {
    for (const phone of ['07 08 09 10 11', '+225 07 08 09 10 11', '00225 0708091011', '07.08.09.10.11']) {
      expect(registerSchema.parse({ ...REGISTRATION, phone }).phone).toBe('0708091011');
    }
  });

  it('CA-055-04 et CA-055-08 — formats refusés', () => {
    for (const phone of ['0708 0910', '+33 6 12 34 56 78', '07 08 09 10 1a', '', '123']) {
      expect(profileSchema.safeParse({ phone }).success).toBe(false);
    }
  });

  it('CA-055-05 et CA-055-07 — affichage par paires après l’indicatif', () => {
    expect(formatPhone('+2250708091011')).toBe('+225 07 08 09 10 11');
  });
});
