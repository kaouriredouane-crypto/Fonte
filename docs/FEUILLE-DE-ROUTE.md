# Fonte : audit externe et feuille de route (22 décembre 2026)

Statut : correctif de la photo et **lots A à E faits**.

Méthode : lecture du code, tests dans un iPhone 13 simulé (Chromium), pannes provoquées, 2 681 photos de machines étiquetées.
Limite : aucun essai sur un vrai iPhone avec Safari. La séance du 22 décembre est le premier retour réel.

## 1. Verdict

L'app est riche et rapide, et ses données sont bien protégées. Son point faible est la **fiabilité de la livraison** : une fonction centrale était en panne depuis le 19 décembre sans que rien ne le signale. Il faut d'abord empêcher que cela se reproduise, puis simplifier la saisie en séance.

## 2. La panne de la photo (corrigée)

- **Cause** : la règle de sécurité (CSP) ajoutée au premier audit bloquait le démarrage de TensorFlow.js. La reconnaissance de machine échouait à chaque fois, même avec un bon réseau.
- **Pourquoi « ça tournait en boucle »** : après l'erreur, l'écran d'attente restait affiché, sans bouton pour en sortir.
- **Pourquoi les tests ne l'ont pas vu** : ils lisaient un chiffre avant de reconnaître une machine, ce qui créait par hasard l'élément manquant.
- **Correctif** : démarrage réparé sans affaiblir la sécurité, délai maximal à chaque étape, progression affichée, choix manuel toujours possible, nouvel essai après un échec.

## 3. Constats

| # | Gravité | Constat | Preuve |
|---|---|---|---|
| 1 | Critique | Aucun test dans le dépôt, aucune vérification avant publication | Pas de dossier de tests ni de `.github` |
| 2 | Haute | Une mise à jour sur réseau lent peut mélanger deux versions de l'app | Reproduit : un fichier ancien, six nouveaux |
| 3 | Haute | Les erreurs sont invisibles : pas de journal, pas de numéro de version affiché | Aucun gestionnaire d'erreur global |
| 4 | Haute | Une séance terminée ne peut pas être corrigée, seulement supprimée ou refaite | Actions de l'historique |
| 5 | Haute | Boutons et champs trop petits en séance | 83 éléments sur 91 sous 44 px dans au moins une dimension |
| 6 | Moyenne | Les photos apprises sont dans un stockage limité ; s'il est plein, l'enregistrement échoue sans message | `persist()` dans `vision.js` |
| 7 | Moyenne | Une machine égale un exercice, alors qu'un banc multifonction en sert plusieurs | Modèle de données ; ta photo en est un exemple |
| 8 | Moyenne | L'historique affiche tout d'un coup | 1 000 séances : 1,1 s et 11 266 éléments, processeur ralenti 4 fois |
| 9 | Moyenne | `app.js` concentre presque tout | 2 400 lignes, une fonction de 114 lignes |
| 10 | Basse | 7 Mo de captures d'écran publiés avec l'app | Dossier `shots/` |

Points sains : aucune requête externe, données importées contrôlées, aucun défaut de contraste détecté, onglets affichés en moins de 0,3 s avec 150 séances.

## 4. La vidéo de la salle

**Faisable, avec toi pour confirmer les noms.** L'identification entièrement automatique n'est pas assez fiable.

| Mesure sur des photos de machines | Bon du premier coup | Bon dans les 3 premiers |
|---|---|---|
| Modèle actuel, avec des exemples | 57 % | 77 % |
| Modèle plus récent (+23 Mo), avec des exemples | 61 % | 81 % |
| Modèle plus récent, sans exemple | 29 % | 45 % |

- Ta photo n'a été clairement identifiée par aucun des deux : cadrage serré, banc multifonction.
- Une fois une machine **apprise**, elle est bien retrouvée : 0,87 à 0,98 de ressemblance pour ta photo zoomée, décalée, assombrie ou tournée, contre environ 0,4 pour d'autres images. Ce sont des variantes de la même photo, pas de nouvelles prises de vue.
- Ces photos viennent du web, certaines sont mal étiquetées : les pourcentages sont des ordres de grandeur.

**Proposition, « Ma salle »** : tu filmes le tour en t'arrêtant 2 secondes devant chaque machine. L'app découpe la vidéo, regroupe les images et présente une carte par machine avec 3 suggestions. Tu confirmes d'un doigt. La vidéo n'est ni envoyée ni conservée.

Fait en lot C :
- Découpage : 56 machines sur 56 retrouvées dans 6 vidéos fabriquées. **Reste à vérifier sur une vraie vidéo de ta salle.**
- Suggestions : un classifieur de 14 Ko, tiré du jeu « Gym_machines_Image_dataset » (licence MIT déclarée par son auteur ; les photos, venues du web, ne sont pas distribuées). Bonne machine dans les 3 propositions pour environ 76 % des photos de machines, 53 % du premier coup.

## 5. Ce qu'on retient de l'app de ton ami

| Idée | Adaptation dans Fonte |
|---|---|
| Règle graduée pour le poids et les répétitions | À reprendre : règle à crans avec vibration, au pas de la machine, saisie au clavier conservée |
| Un seul exercice à l'écran | À reprendre : « mode focus », la liste actuelle reste disponible |
| Dernière série et meilleur poids côte à côte | À reprendre, avec l'objectif du coach en plus |
| Exercices illustrés | À reprendre avec des dessins originaux |
| Rangs (bronze, argent…) | En option, fondés sur la régularité et les records, jamais sur le poids seul |

Fonte garde ses avantages : toutes les séries visibles, coach, repos automatique, calcul des disques.

## 6. Feuille de route

### Lot A : fiabilité (fait le 22 décembre 2026)
1. Tests dans le dépôt, lancés automatiquement et gratuitement à chaque modification, photo comprise
2. Mise à jour en bloc, avec un message « Nouvelle version, recharger »
3. Page Diagnostic : version, état du stockage et de la photo, dernières erreurs, bouton pour les partager
4. Photos apprises déplacées vers le stockage principal
5. Retrait des captures d'écran du site

*Réussi si* : la panne du 19 décembre serait bloquée avant publication.

### Lot B : saisie en séance (fait le 22 décembre 2026)
1. Mode focus avec règles graduées, dernière série, meilleur poids et objectif
2. Zones tactiles d'au moins 44 px
3. Correction d'une séance passée et ajout d'une séance oubliée
4. Machines à disques : on touche les disques posés, l'app additionne

*Réussi si* : une série se valide en 2 gestes, sans clavier.

### Lot C : Ma salle (fait le 22 décembre 2026)
1. Fiche machine : photo, réglages, pas de charge, un ou plusieurs exercices
2. Tour en vidéo avec confirmation
3. Suggestions dès la première photo
4. Séances filtrées selon les machines disponibles

*Réussi si* : 20 machines enregistrées en moins de 10 minutes.

### Lot D : identité visuelle (fait le 22 décembre 2026)
1. Illustrations originales des exercices
2. Rangs en option

### Lot E : fond technique (fait le 22 décembre 2026)
1. `app.js` découpé en 13 fichiers dans `app/`, un par écran, protégé par les tests
2. Historique chargé au fil du défilement : 1 000 séances, 156 ms → 19 ms (mesure sur ordinateur)

## 7. Ce que je déconseille

- Un modèle de reconnaissance plus lourd : +23 Mo pour 4 points de gain.
- Un service en ligne pour identifier les machines : il romprait « zéro coût, données sur le téléphone ».
- De nouvelles fonctions avant le lot A.
