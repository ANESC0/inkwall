"use strict";
/* Inkwall : tout le traitement est local (canvas). La CSP de index.html bloque le réseau. */

const $ = (id) => document.getElementById(id);
const PT_PAR_PX_IMAGE = 72 / 150;  // une image exportée en PDF est mise en page à 150 dpi
const LARGEUR_RENDU_PDF = 2000;    // largeur max (px) d'une page PDF rendue
const QUALITE_JPEG = 0.88;

/** Document chargé : { name, kind: "image"|"pdf", pages, thumb, page(i) → Promise<{src, ptW, ptH}> } */
const docs = [];
let current = -1;
let pageIdx = 0;
let refreshToken = 0;
let exportEnCours = false;
let erreurs = [];                  // affichées jusqu'à la prochaine ouverture ou au prochain export

const ctrls = ["text", "size", "opacity", "angle", "gap", "color", "outline", "format", "maxw"];
const fmtOut = {
  size: (v) => v + " %", opacity: (v) => Math.round(v * 100) + " %",
  angle: (v) => v + "°", gap: (v) => "×" + v,
};

function opts() {
  return {
    text: $("text").value,
    size: +$("size").value, opacity: +$("opacity").value,
    angle: +$("angle").value, gap: +$("gap").value,
    color: $("color").value, outline: $("outline").checked,
    format: $("format").value, maxw: +$("maxw").value,
  };
}

function today() {
  return new Date().toLocaleDateString("fr-FR", { day: "2-digit", month: "2-digit", year: "numeric" });
}

function lines(text) {
  return text.replace(/\{date\}/gi, today()).split("\n").map((l) => l.trim()).filter(Boolean);
}

// ---------------------------------------------------------------- Rendu du filigrane

function render(src, o, canvas) {
  const sw = src.naturalWidth || src.width, sh = src.naturalHeight || src.height;
  const scale = o.maxw && sw > o.maxw ? o.maxw / sw : 1;
  const w = Math.round(sw * scale), h = Math.round(sh * scale);
  canvas.width = w; canvas.height = h;
  const ctx = canvas.getContext("2d");
  ctx.fillStyle = "#fff";            // fond blanc pour les PNG transparents exportés en JPEG
  ctx.fillRect(0, 0, w, h);
  ctx.drawImage(src, 0, 0, w, h);

  const ls = lines(o.text);
  if (!ls.length) return;

  const font = Math.max(10, (o.size / 100) * Math.min(w, h)); // % du petit côté
  ctx.font = `700 ${font}px system-ui, "Segoe UI", Arial, sans-serif`;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  const lineH = font * 1.25;
  const blockW = Math.max(...ls.map((l) => ctx.measureText(l).width));
  const blockH = lineH * ls.length;
  const stepX = blockW + font * o.gap * 1.5;
  const stepY = blockH + font * o.gap;

  ctx.save();
  ctx.translate(w / 2, h / 2);
  ctx.rotate(-o.angle * Math.PI / 180);
  ctx.globalAlpha = o.opacity;
  ctx.fillStyle = o.color;
  ctx.strokeStyle = o.color === "#ffffff" ? "#000" : "#fff";
  ctx.lineWidth = Math.max(1, font / 14);
  ctx.lineJoin = "round";

  // Couvre toute l'image quelle que soit la rotation (rayon = demi-diagonale).
  const R = Math.hypot(w, h) / 2 + Math.max(stepX, stepY);
  let row = 0;
  for (let y = -R; y <= R; y += stepY, row++) {
    const shift = (row % 2) * stepX / 2; // quinconce : pas de bande vide à recadrer
    for (let x = -R - stepX + shift; x <= R; x += stepX) {
      ls.forEach((l, i) => {
        const ly = y + (i - (ls.length - 1) / 2) * lineH;
        if (o.outline) ctx.strokeText(l, x, ly);
        ctx.fillText(l, x, ly);
      });
    }
  }
  ctx.restore();
}

// ---------------------------------------------------------------- Chargement PDF (pdf.js embarqué)

let pdfjsPromise = null;
function loadPdfjs() {
  pdfjsPromise ||= (async () => {
    const S = window.PDFJS_SOURCES;
    if (!S) throw new Error("vendor/pdfjs.js est absent : la lecture des PDF est impossible.");
    const blobUrl = (code) => URL.createObjectURL(new Blob([code], { type: "text/javascript" }));
    const lib = await import(blobUrl(S.main));
    // Si le worker ne démarre pas (page ouverte en file://), pdf.js retombe tout seul
    // sur un traitement dans la page en important ce même module.
    lib.GlobalWorkerOptions.workerSrc = blobUrl(S.worker);
    return lib;
  })();
  pdfjsPromise.catch(() => { pdfjsPromise = null; });
  return pdfjsPromise;
}

