<p align="center"><img src="docs/logo.svg" width="96" alt=""></p>

# Estampille

> Filigrane tes pièces d'identité et documents sensibles, 100 % hors ligne, dans le navigateur.

Ajoute un filigrane sur une pièce d'identité ou un autre document sensible
(justificatif de domicile, avis d'imposition, RIB, fiche de paie…) avant de
l'envoyer à un bailleur, une agence ou une administration. Si le document fuite,
il ne peut pas être réutilisé ailleurs : le filigrane dit à qui il a été remis,
pour quoi et quand.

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
| `index.html` | page et styles |
| `app.js` | filigrane, lecture PDF, écriture du PDF de sortie |
| `vendor/pdfjs.js` | [pdf.js](https://mozilla.github.io/pdf.js/) 4.10.38 de Mozilla (Apache-2.0), emballé pour fonctionner en `file://` |
| `outils/embarquer-pdfjs.py` | régénère `vendor/pdfjs.js` à partir du paquet npm `pdfjs-dist` |

## Licence

MIT (voir [`LICENSE`](LICENSE)). `vendor/pdfjs.js` reste sous Apache-2.0 (voir `vendor/pdfjs-LICENSE`).
