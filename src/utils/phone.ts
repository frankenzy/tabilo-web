const IVORIAN_PREFIX = '+225';

export function formatPhone(phone: string): string {
  const localDigits = phone.replace(IVORIAN_PREFIX, '');
  return `${IVORIAN_PREFIX} ${localDigits.match(/\d{2}/g)?.join(' ') ?? localDigits}`;
}
