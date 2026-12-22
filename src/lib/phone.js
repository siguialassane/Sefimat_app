/** Normalise les numéros ivoiriens en format international pour les comptes. */
export function normalizePhone(value) {
  const input = String(value || '').trim();
  if (!/^[+\d\s().-]+$/.test(input)) return null;
  let digits = input.replace(/\D/g, '');
  if (digits.startsWith('00')) digits = digits.slice(2);
  if (digits.length === 10) digits = `225${digits}`;
  if (!/^225\d{10}$/.test(digits)) return null;
  return `+${digits}`;
}
