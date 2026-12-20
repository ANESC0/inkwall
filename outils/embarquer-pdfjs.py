#!/usr/bin/env python3
"""Génère vendor/pdfjs.js à partir du paquet npm pdfjs-dist.

Les modules ES ne se chargent pas depuis file:// dans Chrome. On les emballe donc
dans un script classique qui expose leur source en chaîne ; la page en fait des
URL blob: et les importe. Aucun accès réseau à l'exécution.

Usage :
    npm pack pdfjs-dist@4.10.38 && tar xzf pdfjs-dist-4.10.38.tgz
    python3 outils/embarquer-pdfjs.py package/
"""
import json
import pathlib
import shutil
import sys

ICI = pathlib.Path(__file__).resolve().parent.parent


def main() -> None:
    if len(sys.argv) != 2:
        sys.exit(__doc__)
    pkg = pathlib.Path(sys.argv[1])
    version = json.loads((pkg / "package.json").read_text())["version"]
    main_src = (pkg / "build" / "pdf.min.mjs").read_text(encoding="utf-8")
    worker_src = (pkg / "build" / "pdf.worker.min.mjs").read_text(encoding="utf-8")

    out = ICI / "vendor"
    out.mkdir(exist_ok=True)
    # "</" échappé : le contenu ne peut pas fermer une balise <script> par accident.
    enc = lambda s: json.dumps(s, ensure_ascii=False).replace("</", "<\\/")
    (out / "pdfjs.js").write_text(
        f"/* pdfjs-dist {version} (Apache-2.0, voir pdfjs-LICENSE) — généré par outils/embarquer-pdfjs.py */\n"
        f'window.PDFJS_SOURCES = {{version: "{version}", main: {enc(main_src)}, worker: {enc(worker_src)}}};\n',
        encoding="utf-8",
    )
    shutil.copy(pkg / "LICENSE", out / "pdfjs-LICENSE")
    print(f"vendor/pdfjs.js écrit (pdfjs-dist {version})")


if __name__ == "__main__":
    main()