/** Renvoie null si l'utilisateur renonce à saisir le mot de passe. */
async function openPdf(file) {
  const lib = await loadPdfjs();
  const task = lib.getDocument({
    data: new Uint8Array(await file.arrayBuffer()),
    isEvalSupported: false,
    enableXfa: false,
    verbosity: 0,
  });
  let annule = false;
  task.onPassword = (update, reason) => {
    const msg = reason === lib.PasswordResponses.INCORRECT_PASSWORD
      ? `Mot de passe incorrect pour « ${file.name} ». Réessayer :`
      : `« ${file.name} » est protégé. Mot de passe :`;
    const pw = window.prompt(msg);
    if (pw === null) { annule = true; task.destroy(); } else update(pw);
  };
  const pdf = await task.promise.catch((e) => { if (annule) return null; throw e; });
  if (!pdf) return null;

  let cache = { i: -1, value: null };
  const page = async (i) => {
    if (cache.i === i) return cache.value;
    const p = await pdf.getPage(i + 1);
    const base = p.getViewport({ scale: 1 });           // en points
    const scale = Math.min(4, LARGEUR_RENDU_PDF / base.width);
    const vp = p.getViewport({ scale });
    const c = document.createElement("canvas");
    c.width = Math.round(vp.width); c.height = Math.round(vp.height);
    const ctx = c.getContext("2d");
    ctx.fillStyle = "#fff"; ctx.fillRect(0, 0, c.width, c.height);
    await p.render({ canvasContext: ctx, viewport: vp, annotationMode: lib.AnnotationMode.ENABLE_FORMS }).promise;
    p.cleanup();
    cache = { i, value: { src: c, ptW: base.width, ptH: base.height } };
    return cache.value;
  };

  const first = (await page(0)).src;
  const t = document.createElement("canvas");
  t.width = 168; t.height = Math.round(168 * first.height / first.width);
  t.getContext("2d").drawImage(first, 0, 0, t.width, t.height);

  return {
    name: file.name, kind: "pdf", pages: pdf.numPages, page,
    thumb: t.toDataURL("image/jpeg", 0.7),
    close: () => pdf.destroy(),
  };
}

function openImage(file) {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      const v = { src: img, ptW: img.naturalWidth * PT_PAR_PX_IMAGE, ptH: img.naturalHeight * PT_PAR_PX_IMAGE };
      resolve({
        name: file.name, kind: "image", pages: 1, page: async () => v,
        thumb: url, close: () => URL.revokeObjectURL(url),
      });
    };
    img.onerror = () => { URL.revokeObjectURL(url); reject(new Error("image illisible")); };
    img.src = url;
  });
}

const isPdf = (f) => f.type === "application/pdf" || /\.pdf$/i.test(f.name);

async function addFiles(files) {
  erreurs = [];
  for (const f of [...files]) {
    if (!isPdf(f) && !f.type.startsWith("image/")) {
      alertBox(`${f.name} : format non reconnu`);
      continue;
    }
    $("info").textContent = `Ouverture de ${f.name}…`;
    try {
      const d = isPdf(f) ? await openPdf(f) : await openImage(f);
      if (!d) { refresh(); continue; } // mot de passe annulé
      docs.push(d);
      current = docs.length - 1;
      pageIdx = 0;
      drawThumbs();
      refresh();
    } catch (e) {
      console.error(e);
      alertBox(`Impossible d'ouvrir ${f.name} : ${e.message || e}`);
      $("info").textContent = "";
    }
  }
}

// ---------------------------------------------------------------- Écriture d'un PDF (pages JPEG)

const fmt = (n) => (Math.round(n * 100) / 100).toString();

