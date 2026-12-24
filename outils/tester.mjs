// Lance tous les tests sur cette machine, Windows ou Linux : npm test
// Windows : npm test -- C:\chemin\msedgedriver.exe (même version que WebView2)
import { spawnSync } from "node:child_process";
import { existsSync, mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const racine = join(dirname(fileURLToPath(import.meta.url)), "..");
const windows = process.platform === "win32";
const pilote = process.argv[2];
const bilan = [];

const lancer = (cmd, args, options = {}) => spawnSync(cmd, args, { cwd: racine, stdio: "inherit", ...options });
const existe = (cmd) => !spawnSync(cmd, ["--version"], { stdio: "ignore" }).error;
function etape(nom, f) {
  console.log(`\n== ${nom}`);
  const r = f();
  bilan.push([r === null ? "NON LANCÉ" : r ? "OK" : "ÉCHEC", nom]);
  return r;
}

etape("Page web", () => {
  const navigateurs = windows
    ? [process.env["ProgramFiles(x86)"], process.env.ProgramFiles].filter(Boolean).map((d) => join(d, "Microsoft/Edge/Application/msedge.exe"))
    : ["chromium", "chromium-browser", "google-chrome", "microsoft-edge"];
  const nav = [process.env.NAVIGATEUR, ...navigateurs].filter(Boolean).find(windows ? existsSync : existe);
  if (!nav) {
    console.log("Aucun Chromium, Chrome ou Edge : ouvrir tests/test.html à la main, ou indiquer NAVIGATEUR=/chemin.");
    return null;
  }
  const profil = mkdtempSync(join(tmpdir(), "inkwall-nav-"));
  const args = ["--headless", `--user-data-dir=${profil}`, "--virtual-time-budget=20000", "--dump-dom", pathToFileURL(join(racine, "tests/test.html")).href];
  if (!windows && process.getuid() === 0) args.unshift("--no-sandbox");
  const { stdout } = spawnSync(nav, args, { encoding: "utf8", timeout: 60000 });
  rmSync(profil, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
  const lignes = (stdout || "").split("\n");
  console.log(lignes.filter((l) => /^(<pre.*>)?  (PASS|FAIL)  |^\d+ tests, /.test(l)).join("\n") || "aucun résultat");
  return /<title>OK/.test(stdout);
});

etape("Coque native", () =>
  lancer(process.execPath, ["outils/preparer-web.mjs"]).status === 0 &&
  lancer("cargo", ["test", "--locked"], { cwd: join(racine, "bureau") }).status === 0);

const compile = etape("Compilation de l'app", () =>
  lancer(process.execPath, [join(racine, "node_modules/@tauri-apps/cli/tauri.js"), "build", "--no-bundle"], { cwd: join(racine, "bureau") }).status === 0);

etape("App compilée, de bout en bout", () => {
  if (!compile) return null;
  if (!existe("tauri-driver")) {
    console.log("tauri-driver absent : cargo install tauri-driver --locked");
    return null;
  }
  const args = ["tests/bureau.mjs", join(racine, "bureau/target/release", windows ? "inkwall.exe" : "inkwall")];
  if (pilote) args.push(pilote);
  // Sans écran (serveur, SSH), on passe par un écran virtuel.
  const sansEcran = !windows && !process.env.DISPLAY && !process.env.WAYLAND_DISPLAY;
  const r = sansEcran
    ? lancer("xvfb-run", ["-a", "dbus-run-session", "--", process.execPath, ...args])
    : lancer(process.execPath, args);
  return r.status === 0;
});

console.log(`\n${bilan.map(([e, n]) => `${e.padEnd(10)} ${n}`).join("\n")}`);
process.exit(bilan.every(([e]) => e === "OK") ? 0 : 1);
