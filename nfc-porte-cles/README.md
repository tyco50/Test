# NFC Porte-clés — extension WordPress 🔑

Extension WordPress pour gérer des porte-clés à tag NFC **sans jamais avoir à réécrire
les tags** : chaque tag est encodé une seule fois avec une adresse unique
(`votresite.com/pc/CODE`), puis c'est le site qui décide vers quel lien chaque
porte-clé redirige. Vos vendeuses configurent tout depuis leur téléphone —
**iPhone ou Android**, aucune app à installer.

## Comment ça marche

1. **Vous (une fois par tag)** : générez des codes dans l'admin WordPress, puis
   encodez chaque adresse dans un tag avec l'app gratuite **NFC Tools** (~20 s/tag).
2. **La vendeuse (à la vente)** : elle scanne le porte-clé avec son téléphone →
   la page « Configurer ce porte-clé » s'ouvre → elle entre le nom du client,
   le lien voulu (Instagram, page perso, etc.) et le **NIP de la boutique** → Enregistrer.
3. **Le client** : chaque scan du porte-clé redirige instantanément vers son lien.
   Le lien reste modifiable en tout temps (rescanner avec `?modifier` à la fin de
   l'adresse, ou via l'admin).

## Installation

1. Téléchargez `nfc-porte-cles.zip` (à la racine de ce dépôt).
2. Dans WordPress : **Extensions → Ajouter → Téléverser une extension** → choisissez
   le zip → **Installer** → **Activer**.
3. Allez dans **Porte-clés NFC → Réglages** et définissez le **NIP de la boutique**
   (le code secret que vos vendeuses utiliseront).
4. Allez dans **Porte-clés NFC** → **Générer** pour créer vos premiers codes.
5. Suivez l'onglet **Aide (encoder les tags)** pour l'encodage initial des tags.

> Si les adresses `/pc/CODE` donnent une erreur 404 après l'activation, allez dans
> **Réglages → Permaliens** et cliquez simplement **Enregistrer** (ça rafraîchit les
> règles d'URL). Les permaliens ne doivent pas être réglés sur « Simple ».

## Fonctionnalités

- Page de configuration mobile, en français, protégée par NIP (haché, avec
  limitation des tentatives).
- Redirection instantanée + compteur de scans par porte-clé.
- Admin : génération de codes en lot, liste complète, modification, suppression,
  export CSV.
- Codes courts (6 caractères) sans caractères ambigus — tiennent sur les tags
  NTAG213 les moins chers.
- Aucun service externe, aucune donnée envoyée ailleurs que sur votre site.

## Prérequis

- WordPress auto-hébergé (permaliens activés), PHP 7.4+.
- Tags NFC de type NTAG213/215/216.
- L'app gratuite **NFC Tools** (iPhone/Android) pour l'encodage initial uniquement.
