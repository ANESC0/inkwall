<p align="center">
  <img src="docs/logo.svg" width="112" alt="Logo Inkwall : une goutte d'encre hachurée dans un anneau guilloché">
</p>

<h1 align="center">Inkwall</h1>

<p align="center">
  <b>Un mur d'encre sur vos pièces d'identité, avant de les envoyer.</b><br>
  100 % hors ligne · un double-clic sur index.html · rien à installer
</p>

![Inkwall : une carte fictive filigranée au nom de l'agence destinataire](docs/captures/apercu.png)

Bailleur, agence, administration : on vous demande une copie de votre carte
d'identité, d'un avis d'imposition ou d'un RIB. Inkwall couvre le document d'un
filigrane qui dit **à qui** il a été remis, **pour quoi** et **quand**. S'il
fuite, il ne peut pas resservir ailleurs.

| Accueil | Encre bleue, angle 45° |
|---|---|
| ![](docs/captures/accueil.png) | ![](docs/captures/encre-bleue.png) |

*Le document des captures est une carte fictive générée pour la démo.*

## Lancer

Ouvrir `index.html` dans un navigateur (double-clic, `file://` suffit). Rien à
installer, ça marche hors ligne. Garder le dossier entier : la page charge
`app.js` et `vendor/pdfjs.js`.

## Confidentialité

- Tout le traitement se fait dans le navigateur, sur un `<canvas>`.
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
| `index.html` | page, styles et logo embarqué |
| `docs/` | logo et captures du README |
| `app.js` | filigrane, lecture PDF, écriture du PDF de sortie |
| `vendor/pdfjs.js` | [pdf.js](https://mozilla.github.io/pdf.js/) 4.10.38 de Mozilla (Apache-2.0), emballé pour fonctionner en `file://` |
| `outils/embarquer-pdfjs.py` | régénère `vendor/pdfjs.js` à partir du paquet npm `pdfjs-dist` |

## Licence

MIT (voir [`LICENSE`](LICENSE)). `vendor/pdfjs.js` reste sous Apache-2.0 (voir `vendor/pdfjs-LICENSE`).
