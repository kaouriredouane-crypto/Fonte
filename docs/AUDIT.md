# Audit de Fonte — 19 décembre 2026

Audit fait sur le code de la branche actuelle, avec l'app lancée dans un iPhone 13 simulé (Chromium), des données de test (24 séances) et des tests ciblés.

Repères de gravité : **P0** à corriger tout de suite · **P1** important · **P2** confort / finition.

---

## 1. Ce qui est déjà bien

- Architecture simple et saine : fichiers statiques, pas de dépendance réseau, aucun traqueur, aucune requête externe dans le code de l'app.
- Saisie d'une série rapide : valeurs de la dernière fois en grisé, validation en un geste, record détecté en direct.
- Base visuelle cohérente : thème sombre, dégradé orange-rose, chiffres à chasse fixe, feuilles qui glissent du bas.
- Bonne idée de fond avec la photo (reconnaissance apprise sur ses propres machines, 100 % local).
- `prefers-reduced-motion` respecté.

---

## 2. Bugs constatés

| # | Gravité | Problème | Détail |
|---|---|---|---|
| B1 | P1 | **Les points et la zone colorée de la courbe de progression sont invisibles** | `.pt` et `.area` partent de `opacity: 0` et l'animation `fade` ne définit que `from { opacity: 0 }` : elle finit donc… à 0. Seule la ligne s'affiche. Vérifié en capture. |
| B2 | P1 | **Les retours haptiques ne marchent pas sur iPhone** | Tout repose sur `navigator.vibrate`, qui n'existe pas dans Safari iOS. Aucune vibration à la validation d'une série, à un record ou à la fin du repos. |
| B3 | P1 | **Le bip de fin de repos peut rester muet** | Le contexte audio n'est débloqué qu'une fois ; iOS le suspend quand l'app passe en arrière-plan, et `resume()` n'est pas attendu avant de jouer le son. En mode silencieux, le son est coupé (pas de `navigator.audioSession`). |
| B4 | P2 | Boutons du bandeau d'accueil coupés sur 2 lignes | « Séance libre » et « Par photo » passent à la ligne sur un écran de 390 px (iPhone 13/14/15). |
| B5 | P2 | L'écran peut se verrouiller en pleine séance | Pas de Wake Lock : en repos, l'écran s'éteint et le chrono n'est plus visible. |
| B6 | P2 | Fermer une feuille d'un glissement ne déclenche pas `onClose` | Le geste de swipe retire la feuille sans passer par `closeSheet()`. |
| B7 | P2 | Supprimer un exercice perso abîme l'historique | Les séances passées affichent « Exercice supprimé » classé en Abdos. Il faudrait archiver au lieu de supprimer. |
| B8 | P2 | Hauteurs en `100vh` | Sur iOS, `100vh` ne tient pas compte des barres de Safari ; `100dvh` est fait pour ça. |
| B9 | P2 | Écrasement possible des données | À la fermeture, l'app réécrit tout son état en mémoire. Si deux fenêtres sont ouvertes (Safari + app installée), la dernière fermée efface les changements de l'autre. Constaté pendant les tests. |

---

## 3. Sécurité et confidentialité

