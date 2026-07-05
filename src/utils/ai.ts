import type { Analyse } from './analyse';
import type { Budgets } from '../types';
import { CATEGORY_MAP } from '../categories';

export interface AiRecommendation {
  titre: string;
  detail: string;
  economie_annuelle_estimee?: number;
}

/**
 * Analyse IA optionnelle : envoie un résumé agrégé (jamais les transactions
 * brutes complètes) à l'API Messages d'Anthropic. Nécessite la clé API
 * fournie par l'utilisateur dans les réglages.
 */
export async function analyseIA(
  apiKey: string,
  analyse: Analyse,
  budgets: Budgets,
): Promise<AiRecommendation[]> {
  // Import dynamique pour garder le SDK hors du bundle principal
  const { default: Anthropic } = await import('@anthropic-ai/sdk');

  const client = new Anthropic({
    apiKey,
    dangerouslyAllowBrowser: true,
  });

  // Résumé agrégé seulement : catégories, tendances, récurrents — pas de liste brute
  const resume = {
    budgets_mensuels: Object.fromEntries(
      Object.entries(budgets).map(([k, v]) => [
        CATEGORY_MAP[k as keyof typeof CATEGORY_MAP]?.label ?? k,
        v,
      ]),
    ),
    depenses_par_categorie_3_mois: analyse.trends.map((t) => ({
      categorie: CATEGORY_MAP[t.category].label,
      budget: t.budget,
      par_mois: t.byMonth.map((m) => Math.round(m.spent)),
      tendance: t.trend,
    })),
    marchands_recurrents: analyse.recurring.slice(0, 10).map((r) => ({
      marchand: r.merchant,
      fois: r.count,
      par_mois: Math.round(r.monthlyAvg),
    })),
  };

  const schema = {
    type: 'object',
    properties: {
      recommandations: {
        type: 'array',
        items: {
          type: 'object',
          properties: {
            titre: { type: 'string' },
            detail: { type: 'string' },
            economie_annuelle_estimee: { type: 'number' },
          },
          required: ['titre', 'detail'],
          additionalProperties: false,
        },
      },
    },
    required: ['recommandations'],
    additionalProperties: false,
  } as const;

  const response = await client.messages.create({
    model: 'claude-sonnet-4-6',
    max_tokens: 2048,
    system:
      'Tu es un conseiller budgétaire québécois, amical et direct. Tu réponds en français québécois. ' +
      'À partir du résumé agrégé fourni, donne 3 à 5 recommandations concrètes et chiffrées pour optimiser le budget. ' +
      'Sois spécifique aux montants fournis, pas de généralités.',
    output_config: {
      format: { type: 'json_schema', schema: schema as unknown as Record<string, unknown> },
    },
    messages: [
      {
        role: 'user',
        content: `Voici mon résumé budgétaire des 3 derniers mois (montants en $ CAD) :\n${JSON.stringify(
          resume,
          null,
          2,
        )}`,
      },
    ],
  });

  const textBlock = response.content.find((b) => b.type === 'text');
  if (!textBlock || textBlock.type !== 'text') {
    throw new Error('Réponse inattendue de l’API.');
  }
  const parsed = JSON.parse(textBlock.text) as { recommandations: AiRecommendation[] };
  return parsed.recommandations;
}
