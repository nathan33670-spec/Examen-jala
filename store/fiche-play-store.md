# Fiche Play Store — Prépa JA Badminton

Tout ce qu'il faut pour remplir la Play Console (identifiant de l'application : `fr.corsicajack.prepajala`).
Les visuels se régénèrent avec `node scripts/store_assets.mjs` ; les captures sont prises dans l'application.

## Visuels (dossier `store/`)

| Élément Play Console | Fichier | Format |
|---|---|---|
| Icône de l'application | `icone-512.png` | 512 × 512, PNG, carré plein sans coins arrondis ni ombre (Google applique son masque) |
| Image de présentation | `banniere-1024x500.png` | 1024 × 500, PNG |
| Sources modifiables | `source/icone.svg`, `source/banniere.html` | régénérées par `node scripts/store_assets.mjs` |
| Captures d'écran (téléphone) | `captures/01-preferences.png` … `08-parcours-arbitre.png` | 1080 × 1920 (9:16), 8 captures |

Captures, dans l'ordre conseillé : accueil (02), question (03), correction (04), examen blanc (05),
parcours arbitre (08), règlements (06), préférences (01), ressources (07).

## Textes

**Nom de l'application** (20/30 caractères)

```
Prépa JA – Badminton
```

**Description courte** (80/80 caractères)

```
Préparez les examens de juge-arbitre et d'arbitre de badminton, même hors ligne.
```

**Description complète** (1844/4000 caractères)

```
Prépa JA aide les candidats à préparer les examens d'officiel technique de badminton : juge-arbitre de ligue accrédité (JALA) et arbitre de ligue accrédité (ALA).

PLUS DE 2 300 QUESTIONS CORRIGÉES
Chaque question est rédigée à partir des textes officiels. Vous répondez d'abord ; la correction s'affiche ensuite en entier : réponse attendue, explication, référence de l'article et extrait du texte officiel.

UN ENTRAÎNEMENT DIRECT
• Lancez une série en un seul appui, sur vos priorités ou sur un domaine précis.
• Juge-arbitre : avant la compétition (règlement particulier, échéancier, tableaux), pendant la compétition, après la compétition (rapport), RGC, logiciel BadNet, règlements de votre ligue.
• Arbitre : règles du jeu, arbitrage et annonces, juge de ligne.
• Pas de répétition : les questions déjà maîtrisées reviennent seulement au bon moment, vos erreurs plus vite.
• « Mes erreurs » pour retravailler les questions ratées.

EN COMPÉTITION : LE MODE LIVE DU JUGE-ARBITRE
• Assistant réglementaire : posez votre question, l'application retrouve les articles utiles dans tous les règlements, même hors ligne.
• IA au choix avec votre propre clé (Claude, Gemini, Mistral, OpenAI, OpenRouter ou IA locale) : réponse courte qui cite les articles.
• Minuteurs : temps de repos, appel et forfait, préparation, intervalles, avec alerte sonore et vibration.
• Journal du juge-arbitre horodaté pour rédiger le rapport, classement de poule à partir des scores réels.

EXAMENS BLANCS
Conditions d'examen chronométrées, seuil de réussite, correction détaillée et résultats par thème.

RÈGLEMENTS CONSULTABLES HORS LIGNE
Guide du Badminton, Règles officielles du badminton et règlements de votre ligue (Île-de-France, Nouvelle-Aquitaine), avec recherche. Fiches de synthèse, glossaire, cas pratiques et outils du juge-arbitre (classement de poule, dimensionnement d'une compétition, check-lists).

À VOTRE RYTHME
Au premier lancement, indiquez votre parcours, votre niveau, vos priorités et votre ligue : les séries s'adaptent. Les questions se mettent à jour automatiquement dès qu'une connexion est disponible.

RESPECT DE LA VIE PRIVÉE
Aucun compte, aucune publicité : votre progression et votre journal restent sur votre téléphone. L'assistant IA est facultatif et n'envoie vos questions qu'au service que vous avez choisi.

Application indépendante, non éditée par la Fédération Française de Badminton ni par les ligues. Seuls les textes officiels font foi.
```

## Informations de la fiche

- **Catégorie** : Éducation · **Tags** : Éducation, Sports, Révision d'examens
- **Adresse e-mail de contact** : à renseigner (obligatoire dans la Play Console)
- **Site web** : https://nathan33670-spec.github.io/Examen-jala/
- **Règles de confidentialité** : https://nathan33670-spec.github.io/Examen-jala/confidentialite.html

## Configurer votre application (réponses)

- **Accès à l'application** : toutes les fonctionnalités sont accessibles sans restriction (aucun identifiant).
- **Annonces** : l'application ne contient pas d'annonces.
- **Classification du contenu** : catégorie « Référence, actualités ou éducation » ; aucune violence, aucun contenu sexuel, aucun langage grossier, aucune substance, aucun jeu d'argent, pas d'interaction entre utilisateurs, pas de partage de position, pas d'achats numériques.
- **Public cible** : 16-17 ans et 18 ans et plus (candidats aux examens d'officiels) ; l'application n'est pas destinée aux enfants.
- **Sécurité des données** : l'éditeur ne collecte aucune donnée ; préférences, progression et journal restent sur l'appareil ; pas de suppression de compte à proposer (aucun compte). Depuis la 1.4.0, l'assistant IA facultatif envoie, à la demande de l'utilisateur, sa question et des extraits de règlement au service d'IA qu'il a lui-même configuré : par prudence, déclarer « Autre contenu généré par l'utilisateur » comme collecté, facultatif, chiffré en transit, utilisé pour une fonctionnalité de l'application, non partagé à des fins publicitaires.
- **Application gouvernementale** : non · **Fonctionnalités financières** : aucune · **Santé** : non.

## Note de version (première publication)

```
Première version : plus de 2 300 questions corrigées pour préparer les examens de juge-arbitre (JALA) et d'arbitre (ALA), examens blancs, règlements consultables hors ligne et questions propres à votre ligue.
```

## Note de version 1.4.0

```
Nouveau mode Compétition pour le juge-arbitre : assistant réglementaire (avec l'IA de votre choix et votre propre clé : Claude, Gemini, Mistral, OpenAI, OpenRouter ou IA locale), minuteurs avec alerte, journal horodaté pour le rapport et classement de poule à partir des scores réels.
```