| # | Gravité | Problème | Détail et correction proposée |
|---|---|---|---|
| S1 | **P0** | **Un fichier de sauvegarde piégé exécute du code** | Plusieurs valeurs sont injectées dans le HTML sans échappement : couleur de programme (`style="background:${p.color}"`), identifiants (`data-id`), répétitions (`${s.r}`). **Testé : un programme dont la couleur contient `"><img onerror=…>` exécute le script au démarrage.** Quelqu'un qui t'envoie « sa sauvegarde » ou « son programme » pourrait lire et effacer tes données. → Valider strictement le fichier à l'import (schéma, types, couleurs en `#RRGGBB`, nombres bornés) et échapper toutes les valeurs, y compris dans les attributs. |
| S2 | P1 | Pas de politique de sécurité du contenu (CSP) | Une CSP en `<meta>` bloquerait tout script injecté et toute connexion sortante : `default-src 'self'`, `connect-src 'self'`, `worker-src 'self' blob:`, `script-src 'self' 'wasm-unsafe-eval'`, etc. C'est le filet de sécurité derrière S1. |
| S3 | P1 | Repli silencieux vers un CDN externe | Tesseract.js contient des adresses `cdn.jsdelivr.net` par défaut. Si un chemin local échoue, il irait les chercher en ligne. La CSP (`connect-src 'self'`) le rendrait impossible, ce qui garantit le « 100 % sur le téléphone ». |
| S4 | P1 | **Risque de perte des données** | Tout est dans `localStorage` (≈ 5 Mo max). Dans Safari (hors app installée), iOS efface les données d'un site non visité depuis 7 jours. Aucun rappel de sauvegarde. → Passer à IndexedDB, rappeler d'exporter (ex. toutes les 2 semaines), afficher la date de la dernière sauvegarde. |
| S5 | P2 | Sauvegardes en clair | Le fichier exporté contient tout l'historique sportif lisible par quiconque y accède (iCloud, mail…). → Option de chiffrement par mot de passe (AES-GCM via WebCrypto, intégré au navigateur, gratuit). |
| S6 | P2 | Import sans garde-fou | Pas de limite de taille, empreintes photo importées sans vérification (une valeur invalide casse la reconnaissance). Pas de sauvegarde automatique avant de remplacer les données. → Valider, et garder une copie de l'état précédent pour pouvoir annuler l'import. |
| S7 | P2 | `user-scalable=no` | Empêche le zoom (accessibilité). Les champs sont déjà en 16 px, donc pas de zoom automatique : on peut retirer cette restriction. |

Points vérifiés et sains : aucun envoi de données, service worker limité au même domaine et aux requêtes GET, bibliothèques locales sous licence Apache 2.0, dépôt public sans aucune donnée personnelle.

---

## 4. Performance

- `lastSetsFor()` trie tout l'historique **à chaque ligne de série** affichée (via `placeholderFor`). Avec 300+ séances, l'écran de séance va ramer. → Index en mémoire (dernières séries et records par exercice), recalculé une fois par séance.
- `exById()` reconstruit la liste des 69+ exercices à chaque appel. → Table de correspondance.
- Les modèles photo (18 Mo) ne sont téléchargés qu'à la première utilisation : si tu n'as jamais pris de photo avec du réseau, la fonction est indisponible hors ligne. → Bouton « Préparer la photo hors ligne » dans les réglages.

## 5. Accessibilité

- Texte tertiaire `#6B6B7B` sur les cartes : contraste 3,4:1 (minimum recommandé 4,5:1).
- Le numéro de série (qui ouvre un menu) est un `div`, pas un bouton ; les feuilles n'ont pas `aria-modal` ni de gestion du focus.
- Pas de libellé de l'heure de fin du repos pour VoiceOver (`aria-live`).

---

## 6. UI, UX et animations : propositions

Sources d'inspiration (principes, pas copie) : la vitesse de saisie de Hevy et Strong, la carte musculaire de Fitbod, les célébrations d'Apple Fitness, la finition des mouvements de Linear et Things, et le style « verre » d'iOS 26.

**Mouvement**
1. **Transitions entre écrans natives** (View Transitions, gérées par Safari 18+) : l'onglet glisse, la carte d'un exercice s'agrandit pour devenir sa fiche (élément partagé), la carte de séance de l'historique s'ouvre en place.
2. **Physique à ressort** sur les feuilles : suivent le doigt, effet élastique en haut, fermeture selon la vitesse du geste et pas seulement la distance.
3. **Chiffres qui défilent** (style compteur) pour le volume, les stats de la semaine, le chrono de repos et le score du 1RM.
4. **Indicateur d'onglet qui se déplace** (pastille lumineuse qui glisse d'un onglet à l'autre).
5. **Validation de série** : balayage vers la droite pour valider, vers la gauche pour supprimer ; onde verte qui traverse la ligne ; la carte se replie quand l'exercice est fini et la suivante remonte.
6. **Record** : la ligne s'illumine en or avec un reflet qui passe, le badge PR « tombe » en place, médaille 3D sur l'écran de fin.
7. **Repos en pastille « île dynamique »** en haut de l'écran : se réduit pendant que tu fais défiler, s'étend au toucher, anneau qui pulse les 5 dernières secondes, fond qui vire au vert à la fin.
8. **Retour haptique réel sur iPhone** via l'astuce de l'interrupteur natif (`<input type="checkbox" switch>`, iOS 18+), seule méthode connue pour faire vibrer un iPhone depuis le web.