/** pages : [{ jpeg: Uint8Array, w, h, ptW, ptH }] → Blob PDF 1.4, une image plein cadre par page. */
function buildPdf(pages) {
  const enc = new TextEncoder();
  const parts = [], offsets = [];
  let len = 0;
  const push = (x) => { const b = typeof x === "string" ? enc.encode(x) : x; parts.push(b); len += b.length; };
  const obj = (n, write) => { offsets[n] = len; push(`${n} 0 obj\n`); write(); push("\nendobj\n"); };

  push("%PDF-1.4\n%âãÏÓ\n");
  obj(1, () => push("<< /Type /Catalog /Pages 2 0 R >>"));
  const kids = pages.map((_, i) => `${3 + 3 * i} 0 R`).join(" ");
  obj(2, () => push(`<< /Type /Pages /Count ${pages.length} /Kids [${kids}] >>`));
  pages.forEach((p, i) => {
    const n = 3 + 3 * i;
    obj(n, () => push(`<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${fmt(p.ptW)} ${fmt(p.ptH)}] ` +
                      `/Resources << /XObject << /Im0 ${n + 1} 0 R >> >> /Contents ${n + 2} 0 R >>`));
    obj(n + 1, () => {
      push(`<< /Type /XObject /Subtype /Image /Width ${p.w} /Height ${p.h} /ColorSpace /DeviceRGB ` +
           `/BitsPerComponent 8 /Filter /DCTDecode /Length ${p.jpeg.length} >>\nstream\n`);
      push(p.jpeg);
      push("\nendstream");
    });
    const content = `q ${fmt(p.ptW)} 0 0 ${fmt(p.ptH)} 0 0 cm /Im0 Do Q`;
    obj(n + 2, () => push(`<< /Length ${content.length} >>\nstream\n${content}\nendstream`));
  });

  const size = 3 + 3 * pages.length;
  const xref = len;
  push(`xref\n0 ${size}\n0000000000 65535 f \n`);
  for (let k = 1; k < size; k++) push(String(offsets[k]).padStart(10, "0") + " 00000 n \n");
  push(`trailer\n<< /Size ${size} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF\n`);
  return new Blob(parts, { type: "application/pdf" });
}

// ---------------------------------------------------------------- Export

const toBlob = (canvas, type, q) => new Promise((ok, ko) =>
  canvas.toBlob((b) => (b ? ok(b) : ko(new Error("encodage impossible (image trop grande ?)"))), type, q));

function download(blob, filename) {
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 5000);
}

/** Appelé par l'app de bureau (bureau/src/main.rs), qui n'a pas la barre de téléchargement d'un navigateur. */
function signalerExport(ok, chemin) {
  if (!ok) { alertBox("L'enregistrement du fichier a échoué."); return; }
  $("saved").textContent = chemin ? `Enregistré : ${chemin}` : "Document enregistré.";
}

async function exportDoc(d) {
  const o = opts();
  const base = d.name.replace(/\.[^.]+$/, "");
  const type = o.format === "auto" ? (d.kind === "pdf" ? "application/pdf" : "image/jpeg") : o.format;
  const c = document.createElement("canvas");

  if (type === "application/pdf") {
    const out = [];
    for (let i = 0; i < d.pages; i++) {
      $("info").textContent = `Export de ${d.name} : page ${i + 1}/${d.pages}…`;
      const pg = await d.page(i);
      render(pg.src, o, c);
      const jpeg = new Uint8Array(await (await toBlob(c, "image/jpeg", QUALITE_JPEG)).arrayBuffer());
      out.push({ jpeg, w: c.width, h: c.height, ptW: pg.ptW, ptH: pg.ptH });
    }
    download(buildPdf(out), `${base}-filigrane.pdf`);
  } else {
    const ext = type === "image/png" ? "png" : "jpg";
    for (let i = 0; i < d.pages; i++) {
      $("info").textContent = `Export de ${d.name} : page ${i + 1}/${d.pages}…`;
      render((await d.page(i)).src, o, c);
      const suffix = d.pages > 1 ? `-p${i + 1}` : "";
      download(await toBlob(c, type, QUALITE_JPEG), `${base}${suffix}-filigrane.${ext}`);
      if (d.pages > 1) await new Promise((r) => setTimeout(r, 300));
    }
  }
}

async function runExport(list) {
  exportEnCours = true;
  erreurs = [];
  $("dl").disabled = $("dlAll").disabled = true;
  $("saved").textContent = "";
  try {
    for (const d of list) {
      await exportDoc(d);
      await new Promise((r) => setTimeout(r, 300));
    }
  } catch (e) {
    console.error(e);
    alertBox(`Échec de l'export : ${e.message || e}`);
  } finally {
    exportEnCours = false;
    refresh();
  }
}

// ---------------------------------------------------------------- Interface

function warnings(o) {
  const msgs = [...erreurs];
  if (!lines(o.text).length) msgs.push("Le texte est vide : rien ne sera inscrit.");
  if (/NOM DU DESTINATAIRE|MOTIF/.test(o.text))
    msgs.push("Pensez à remplacer « NOM DU DESTINATAIRE » et « MOTIF ».");
  if (o.opacity < 0.2) msgs.push("Opacité très faible : le filigrane sera facile à effacer.");
  const w = $("warn");
  w.textContent = msgs.join("\n"); // texte brut : un nom de fichier peut contenir du HTML
  w.classList.toggle("show", msgs.length > 0);
}

