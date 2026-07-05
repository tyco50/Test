const cadFormat = new Intl.NumberFormat('fr-CA', {
  style: 'currency',
  currency: 'CAD',
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});

const cadFormatRound = new Intl.NumberFormat('fr-CA', {
  style: 'currency',
  currency: 'CAD',
  minimumFractionDigits: 0,
  maximumFractionDigits: 0,
});

export function formatCAD(amount: number): string {
  return cadFormat.format(amount);
}

export function formatCADRound(amount: number): string {
  return cadFormatRound.format(amount);
}

const dayFormat = new Intl.DateTimeFormat('fr-CA', {
  weekday: 'long',
  day: 'numeric',
  month: 'long',
});

const monthFormat = new Intl.DateTimeFormat('fr-CA', {
  month: 'long',
  year: 'numeric',
});

/** « lundi 3 mars » à partir d'une date yyyy-mm-dd (fuseau local). */
export function formatDay(isoDate: string): string {
  const [y, m, d] = isoDate.split('-').map(Number);
  const label = dayFormat.format(new Date(y, m - 1, d));
  return label.charAt(0).toUpperCase() + label.slice(1);
}

/** « mars 2026 » à partir d'un mois yyyy-mm. */
export function formatMonth(monthKey: string): string {
  const [y, m] = monthKey.split('-').map(Number);
  const label = monthFormat.format(new Date(y, m - 1, 1));
  return label.charAt(0).toUpperCase() + label.slice(1);
}
