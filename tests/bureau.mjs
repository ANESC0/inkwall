// Test de bout en bout de l'app de bureau compilée : ouvre des documents dans la vraie
// fenêtre, exporte, puis vérifie les fichiers écrits sur le disque.
//
//   cargo install tauri-driver --locked
//   npx tauri build --no-bundle   (depuis bureau/)
//   node tests/bureau.mjs [chemin de l'exécutable] [chemin du pilote natif]
//
// Pilote natif : WebKitWebDriver sous Linux (paquet webkit2gtk-driver), msedgedriver sous Windows.
import { spawn } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, statSync, writeFileSync } from "node:fs";
import { homedir, tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const ici = dirname(fileURLToPath(import.meta.url));
const windows = process.platform === "win32";
const app = resolve(process.argv[2] || join(ici, "../bureau/target/release", windows ? "inkwall.exe" : "inkwall"));
const pilote = process.argv[3];
const pause = (ms) => new Promise((r) => setTimeout(r, ms));

// Sous Linux, un dossier personnel jetable ; sous Windows, WebView2 écrit dans Téléchargements.
const env = { ...process.env };
let telechargements = join(homedir(), "Downloads");
let maison;
if (!windows) {
  maison = mkdtempSync(join(tmpdir(), "inkwall-"));
  telechargements = join(maison, "Mes téléchargements");
  mkdirSync(telechargements);
  mkdirSync(join(maison, ".config"));
  writeFileSync(join(maison, ".config/user-dirs.dirs"), 'XDG_DOWNLOAD_DIR="$HOME/Mes téléchargements"\n');
  Object.assign(env, { HOME: maison, XDG_CONFIG_HOME: join(maison, ".config"), XDG_DATA_HOME: join(maison, ".local/share") });
}

const driver = spawn("tauri-driver", pilote ? ["--native-driver", pilote] : [], { env, stdio: "inherit" });
let session;

async function wd(methode, chemin, corps) {
  const r = await fetch(`http://127.0.0.1:4444${chemin}`, {
    method: methode, headers: { "Content-Type": "application/json" }, body: corps && JSON.stringify(corps), signal: AbortSignal.timeout(30000),
  });
  const { value } = await r.json();
  if (value?.error) throw new Error(`${value.error} : ${value.message}`);
  return value;
}
const js = (script, ...args) => wd("POST", `${session}/execute/sync`, { script, args });

async function attendre(quoi, f, ms = 20000) {
  const fin = Date.now() + ms;
  for (;;) {
    const v = await f();
    if (v) return v;
    if (Date.now() > fin) throw new Error(`délai dépassé : ${quoi}`);
    await pause(150);
  }
}

let echecs = 0;
async function test(nom, f) {
  try { await f(); console.log(`  PASS  ${nom}`); }
  catch (e) { echecs++; console.log(`  FAIL  ${nom} : ${e.message}`); }
}
const verifier = (cond, detail) => { if (!cond) throw new Error(detail); };

const ouvrir = (fichier, nom, type) => js(
  `const o = Uint8Array.from(atob(arguments[0]), (c) => c.charCodeAt(0));
   addFiles([new File([o], arguments[1], { type: arguments[2] })]);`,
  readFileSync(join(ici, fichier)).toString("base64"), nom, type);

async function exporter(attendu) {
  const chemin = join(telechargements, attendu);
  await attendre("bouton d'export actif", () => js(`return !document.getElementById("dl").disabled`));
  await js(`document.getElementById("dl").click()`);
  await attendre(`confirmation de ${attendu}`, () => js(`return document.getElementById("saved").textContent.includes(arguments[0])`, attendu));
  verifier(existsSync(chemin), `${chemin} absent (présents : ${readdirSync(telechargements)})`);
  verifier(statSync(chemin).size > 5000, "fichier trop petit");
  return readFileSync(chemin);
}

const marque = `essai-${Date.now()}`; // nom propre à ce passage : rien à effacer d'autre
try {
  await attendre("tauri-driver", () => wd("GET", "/status").then(() => true, () => false));
  const s = await wd("POST", "/session", { capabilities: { alwaysMatch: { "tauri:options": { application: app } } } });
  session = `/session/${s.sessionId}`;
  await attendre("chargement de la page", () => js(`return typeof addFiles === "function"`));

  await test("polices et logo chargés", async () => {
    await js(`document.fonts.load("700 16px 'Barlow Condensed'")`);
    await attendre("police", () => js(`return document.fonts.check("700 16px 'Barlow Condensed'") && [...document.fonts].some((f) => f.status === "loaded")`));
    verifier(await js(`return document.querySelector("header img").naturalWidth > 0`), "logo absent");
  });

  await test("réseau et navigation externe bloqués", async () => {
    const r = await wd("POST", `${session}/execute/async`, {
      script: `const fin = arguments[0]; fetch("http://127.0.0.1:4444/status", { mode: "no-cors" }).then(() => fin("passé"), () => fin("bloqué"));`, args: [],
    });
    verifier(r === "bloqué", "fetch a abouti");
    await js(`location.href = "http://127.0.0.1:4444/status"`);
    await pause(500);
    verifier(await js(`return typeof addFiles === "function"`), "la page a été quittée");
  });

  await test("image → JPEG dans Téléchargements", async () => {
    await ouvrir("carte-fictive.png", `${marque}-jean.png`, "image/png");
    await attendre("aperçu", () => js(`return !!document.querySelector("#preview canvas")`));
    const f = await exporter(`${marque}-jean-filigrane.jpg`);
    verifier(f[0] === 0xff && f[1] === 0xd8, "pas un JPEG");
  });

  await test("second export : rien n'est écrasé", () => exporter(`${marque}-jean-filigrane (1).jpg`));

  await test("PDF protégé, 2 pages → PDF", async () => {
    await ouvrir("protege.pdf", `${marque}.pdf`, "application/pdf");
    await attendre("demande de mot de passe", () => wd("GET", `${session}/alert/text`).then(() => true, () => false));
    await wd("POST", `${session}/alert/text`, { text: "encre" });
    await wd("POST", `${session}/alert/accept`, {});
    await attendre("ouverture du PDF", () => js(`return document.getElementById("pageNo").textContent === "Page 1 / 2" && !!document.querySelector(".badge")`));
    const f = (await exporter(`${marque}-filigrane.pdf`)).toString("latin1");
    verifier(f.startsWith("%PDF-") && f.includes("/Count 2"), "PDF de sortie invalide");
  });

  await test("mot de passe annulé : ni erreur, ni document ajouté", async () => {
    const avant = await js(`return docs.length`);
    // Appel en asynchrone : `termine` dit quand l'ouverture est allée à son terme.
    await js(`window.termine = false; const o = Uint8Array.from(atob(arguments[0]), (c) => c.charCodeAt(0));
      addFiles([new File([o], "annule.pdf", { type: "application/pdf" })]).then(() => { window.termine = true; });`,
      readFileSync(join(ici, "protege.pdf")).toString("base64"));
    await attendre("demande de mot de passe", () => wd("GET", `${session}/alert/text`).then(() => true, () => false));
    await wd("POST", `${session}/alert/dismiss`, {});
    await attendre("fin de l'ouverture", () => js(`return window.termine`));
    const [apres, message] = await js(`return [docs.length, document.getElementById("warn").textContent]`);
    verifier(apres === avant, "document ajouté");
    verifier(!message.includes("Impossible"), message);
  });

  await test("PDF → un JPEG par page, sans demande de permission", async () => {
    await js(`document.getElementById("format").value = "image/jpeg"`);
    await exporter(`${marque}-p2-filigrane.jpg`);
    verifier(existsSync(join(telechargements, `${marque}-p1-filigrane.jpg`)), "page 1 absente");
  });

  if (process.env.CAPTURE) {
    writeFileSync(process.env.CAPTURE, Buffer.from(await wd("GET", `${session}/screenshot`), "base64"));
  }
} catch (e) {
  echecs++;
  console.log(`  FAIL  ${e.message}`);
} finally {
  if (session) await wd("DELETE", session).catch(() => {});
  driver.kill();
  if (maison) rmSync(maison, { recursive: true, force: true });
  else for (const f of readdirSync(telechargements)) if (f.startsWith(marque)) rmSync(join(telechargements, f));
}
console.log(echecs ? `\n${echecs} échec(s).` : "\nTout est passé.");
process.exit(echecs ? 1 : 0);
