import type { CategoryId } from '../types';

/** Retire les accents et met en minuscules pour comparer les noms de marchands. */
export function normalizeMerchant(text: string): string {
  return text
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim();
}

const KEYWORDS: Array<[CategoryId, string[]]> = [
  [
    'epicerie',
    ['maxi', 'iga', 'metro', 'super c', 'costco', 'walmart', 'provigo'],
  ],
  [
    'resto',
    [
      'tim horton',
      'mcdonald',
      'st-hubert',
      'st hubert',
      'subway',
      'a&w',
      'cafe',
      'ashton',
      'normandin',
    ],
  ],
  [
    'auto',
    [
      'esso',
      'shell',
      'petro-canada',
      'petro canada',
      'ultramar',
      'crevier',
      'harnois',
      'canadian tire',
      'saaq',
    ],
  ],
  [
    'logement',
    ['hydro', 'videotron', 'bell', 'telus', 'fizz', 'koodo', 'ebox', 'assurance'],
  ],
  [
    'abonnements',
    [
      'netflix',
      'spotify',
      'disney',
      'apple.com',
      'crave',
      'youtube',
      'icloud',
      'amazon prime',
    ],
  ],
  [
    'sante',
    ['pharmaprix', 'jean coutu', 'uniprix', 'familiprix', 'brunet', 'econofitness'],
  ],
  [
    'projets',
    [
      'home depot',
      'rona',
      'canac',
      'bmr',
      'patrick morin',
      'princess auto',
      'amazon',
      'digikey',
    ],
  ],
];

/**
 * Catégorise une transaction par mots-clés de marchands québécois.
 * L'ordre des règles compte : « amazon prime » (abonnements) est testé
 * avant « amazon » (projets/atelier).
 */
export function categorize(description: string): CategoryId {
  const text = normalizeMerchant(description);
  for (const [category, words] of KEYWORDS) {
    for (const word of words) {
      if (text.includes(word)) return category;
    }
  }
  return 'autre';
}
