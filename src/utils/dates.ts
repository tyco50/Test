/** Mois courant au format yyyy-mm (fuseau local). */
export function currentMonthKey(): string {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
}

/** Date du jour au format yyyy-mm-dd (fuseau local). */
export function todayISO(): string {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(
    now.getDate(),
  ).padStart(2, '0')}`;
}

export function monthKeyOf(isoDate: string): string {
  return isoDate.slice(0, 7);
}

/** Décale un mois yyyy-mm de `delta` mois. */
export function shiftMonth(monthKey: string, delta: number): string {
  const [y, m] = monthKey.split('-').map(Number);
  const d = new Date(y, m - 1 + delta, 1);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
}

/** Les `n` derniers mois incluant le mois courant, du plus ancien au plus récent. */
export function lastMonths(n: number): string[] {
  const current = currentMonthKey();
  const result: string[] = [];
  for (let i = n - 1; i >= 0; i--) {
    result.push(shiftMonth(current, -i));
  }
  return result;
}
