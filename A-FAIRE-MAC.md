# À faire : la version Mac d'Inkwall

Note pour l'agent qui travaille sur le Mac. Les paquets Windows, Debian/Ubuntu et
Fedora sont prêts. Il manque l'équivalent Mac, destiné à des gens qui n'ont pas
accès au dépôt.

## 1. Vérifier et corriger l'app

Lire `outils/packager-mac.sh`. D'après une relecture du code Swift, sans test sur
Mac, trois choses risquent de ne pas marcher :

- l'export : aucun code ne gère les téléchargements de WKWebView ;
- le mot de passe des PDF : `window.prompt` n'est pas géré ;
- Cmd+V : l'app n'a pas de menu Édition.

Fabriquer l'app avec `bash outils/packager-mac.sh`, vérifier chaque point, puis
corriger ce qui ne marche pas. Les exports doivent arriver dans Téléchargements
sans écraser un fichier existant. Après l'enregistrement, appeler
`signalerExport(ok, chemin)` (dans `app.js`), comme le fait `bureau/src/main.rs`.

Corriger de préférence dans `packager-mac.sh` seulement. Si `app.js` ou
`index.html` change, le signaler : il faudra refaire les paquets Windows et Linux.

## 2. Tester dans la vraie app

- image `tests/carte-fictive.png`, exportée deux fois de suite ;
- PDF protégé `tests/protege.pdf` (mot de passe : `encre`), puis le même en
  annulant la demande de mot de passe ;
- PDF exporté en JPEG : un fichier par page ;
- Cmd+V, glisser-déposer et « parcourez » ;
- installation depuis le `.dmg`.

## 3. Ajouter les documents dans `dist/mac`

À côté de `Inkwall.dmg` :

- `LICENCE.txt` : copie exacte de `LICENSE` ;
- `A LIRE.txt` : adapter `outils/modele-mac/A LIRE.txt` (version Fedora) ;
- `Guide Inkwall.pdf` : adapter `outils/modele-mac/guide.html` (version Fedora),
  puis l'imprimer en PDF avec Chrome. Il doit tenir en 2 pages :
  `--headless --no-pdf-header-footer --virtual-time-budget=4000 --print-to-pdf=…`

Adapter l'installation, la désinstallation et le blocage de macOS au premier
lancement. L'app n'est pas notarisée : vérifier la procédure sur la version de
macOS utilisée, et corriger aussi le README si elle a changé. N'indiquer que la
version de macOS testée.

Le script vide `dist/mac` à chaque lancement : ajouter les documents à la fin.

Inkwall est gratuit et sa vente est interdite : ne pas écrire « logiciel libre »
ni « open source ». Passer les textes au skill redac-humaniser s'il est disponible.

## 4. Finir

Montrer le résultat des tests et demander l'accord avant de commit et push.
Dans ce commit, supprimer cette note et `outils/modele-mac/`.
