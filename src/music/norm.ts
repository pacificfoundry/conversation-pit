/** Lowercase letters and digits only, for matching titles across services ("Ready To Die" = "ready to die"). */
export function norm(s: string): string {
  return s.toLowerCase().normalize('NFKD').replace(/&/g, 'and').replace(/[^a-z0-9]/g, '');
}
