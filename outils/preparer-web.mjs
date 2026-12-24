// Rassemble dans bureau/web les seuls fichiers dont l'app a besoin.
// Appelé par Tauri avant chaque compilation (voir bureau/tauri.conf.json).
import { cpSync, mkdirSync, rmSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const racine = join(dirname(fileURLToPath(import.meta.url)), "..");
const web = join(racine, "bureau", "web");

rmSync(web, { recursive: true, force: true });
mkdirSync(web, { recursive: true });
for (const f of ["index.html", "app.js", "fonts", "vendor", "docs/icon-header-new.jpeg"]) {
  cpSync(join(racine, f), join(web, f), { recursive: true });
}
