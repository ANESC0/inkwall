<p align="center">
  <img src="docs/icon-app.jpeg" width="112" alt="Logo Inkwall : mascotte goutte d'encre avec pinceau">
</p>

<h1 align="center">Inkwall</h1>

<p align="center">
  <b>Un mur d'encre sur vos pièces d'identité, avant de les envoyer.</b><br>
  100 % hors ligne · macOS, Windows, Debian/Ubuntu, Fedora
</p>

![Inkwall : une carte fictive filigranée au nom de l'agence destinataire](docs/captures/apercu-v4.png)

Bailleur, agence, administration : on vous demande une copie de votre carte
d'identité, d'un avis d'imposition ou d'un RIB. Inkwall couvre le document d'un
filigrane qui dit **à qui** il a été remis, **pour quoi** et **quand**. S'il
fuite, il ne peut pas resservir ailleurs.

| Accueil | Encre bleue, angle 45° | Thème sombre |
|---|---|---|
| ![](docs/captures/accueil-v4.png) | ![](docs/captures/encre-bleue-v4.png) | ![](docs/captures/sombre-v4.png) |

*Le document des captures est une carte fictive générée pour la démo.*

## Lancer

### App native macOS (recommandé)

Télécharger `Inkwall.dmg` depuis la page [Releases](../../releases), l'ouvrir,
puis glisser Inkwall dans Applications.

> L'app n'est pas notarisée par Apple (pas de compte développeur payant). Au
> premier lancement, si macOS la bloque : clic droit sur Inkwall, Ouvrir, Ouvrir.

Pour la fabriquer soi-même :

```bash
bash outils/packager-mac.sh
```

Produit `dist/mac/Inkwall.app` (fenêtre native WKWebView, pas de navigateur) et
`dist/mac/Inkwall.dmg`, l'image disque à distribuer.

### Windows 10 / 11

Télécharger `Inkwall_*_x64-setup.exe` depuis la page [Releases](../../releases)
et l'ouvrir. L'installation se fait pour l'utilisateur courant, sans droits
administrateur.

> L'installateur n'est pas signé (pas de certificat payant) : SmartScreen peut
> l'arrêter. Cliquer sur « Informations complémentaires », puis « Exécuter quand
> même ».

> Testée sous Windows 11. Pas encore essayée sous Windows 10.

### Linux

Télécharger le paquet depuis la page [Releases](../../releases), ou le compiler
(voir plus bas).

Debian 13 et suivants, Ubuntu 24.04 et suivants :

```bash
sudo apt install ./Inkwall_*_amd64.deb
```

Fedora :

```bash
sudo dnf install ./Inkwall-*.x86_64.rpm
```

Sous Windows et Linux, les exports arrivent dans le dossier Téléchargements et
l'app affiche leur emplacement.

### Compiler pour Windows ou Linux

Il faut [Node.js](https://nodejs.org), [Rust](https://rustup.rs) et les
[prérequis de Tauri](https://tauri.app/start/prerequisites/) pour le système.

```bash
npm ci
npm run bureau -- --bundles deb,rpm   # sous Linux
npm run bureau -- --bundles nsis      # sous Windows
```

Les paquets sont dans `bureau/target/release/bundle/`.

### Tester

Tout se lance en local, sous Windows ou Linux, avec les prérequis ci-dessus :

```bash
npm ci
cargo install tauri-driver --locked   # une seule fois
npm test
```

Il faut aussi Chromium, Chrome ou Edge, et le pilote du moteur web :

- Debian / Ubuntu : `sudo apt install webkit2gtk-driver`
- Fedora : `sudo dnf install /usr/bin/WebKitWebDriver`
- Windows : [msedgedriver](https://developer.microsoft.com/microsoft-edge/tools/webdriver/)
  de la même version que WebView2, puis `npm test -- C:\chemin\msedgedriver.exe`

`npm test` enchaîne les tests de la page, ceux de la coque native, la compilation,
puis un parcours complet dans l'app : ouvrir, filigraner, exporter. Une étape dont
l'outil manque est signalée « NON LANCÉ » et la commande se termine en erreur.

### Navigateur (fallback)

Ouvrir `index.html` dans un navigateur (double-clic, `file://` suffit). Garder
le dossier entier : la page charge `app.js`, `vendor/pdfjs.js` et les polices
dans `fonts/`.

## Confidentialité

- Tout le traitement se fait localement, sur un `<canvas>`.
- La page déclare une Content-Security-Policy `default-src 'none'` : le
  navigateur lui interdit toute connexion réseau (pas de requête, pas d'envoi
  de formulaire, pas de ressource externe).
- L'image exportée est ré-encodée : elle ne garde aucune métadonnée
  EXIF/GPS de l'original.

## Fonctions

- Glisser-déposer, sélection ou collage (Ctrl+V) d'un ou plusieurs documents :
  PDF (multipage, protégé par mot de passe compris) ou images (JPEG, PNG, WebP…).
- Texte sur plusieurs lignes, `{date}` remplacé par la date du jour.
- Motif répété en quinconce sur toute l'image, réglable : taille, opacité,
  angle, espacement, couleur, contour contrasté.
- Export PDF, JPEG ou PNG (par défaut : un PDF reste un PDF, une image devient
  un JPEG), avec réduction optionnelle de la résolution.
- Un PDF exporté est **aplati** : chaque page devient une image filigranée. Le
  texte d'origine n'est plus sélectionnable et le filigrane ne s'enlève pas
  comme un calque.
- Avertissements : texte d'exemple non remplacé, opacité trop faible.
- Thème clair ou sombre, au choix (bouton en haut à droite).

## Limites

- Le PDF exporté est plus lourd que l'original et son texte n'est plus
  copiable (c'est voulu).
- Polices non embarquées et écritures asiatiques : rendu approché (les
  ressources de pdf.js qu'il faudrait télécharger ne le sont pas).
- Un filigrane se retouche avec assez d'efforts ; il dissuade et trace, il ne
  rend pas la copie impossible.
- Alternative officielle : le service de l'État
  [FiligraneFacile](https://filigrane.beta.gouv.fr/).

## Organisation

| Fichier | Rôle |
|---------|------|
| `index.html` | page et styles |
| `app.js` | filigrane, lecture PDF, écriture du PDF de sortie |
| `fonts/` | polices Bodoni Moda, Barlow, Barlow Condensed et Courier Prime (woff2, chargées localement) |
| `vendor/pdfjs.js` | [pdf.js](https://mozilla.github.io/pdf.js/) 4.10.38 de Mozilla (Apache-2.0), emballé pour fonctionner en `file://` |
| `docs/` | icônes et captures du README |
| `outils/packager-mac.sh` | compile `dist/mac/Inkwall.app` (binaire Swift natif avec WKWebView) et `dist/mac/Inkwall.dmg` |
| `outils/docs-mac/` | textes du paquet Mac (`A LIRE.txt`, guide) que le script copie dans `dist/mac` |
| `outils/modele-distribution/` | modèle et méthode pour produire le paquet d'une autre plateforme |
| `bureau/` | app Windows et Linux ([Tauri](https://tauri.app)) : une fenêtre autour de la même page |
| `outils/preparer-web.mjs` | rassemble les fichiers web embarqués dans l'app Windows / Linux |
| `outils/tester.mjs` | lance tous les tests en local (`npm test`) |
| `tests/` | `test.html` (tests unitaires, à ouvrir dans un navigateur), `bureau.mjs` (test de l'app compilée) |

## Licence

MIT + [Commons Clause](https://commonsclause.com) (voir [`LICENSE`](LICENSE)). `vendor/pdfjs.js` reste sous Apache-2.0 (voir `vendor/pdfjs-LICENSE`).

Inkwall est gratuit : chacun peut l'utiliser, le modifier et le partager, y compris
au travail. Le vendre est interdit.
