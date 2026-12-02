"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { api } from "@/lib/api";
import { apaReference, harvardInText } from "@/lib/harvard";

// Toutes les sources du master : vérifier, ouvrir, corriger auteurs / titre exact / année / type
const TYPES = {
  article: "Article de revue",
  chapter: "Chapitre d'ouvrage",
  book: "Livre",
  report: "Rapport",
  web: "Page web",
  lecture: "Cours (vidéo, diapos, page Canvas de l'enseignant)",
  other: "Autre",
};
const MEDIUM = { video: "Lecture recording", slides: "PowerPoint slides", screens: "PowerPoint slides", page: "Lecture notes" };
const DOC_KINDS = { reading: "Lecture", slides: "Diapos", screens: "Captures", page: "Page Canvas", web: "Page web", video: "Vidéo", other: "Autre" };

// « SVF-3208-1 26H Contemp. issues » + « SVF-3208-1 26H Contemporary issues in … » -> « SVF-3208 Contemporary issues in … »
function courseName(d) {
  const code = (String(d.course_code || "").match(/[A-Z]{2,4}-\d{3,4}/) || [])[0] || "";
  const title = String(d.course_title || "").replace(/^[A-Z]{2,4}-\d{3,4}(-\d+)?\s*(\d{2}[HV])?\s*/, "").trim();
  return [code, title].filter(Boolean).join(" ");
}

const authorsToText = (list = []) => list.map((a) => (a.initials ? `${a.family}, ${a.initials}` : a.family)).join("\n");
function textToAuthors(t) {
  return String(t || "")
    .split(/\n|;/)
    .map((l) => l.trim())
    .filter(Boolean)
    .map((l) => {
      const [family, ...rest] = l.split(",");
      const given = rest.join(",").trim();
      const initials = given
        ? given.split(/\s+/).map((g) => (/^[A-Z]\.(-[A-Z]\.)?$/.test(g) ? g : g.split("-").map((x) => (x ? x[0].toUpperCase() + "." : "")).join("-"))).join(" ")
        : "";
      return { family: family.trim(), initials };
    });
}

