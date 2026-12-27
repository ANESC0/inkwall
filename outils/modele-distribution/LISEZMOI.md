# Modèle de distribution pour une nouvelle plateforme

Référence pour un agent qui doit produire le paquet d'un nouvel OS. L'exemple
complet est `outils/packager-mac.sh` avec les textes de `outils/docs-mac/`.

## Ce que `dist/<plateforme>/` contient

- le paquet : `.dmg`, `.msi`, `.deb`, `.rpm`… ;
- `LICENCE.txt` : copie exacte de `LICENSE` ;
- `A LIRE.txt` : adapter `A LIRE.txt` de ce dossier ;
- `Guide Inkwall.pdf` : adapter `guide.html` de ce dossier, 2 pages.

## Méthode

1. Fabriquer le paquet depuis `index.html`, `app.js`, `fonts/` et `vendor/`. Ne pas
   modifier `app.js` ni `index.html` : sinon il faut refaire tous les paquets.
2. Les exports doivent arriver dans Téléchargements sans écraser un fichier
   existant, puis appeler `signalerExport(ok, chemin)` (dans `app.js`).
   Exemples : `bureau/src/main.rs` (Windows, Linux), `packager-mac.sh` (Mac).
3. Tester dans la vraie app : image exportée deux fois, PDF protégé
   `tests/protege.pdf` (mot de passe `encre`) puis même PDF en annulant, PDF en
   JPEG (un fichier par page), collage, glisser-déposer, « parcourez »,
   installation depuis le paquet.
4. Remplir les `{…}` des deux modèles. N'indiquer que le système réellement testé.
5. Imprimer le guide en PDF avec Chrome :
   `--headless --no-pdf-header-footer --virtual-time-budget=4000 --print-to-pdf=…`
6. Le script de paquet vide `dist/<plateforme>/` à chaque lancement : copier les
   documents à la fin.

Inkwall est gratuit, sa vente est interdite : ne pas écrire « logiciel libre » ni
« open source ».
