> ℹ️ Ce dépôt contient aussi **NFC Porte-clés**, une extension WordPress pour gérer
> des porte-clés à tag NFC (fichier prêt à installer : `nfc-porte-cles.zip`).
> Voir [`nfc-porte-cles/README.md`](nfc-porte-cles/README.md).

# Mon Budget 💰

Application web progressive (PWA) de gestion de budget personnel, en français québécois.
100 % gratuite, aucun compte, aucun serveur : toutes les données restent sur ton appareil
(IndexedDB). Pensée mobile-first pour iPhone (Safari, ajoutée à l'écran d'accueil).

## Fonctionnalités

- 🧙 **Assistant de démarrage** : 4 questions → budget mensuel suggéré par catégorie,
  ajustable avant confirmation. Relançable depuis les réglages.
- 🧾 **Transactions** : ajout rapide (bouton + flottant, formulaire en bottom sheet),
  liste groupée par jour, navigation par mois, changement de catégorie en un tap,
  suppression avec confirmation. Montants en fr-CA (CAD).
- 📄 **Import CSV KOHO** : détection flexible des colonnes (date / description / amount
  ou debit / credit), virgule décimale, catégorisation automatique par mots-clés de
  marchands québécois, déduplication (date + description + montant), résumé d'import.
- 📊 **Sommaire** : « Il te reste X $ », jauge verte → ambre (85 %) → rouge (dépassé),
  revenus vs dépenses, progression par catégorie.
- 🔎 **Analyse « Où optimiser? »** : dépenses récurrentes (même marchand ≥ 3 fois),
  top 10 des marchands, dépenses vs budget sur 3 mois avec tendance, suggestions
  concrètes générées par règles — 100 % local et gratuit.
- ✨ **Analyse IA (optionnelle)** : avec une clé API Anthropic dans les réglages, envoie
  un résumé agrégé (jamais les transactions brutes) à Claude pour des recommandations
  personnalisées. L'app fonctionne parfaitement sans.
- 💾 **Sauvegarde** : export/réimport JSON, effacement total avec double confirmation.
- 📴 **Hors-ligne complet** après le premier chargement (service worker).

## Lancer en local

```bash
npm install
npm run dev
```

## Bâtir et vérifier

```bash
npm run build
npm run preview
```

## Déployer gratuitement (Vercel recommandé)

**Option A — import GitHub (le plus simple) :**
1. Pousse ce dépôt sur GitHub.
2. Va sur [vercel.com](https://vercel.com), crée un compte gratuit (connexion GitHub).
3. « Add New → Project » → choisis le dépôt → Vercel détecte Vite automatiquement
   (build : `npm run build`, output : `dist`) → « Deploy ».
4. Tu obtiens une URL `https://ton-projet.vercel.app`. Chaque push redéploie.

**Option B — CLI :**
```bash
npm i -g vercel
vercel        # première fois : suivre les questions
vercel --prod
```

**Alternative GitHub Pages :** ajoute `base: '/nom-du-repo/'` dans `vite.config.ts`,
puis publie le dossier `dist` sur la branche `gh-pages`.

## Installer sur iPhone

1. Ouvre l'URL de l'app dans **Safari**.
2. Bouton **Partager** (carré avec flèche).
3. **« Sur l'écran d'accueil »** → Ajouter.

L'app s'ouvre alors plein écran, fonctionne hors-ligne, et garde tes données localement.

## Stack

React + Vite + TypeScript · vite-plugin-pwa · idb (IndexedDB) · PapaParse ·
CSS maison (palette crème/pétrole, Archivo pour les chiffres) · SDK Anthropic
(chargé dynamiquement, seulement si l'analyse IA est utilisée).