**Écrans**
9. **Accueil** : programme du jour mis en avant (« Aujourd'hui : Pull », selon la rotation), anneaux hebdomadaires (séances, volume, régularité) à la place des 3 cases.
10. **Silhouette musculaire** avant/arrière colorée selon les muscles travaillés cette semaine et leur récupération : l'effet « wow » principal, et utile.
11. **Courbes** : points visibles (B1), balayage du doigt avec bulle qui suit et petit retour haptique à chaque point, période (1 mois / 3 mois / 1 an / tout), ligne de tendance.
12. **Historique** : jours et mois sur la carte d'activité, toucher une case ouvre la séance.
13. **Écran de fin** : récap animé carte par carte, comparaison avec la séance précédente (+ 4 % de volume), image à partager générée sur le téléphone.
14. **Annuler plutôt que confirmer** : supprimer une série ou un exercice → toast « Annuler » pendant 5 s au lieu d'une fenêtre de confirmation.
15. **Effet verre** cohérent (barre d'onglets, en-tête, repos), lumière d'ambiance qui reprend la couleur du programme en cours.

---

## 7. Fonctionnalités : propositions pour une app premium

**Entraînement**
- **Coach de progression hors ligne** : propose la charge du jour (double progression : si toutes les séries ont atteint le haut de la fourchette, +2,5 kg ; sinon même charge, plus de répétitions). Affiché en grisé à la place des valeurs de la dernière fois.
- **Types de séries** : échauffement (non comptée dans les records), série principale, dégressive, jusqu'à l'échec, plus le RPE ou RIR (effort ressenti) en option.
- **Séries d'échauffement calculées automatiquement** à partir de la charge de travail.
- **Superséries** (deux exercices enchaînés, repos après le second).
- **Calculateur de disques** : « 90 kg = barre 20 + 25 + 10 de chaque côté », selon tes disques.
- **Repos propre à chaque exercice** (3 min au squat, 60 s aux élévations).
- **Note permanente par machine** (« siège cran 4, dossier 2 ») affichée à chaque séance, en plus de la note du jour.
- Kilos ou livres, au choix.

**Suivi**
- **Volume par muscle et par semaine** comparé à une cible (10 à 20 séries), avec la silhouette.
- **Poids de corps et mensurations**, avec courbe.
- **Planning** : rotation des programmes (Push → Pull → Jambes), objectif de séances par semaine.
- **Bilan de l'année** animé façon « rétrospective » (tonnes soulevées, records, régularité).

**Données**
- IndexedDB, rappel de sauvegarde, sauvegarde chiffrée, import d'un programme partagé par un ami (validé, sans risque).
- Export CSV pour un tableur.

---

## 8. Plan proposé

| Lot | Contenu | Effort | État |
|---|---|---|---|
| **1. Socle sûr** | S1 à S4, S6, B1, B3, B6, B8, B9, performance | court | fait |
| **2. Sensations** | haptique iPhone, Wake Lock, transitions, ressorts, compteurs, pastille de repos, balayage des séries, annuler | moyen | fait (avec le Bilan) |
| **3. Coach** | progression proposée, types de séries, échauffement, disques, repos par exercice, notes machine, kg/lb | moyen | fait |
| **4. Wow** | silhouette musculaire, anneaux, courbes enrichies, écran de fin et image à partager, bilan | moyen à long | à faire |
| **5. Plus** | poids de corps, planning, superséries, sauvegarde chiffrée, CSV | moyen | à faire |

Tout reste gratuit, sans serveur, hors ligne, et les données ne quittent pas le téléphone.