function alertBox(msg) {
  erreurs.push(msg);
  warnings(opts());
}

async function refresh() {
  const token = ++refreshToken;
  const o = opts();
  for (const k in fmtOut) $(k + "Out").textContent = fmtOut[k]($(k).value);
  warnings(o);
  const pv = $("preview");
  $("dl").disabled = exportEnCours || current < 0;
  $("dlAll").disabled = exportEnCours || docs.length < 2;
  const d = docs[current];
  $("pager").classList.toggle("show", !!d && d.pages > 1);
  document.body.classList.toggle("has-docs", docs.length > 0);
  if (!d) {
    pv.innerHTML = '<span class="empty">Rien pour le moment.</span>';
    $("info").textContent = "";
    return;
  }
  $("pageNo").textContent = `Page ${pageIdx + 1} / ${d.pages}`;
  $("prev").disabled = pageIdx === 0;
  $("next").disabled = pageIdx >= d.pages - 1;

  let pg;
  try {
    pg = await d.page(pageIdx);
  } catch (e) {
    console.error(e);
    alertBox(`Page ${pageIdx + 1} illisible : ${e.message || e}`);
    return;
  }
  if (token !== refreshToken) return; // un rafraîchissement plus récent a pris le relais
  let c = pv.querySelector("canvas");
  if (!c) { pv.innerHTML = ""; c = document.createElement("canvas"); pv.appendChild(c); }
  render(pg.src, o, c);
  $("info").textContent = `${d.name} : ${c.width} × ${c.height} px`;
}

function drawThumbs() {
  const t = $("thumbs");
  t.innerHTML = "";
  docs.forEach((d, i) => {
    const el = document.createElement("div");
    el.className = "thumb" + (i === current ? " sel" : "");
    el.title = d.name;
    const im = document.createElement("img");
    im.src = d.thumb; im.alt = d.name;
    el.appendChild(im);
    if (d.kind === "pdf") {
      const b = document.createElement("span");
      b.className = "badge";
      b.textContent = `PDF · ${d.pages} p.`;
      el.appendChild(b);
    }
    const x = document.createElement("button");
    x.className = "x"; x.textContent = "✕"; x.title = "Retirer";
    x.onclick = (e) => { e.stopPropagation(); removeDoc(i); };
    el.appendChild(x);
    el.onclick = () => { current = i; pageIdx = 0; drawThumbs(); refresh(); };
    t.appendChild(el);
  });
}

function removeDoc(i) {
  if (exportEnCours) return; // l'export lit encore ces documents
  docs[i].close();
  docs.splice(i, 1);
  if (current >= docs.length) current = docs.length - 1;
  pageIdx = 0;
  drawThumbs(); refresh();
}

// ---------------------------------------------------------------- Branchements

const drop = $("drop"), file = $("file");
drop.onclick = () => file.click();
drop.onkeydown = (e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); file.click(); } };
file.onchange = () => { const f = [...file.files]; file.value = ""; addFiles(f); };
["dragenter", "dragover"].forEach((ev) => drop.addEventListener(ev, (e) => { e.preventDefault(); drop.classList.add("over"); }));
["dragleave", "drop"].forEach((ev) => drop.addEventListener(ev, (e) => { e.preventDefault(); drop.classList.remove("over"); }));
// Un seul gestionnaire de dépôt, sur toute la fenêtre : le navigateur n'ouvre pas le fichier lâché à côté.
window.addEventListener("dragover", (e) => e.preventDefault());
window.addEventListener("drop", (e) => { e.preventDefault(); drop.classList.remove("over"); addFiles(e.dataTransfer.files); });
document.addEventListener("paste", (e) => {
  const f = [...(e.clipboardData?.items || [])].filter((i) => i.kind === "file").map((i) => i.getAsFile());
  if (f.length) addFiles(f);
});

ctrls.forEach((id) => $(id).addEventListener("input", refresh));
$("prev").onclick = () => { if (pageIdx > 0) { pageIdx--; refresh(); } };
$("next").onclick = () => { const d = docs[current]; if (d && pageIdx < d.pages - 1) { pageIdx++; refresh(); } };
$("dl").onclick = () => current >= 0 && runExport([docs[current]]);
$("dlAll").onclick = () => runExport([...docs]);

refresh();