function RefRow({ d, onSaved, siblings = [] }) {
  const m = d.metadata || {};
  const [open, setOpen] = useState(false);
  const [f, setF] = useState(null);
  const [busy, setBusy] = useState("");
  const [msg, setMsg] = useState("");
  const verified = !!m.verified;

  function startEdit() {
    setF({
      authors: authorsToText(m.authors),
      editors_only: !!m.editors_only,
      year: m.year || "",
      title: m.title || d.title || "",
      type: m.type === "slides" ? "lecture" : m.type || (["slides", "screens", "video", "page"].includes(d.kind) ? "lecture" : d.kind === "web" ? "web" : "article"),
      container: (m.container && /^([A-Z]{2,4}-\d{3,4}).*\1/.test(m.container) ? courseName(d) : m.container) || (["slides", "screens", "video", "page"].includes(d.kind) ? courseName(d) : ""),
      medium: m.medium || MEDIUM[d.kind] || "",
      book_editors: m.book_editors || "",
      volume: m.volume || "",
      issue: m.issue || "",
      pages: m.pages || "",
      publisher: m.publisher || (["slides", "screens", "video", "page"].includes(d.kind) ? "UiT The Arctic University of Norway" : ""),
      place: m.place || "",
      doi: m.doi || "",
      url: m.url || "",
    });
    setOpen(true);
  }
  const meta = f ? { ...f, authors: textToAuthors(f.authors) } : m;
  const preview = f ? { intext: meta.authors.length || meta.year ? harvardInText(meta) : d.intext, apa: meta.title ? apaReference(meta) : "" } : null;

  async function act(body, label) {
    setBusy(label);
    setMsg("");
    try {
      await api(`/api/documents/${d.id}`, { method: "PATCH", body });
      await onSaved();
      setMsg(label === "save" ? "Enregistré." : label === "redetect" ? "Référence détectée à nouveau : relis-la." : label === "undo" ? "Modification annulée." : "");
      if (label !== "verify") setOpen(false);
    } catch (e) {
      setMsg(e.message);
    }
    setBusy("");
  }

  return (
    <li className={`border rounded-lg p-2 bg-white ${verified ? "" : "border-amber-300"}`}>
      <div className="flex flex-wrap items-baseline gap-2 text-sm">
        <span className={verified ? "text-green-700" : "text-amber-700"} title={verified ? "Vérifiée par toi" : "À vérifier"}>{verified ? "✓" : "⚠"}</span>
        <span className="font-medium">({d.intext})</span>
        <span className="text-slate-600 flex-1 min-w-60">{m.title || d.title}</span>
        <span className="text-xs text-slate-500">{TYPES[m.type] || DOC_KINDS[d.kind] || d.kind}</span>
        {d.blob_url && <a href={d.blob_url} target="_blank" className="text-xs text-blue-700 underline">ouvrir</a>}
        <Link href={`/document/${d.id}`} className="text-xs text-blue-700 underline">texte</Link>
        <button onClick={() => (open ? setOpen(false) : startEdit())} className="text-xs px-2 py-0.5 rounded bg-slate-100 hover:bg-slate-200">{open ? "fermer" : "modifier"}</button>
        <button onClick={() => act({ verified: !verified }, "verify")} disabled={!!busy}
          className={`text-xs px-2 py-0.5 rounded ${verified ? "bg-green-100 text-green-800" : "bg-amber-500 text-white"}`}>
          {verified ? "vérifiée" : "marquer vérifiée"}
        </button>
      </div>
      {["notes", "own", "assignment"].includes(d.kind) && (
        <p className="text-xs text-red-700 ml-5">
          Non cité ({d.kind === "notes" ? "fiche perso" : d.kind === "own" ? "ton travail" : "consigne"}).{" "}
          <button onClick={() => act({ kind: "reading" }, "save")} className="underline">Le rendre citable à nouveau (lecture)</button>
        </p>
      )}
      {!open && d.reference && <p className="text-xs text-slate-500 mt-1 ml-5">{m.title ? apaReference(m) : d.reference}</p>}
      {msg && <p className="text-xs text-slate-600 ml-5">{msg}</p>}
      {open && f && (
        <div className="mt-2 grid sm:grid-cols-6 gap-2 text-xs">
          <label className="sm:col-span-2">Auteurs (un par ligne : Nom, Prénom ou Nom, I.)
            <textarea value={f.authors} onChange={(e) => setF({ ...f, authors: e.target.value })} rows={4} className="w-full border rounded px-1" />
            <span className="flex items-center gap-1"><input type="checkbox" checked={f.editors_only} onChange={(e) => setF({ ...f, editors_only: e.target.checked })} /> ce sont les directeurs d'ouvrage (eds)</span>
          </label>
          <div className="sm:col-span-4 grid sm:grid-cols-4 gap-2">
            <label className="sm:col-span-3">Titre exact (de l'article, du chapitre ou du livre)
              <input value={f.title} onChange={(e) => setF({ ...f, title: e.target.value })} className="w-full border rounded px-1" />
            </label>
            <label>Année
              <input value={f.year} onChange={(e) => setF({ ...f, year: e.target.value })} className="w-full border rounded px-1" placeholder="2022 ou n.d." />
            </label>
            <label>Type
              <select value={f.type} onChange={(e) => setF({ ...f, type: e.target.value })} className="w-full border rounded px-1">
                {Object.entries(TYPES).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
              </select>
            </label>
            {f.type === "lecture" && (
              <p className="sm:col-span-4 text-slate-500">
                Un cours se cite au nom de l'enseignant (auteur), avec l'année et le titre de la séance. Une séance en plusieurs vidéos ou diapos = une seule
                référence : utilise « Reprendre la référence de… » sur les autres documents de la séance. Dans le texte : (Enseignant, année, slide 12) ou
                (Enseignant, année, 14:32).
              </p>
            )}
            {f.type === "lecture" && (
              <label className="sm:col-span-2">Support
                <select value={f.medium} onChange={(e) => setF({ ...f, medium: e.target.value })} className="w-full border rounded px-1">
                  {["Lecture recording", "PowerPoint slides", "Lecture notes", "Lecture"].map((x) => <option key={x}>{x}</option>)}
                </select>
              </label>
            )}
            <label className="sm:col-span-3">{f.type === "chapter" ? "Titre du livre" : f.type === "article" ? "Revue" : f.type === "lecture" ? "Cours (code et intitulé)" : "Revue, site ou cours"}
              <input value={f.container} onChange={(e) => setF({ ...f, container: e.target.value })} className="w-full border rounded px-1" />
            </label>
            {f.type === "chapter" && (
              <label className="sm:col-span-4">Directeurs de l'ouvrage (Nom, I. and Nom, I.)
                <input value={f.book_editors} onChange={(e) => setF({ ...f, book_editors: e.target.value })} className="w-full border rounded px-1" />
              </label>
            )}
            {/* champs utiles selon le type (les autres restent cachés) */}
            {f.type === "article" && (
              <>
                <label title="Numéro du volume de la revue (sur la 1re page de l'article)">Volume<input value={f.volume} onChange={(e) => setF({ ...f, volume: e.target.value })} className="w-full border rounded px-1" /></label>
                <label title="Numéro du fascicule (issue)">Numéro<input value={f.issue} onChange={(e) => setF({ ...f, issue: e.target.value })} className="w-full border rounded px-1" /></label>
              </>
            )}
            {["article", "chapter"].includes(f.type) && (
              <label title="Pages de l'article ou du chapitre dans la revue ou le livre">Pages<input value={f.pages} onChange={(e) => setF({ ...f, pages: e.target.value })} className="w-full border rounded px-1" placeholder="31–38" /></label>
            )}
            {["article", "chapter", "book", "report"].includes(f.type) && (
              <label title="Identifiant 10.xxxx/… s'il existe (sinon laisser vide)">DOI<input value={f.doi} onChange={(e) => setF({ ...f, doi: e.target.value })} className="w-full border rounded px-1" placeholder="10.xxxx/… (facultatif)" /></label>
            )}
            {f.type !== "article" && (
              <label className="sm:col-span-2" title={f.type === "lecture" ? "L'université" : "La maison d'édition ou l'organisme"}>
                {f.type === "lecture" ? "Université" : f.type === "web" ? "Site ou organisme" : "Éditeur"}
                <input value={f.publisher} onChange={(e) => setF({ ...f, publisher: e.target.value })} className="w-full border rounded px-1" />
              </label>
            )}
            {!["article", "chapter", "book"].includes(f.type) || !f.doi ? (
              <label className="sm:col-span-2" title="Adresse de la page (Canvas, site…). Inutile si un DOI est indiqué.">Lien<input value={f.url} onChange={(e) => setF({ ...f, url: e.target.value })} className="w-full border rounded px-1" placeholder="https://…" /></label>
            ) : null}
          </div>
          <div className="sm:col-span-6 bg-slate-50 border rounded p-2">
            <p>Dans le texte : <strong>({preview.intext}{f.type === "lecture" ? (d.kind === "video" ? ", 14:32" : d.kind === "page" ? "" : ", slide 12") : ", p. X"})</strong>
              {f.type === "lecture" && !f.authors.trim() && <span className="text-amber-700"> · ajoute l'enseignant comme auteur (sinon le titre sert d'auteur)</span>}
            </p>
            <p>APA 7 : {preview.apa}</p>
          </div>
          {siblings.length > 0 && (
            <label className="sm:col-span-6">Reprendre la référence de… (même séance de cours, même ouvrage)
              <select defaultValue="" onChange={(e) => {
                const o = siblings.find((x) => String(x.id) === e.target.value);
                if (!o) return;
                const om = o.metadata || {};
                setF({ ...f, authors: authorsToText(om.authors), editors_only: !!om.editors_only, year: om.year || "", title: om.title || o.title || "", type: om.type || f.type,
                  container: om.container || "", book_editors: om.book_editors || "", volume: om.volume || "", issue: om.issue || "", publisher: om.publisher || "",
                  place: om.place || "", doi: om.doi || "", url: om.url || f.url, medium: om.medium || f.medium });
              }} className="w-full border rounded px-1">
                <option value="">— choisir un document du même module —</option>
                {siblings.map((x) => <option key={x.id} value={x.id}>({x.intext}) {x.metadata?.title || x.title}</option>)}
              </select>
            </label>
          )}
          <div className="sm:col-span-6 flex flex-wrap gap-2">
            <button onClick={() => act({ metadata: meta }, "save")} disabled={!!busy} className="px-2 py-1 rounded bg-slate-900 text-white disabled:opacity-50">{busy === "save" ? "…" : "Enregistrer"}</button>
            <button onClick={() => act({ metadata: { ...meta, verified: true } }, "save")} disabled={!!busy} className="px-2 py-1 rounded bg-green-700 text-white disabled:opacity-50">Enregistrer et marquer vérifiée</button>
            <button onClick={() => act({ redetect: true }, "redetect")} disabled={!!busy} className="px-2 py-1 rounded bg-slate-200">{busy === "redetect" ? "Détection…" : "Détecter automatiquement (Crossref)"}</button>
            <button onClick={() => confirm("Ce document est une fiche perso ou un de tes travaux : il ne sera plus jamais cité comme source (mais reste utilisable pour tes résumés). Continuer ?") && act({ kind: "notes" }, "save")}
              disabled={!!busy} className="px-2 py-1 rounded bg-white border text-red-700">Ne pas citer (fiche ou travail perso)</button>
            {d.history_count > 0 && <button onClick={() => act({ undo: true }, "undo")} disabled={!!busy} className="px-2 py-1 rounded bg-white border">Annuler la dernière modification</button>}
          </div>
        </div>
      )}
    </li>
  );
}

export default function References() {
  const [docs, setDocs] = useState(null);
  const [filter, setFilter] = useState("todo");
  const [search, setSearch] = useState("");
  const [busy, setBusy] = useState("");
  const [touched, setTouched] = useState(new Set());

  async function load() {
    const r = await api("/api/references");
    setDocs(r.documents);
  }
  useEffect(() => {
    load().catch(() => setDocs([]));
  }, []);

  const shown = useMemo(() => {
    const s = search.trim().toLowerCase();
    const NOT_CITED = ["notes", "own", "assignment"];
    return (docs || []).filter((d) => {
      const hidden = NOT_CITED.includes(d.kind);
      if (filter === "hidden") {
        if (!hidden) return false;
      } else if (hidden && !touched.has(d.id)) return false;
      if (!touched.has(d.id)) {
        if (filter === "todo" && d.metadata?.verified) return false;
        if (filter === "done" && !d.metadata?.verified) return false;
      }
      return !s || `${d.intext} ${d.title} ${d.metadata?.title || ""} ${d.course_code} ${d.chapter_title}`.toLowerCase().includes(s);
    });
  }, [docs, filter, search, touched]);

  async function detectAll() {
    const list = shown.filter((d) => !d.metadata?.verified && !["slides", "video", "page"].includes(d.kind));
    if (!confirm(`Relancer la détection automatique (Crossref) sur ${list.length} source(s) non vérifiée(s) ? (environ 1 centime chacune)`)) return;
    for (const [i, d] of list.entries()) {
      setBusy(`Détection ${i + 1}/${list.length} : ${d.title}`);
      await api(`/api/documents/${d.id}`, { method: "PATCH", body: { redetect: true } }).catch(() => {});
    }
    setBusy("");
    await load();
  }

  if (!docs) return <main className="p-6">Chargement…</main>;
  const citable = docs.filter((d) => !["notes", "own", "assignment"].includes(d.kind));
  const total = citable.length;
  const done = citable.filter((d) => d.metadata?.verified).length;

  // regroupement cours › module › chapitre
  const groups = [];
  for (const d of shown) {
    const key = `${d.course_id}|${d.module_id}|${d.chapter_id}`;
    let g = groups.find((x) => x.key === key);
    if (!g) groups.push((g = { key, label: [d.course_code || d.course_title, d.module_title, d.chapter_title].join(" › "), chapterId: d.chapter_id, items: [] }));
    g.items.push(d);
  }

  return (
    <main className="max-w-6xl mx-auto p-6 space-y-4">
      <h1 className="text-2xl font-semibold">Références</h1>
      <p className="text-sm text-slate-600">
        Toutes les sources de tes cours. L'appli les a remplies seule (texte du PDF, puis Crossref) : relis chacune, corrige si besoin (auteurs, titre exact,
        année, type…) et marque-la <strong>vérifiée</strong>. Chat, fiches, Atelier, vérificateur et export Word utilisent ces informations.
      </p>
      <div className="flex flex-wrap gap-2 items-center text-sm">
        <span className="font-medium">{done} / {total} vérifiée(s)</span>
        {[["todo", "À vérifier"], ["done", "Vérifiées"], ["all", "Toutes"], ["hidden", "Non citées (fiches, travaux)"]].map(([k, v]) => (
          <button key={k} onClick={() => { setFilter(k); setTouched(new Set()); }} className={`px-2 py-1 rounded ${filter === k ? "bg-[#003349] text-white" : "bg-white border"}`}>{v}</button>
        ))}
        <input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Chercher (auteur, titre, cours, chapitre…)" className="border rounded px-2 py-1 flex-1 min-w-60" />
        <button onClick={detectAll} disabled={!!busy} className="px-2 py-1 rounded bg-slate-200 hover:bg-slate-300 disabled:opacity-50">Détecter automatiquement les non vérifiées</button>
      </div>
      {busy && <p className="text-sm text-slate-600">{busy}</p>}
      {groups.length === 0 && <p className="text-slate-500">Rien à afficher avec ce filtre.</p>}
      {groups.map((g) => (
        <section key={g.key} className="space-y-1">
          <h2 className="text-sm font-semibold text-slate-700">
            <Link href={`/chapter/${g.chapterId}`} className="hover:underline">{g.label}</Link>
          </h2>
          <ul className="space-y-1">
            {g.items.map((d) => (
              <RefRow key={d.id} d={d} onSaved={async () => { setTouched((t) => new Set(t).add(d.id)); await load(); }}
                siblings={docs.filter((x) => x.module_id === d.module_id && x.id !== d.id && !["notes", "own", "assignment"].includes(x.kind))} />
            ))}
          </ul>
        </section>
      ))}
    </main>
  );
}
