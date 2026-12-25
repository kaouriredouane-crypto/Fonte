# Fonte — suivi de musculation

App web installable sur iPhone (PWA), gratuite, qui marche hors ligne. Les données restent sur le téléphone.

## Fonctions
- Séance en cours : séries charge × répétitions, valeurs de la dernière fois, records en direct, balayage pour valider ou supprimer une série, carte repliée quand l'exercice est fini, chrono de repos en pastille flottante, écran gardé allumé, vibrations (iOS 18+), « Annuler » après chaque suppression.
- Saisie « un par un » : un seul exercice à l'écran, avec la dernière fois, le meilleur poids et l'objectif côte à côte, et deux règles graduées pour la charge et les répétitions (glisser, − / +, ou taper le nombre). Pas de la charge réglable par exercice. La vue liste reste accessible d'un geste.
- Disques posés : on touche les disques chargés sur la barre ou la machine, l'app additionne (un ou deux côtés, poids à vide retenu par machine).
- Séances passées : correction d'une séance et ajout d'une séance oubliée, avec recalcul des records qui suivent.
- Ma salle (onglet Exercices) : on filme le tour de la salle ou on choisit plusieurs photos, l'app repère chaque machine et propose un nom, on confirme. Fiche par machine : photo, un ou plusieurs exercices, réglages, pas de charge, poids à vide. La vidéo n'est ni envoyée ni gardée.
- Exercices filtrés selon la salle, programmes adaptés aux machines présentes, et « Machine prise ? Remplacer » pendant la séance.
- Exercices illustrés : les 82 exercices de base sont dessinés et animés par l'app (silhouette articulée en SVG, muscle principal en couleur), sans image à télécharger.
- Rangs, en option (Réglages) : de Fer à Diamant, selon la régularité et les records, jamais le poids soulevé.
- Coach : objectif du jour pour chaque exercice (double progression : +1 répétition jusqu'au haut de ta fourchette, puis la charge monte), séries remplies en un geste, séries d'échauffement calculées (40, 60, 80 %), types de séries (échauffement, dégressive, échec ; l'échauffement ne compte ni dans le volume ni dans les records), calculateur de disques avec barre dessinée, repos et fourchette propres à chaque exercice, note de réglage de la machine, affichage en kg ou en lb.
- Méthode d'entraînement au choix (Half body, Push / Pull / Jambes, Full body, Split, personnalisée) : programmes types installés en un geste (avec « Annuler »), objectif de séances, rotation du programme du jour et répartition des séries par groupe dans le Bilan.
- Accueil : programme du jour proposé selon ta rotation (Push → Pull → Jambes…), lancé en un geste.
- Silhouette musculaire avant/arrière colorée selon tes séries des 7 derniers jours ; touche un muscle pour le détail.
- Fin de séance : médaille animée pour les records, récap exercice par exercice avec la progression, muscles travaillés, image à partager générée sur le téléphone.
- Rétrospective de l'année en 8 écrans façon « stories » (tonnes soulevées, heures, rituel, exercice n° 1, records, muscle star), à partager en image.
- Corps : poids et mensurations (taille, poitrine, bras, cuisse, masse grasse) avec courbe et évolution, dans Progrès.
- Planning : jours d'entraînement de la semaine, affichés sur l'accueil (« Repos prévu · prochaine séance lundi »).
- Superséries : deux exercices (ou plus) enchaînés, repos seulement après le dernier ; conservées dans l'historique et les programmes.
- Exports : sauvegarde complète, sauvegarde chiffrée par mot de passe (AES-GCM 256 bits, clé PBKDF2), tableur CSV des séances et des mesures. Rien ne passe par Internet.
- Bilan : volume de la période, anneaux de la semaine, indicateurs clés avec tendance, volume par semaine ou par mois, équilibre musculaire, jours d'entraînement, exercices phares, records récents.
- Saisie par photo : photo de la machine (reconnue à partir de tes propres photos précédentes) puis photo de la charge (lecture du chiffre). Tout se fait sur le téléphone.
- Programmes (Push, Pull, Jambes fournis, modifiables), historique avec carte d'activité cliquable, courbes de progression (1RM estimé, charge max, volume) avec période, tendance et record, records.
- Échange avec Mida, l'app d'alimentation : importer une sauvegarde Mida ajoute ses pesées et tours de taille, sans toucher aux séances. Mida lit de même une sauvegarde Fonte.
- Bibliothèque de 82 exercices (obliques et ballon compris) + exercices perso, dont le nom, le muscle et le matériel se corrigent après coup : l'historique et le bilan suivent. Export / import de sauvegarde.

## Installer sur l'iPhone
1. Ouvrir l'adresse de l'app dans Safari.
2. Toucher Partager, puis « Sur l'écran d'accueil ».
3. Lancer Fonte depuis l'icône.

## Technique
Fichiers statiques (HTML, CSS, JS sans étape de build). `sw.js` gère le hors ligne. `store.js` stocke les données dans IndexedDB (avec une copie dans localStorage) et vérifie toute donnée lue ou importée. `fx.js` regroupe les effets (vibrations, compteurs animés), `charts.js` les graphes du Bilan. Une politique de sécurité (CSP) interdit tout script injecté et toute connexion vers l'extérieur. `vendor/` contient TensorFlow.js, MobileNet et Tesseract.js, chargés seulement à la première utilisation de la photo. `diag.js` gère le numéro de version, les mises à jour et le journal d'erreurs local.

## Publier une modification
1. Pour une nouvelle version visible, changer `version` dans `package.json`.
2. `npm run release` : inscrit la version et l'empreinte de chaque fichier dans `index.html` et `sw.js`. À refaire après toute modification, sinon les tests échouent.
3. `npm test` (`npm install` la première fois). GitHub relance ces tests sur Chromium et WebKit, le moteur de Safari, à chaque demande de fusion.

L'app installée télécharge la nouvelle version en bloc, vérifie chaque fichier, puis propose « Mettre à jour » sur l'accueil.
