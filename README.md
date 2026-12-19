# Fonte — suivi de musculation

App web installable sur iPhone (PWA), gratuite, qui marche hors ligne. Les données restent sur le téléphone.

## Fonctions
- Séance en cours : séries charge × répétitions, valeurs de la dernière fois, chrono de repos automatique, records en direct.
- Saisie par photo : photo de la machine (reconnue à partir de tes propres photos précédentes) puis photo de la charge (lecture du chiffre). Tout se fait sur le téléphone.
- Programmes (Push, Pull, Jambes fournis, modifiables), historique avec carte d'activité, courbes de progression (1RM estimé, charge max, volume), records.
- Bibliothèque de 69 exercices + exercices perso. Export / import de sauvegarde.

## Installer sur l'iPhone
1. Ouvrir l'adresse de l'app dans Safari.
2. Toucher Partager, puis « Sur l'écran d'accueil ».
3. Lancer Fonte depuis l'icône.

## Technique
Fichiers statiques (HTML, CSS, JS sans étape de build). `sw.js` gère le hors ligne. `vendor/` contient TensorFlow.js, MobileNet et Tesseract.js, chargés seulement à la première utilisation de la photo.
