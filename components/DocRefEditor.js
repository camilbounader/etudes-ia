"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { api } from "@/lib/api";

const KINDS = {
  reading: "Lecture du corpus",
  slides: "Diapos du cours",
  screens: "Captures d'écran",
  page: "Page Canvas",
  web: "Page web",
  video: "Vidéo",
  notes: "Fiche perso",
  own: "Mon travail déjà rendu",
  assignment: "Consigne",
  other: "Autre",
};

// Fiche d'un document du corpus : où il est, l'ouvrir, corriger sa référence (avec annulation)
export default function DocRefEditor({ documentId, page, onChanged }) {
  const [doc, setDoc] = useState(null);
  const [form, setForm] = useState(null);
  const [busy, setBusy] = useState("");
  const [msg, setMsg] = useState("");

  async function load() {
    const r = await api(`/api/documents/${documentId}`);
    setDoc(r.document);
    setForm({ intext: r.document.intext || "", kind: r.document.kind, reference: r.document.reference || "", title: r.document.title || "" });
  }
  useEffect(() => {
    load().catch((e) => setMsg(e.message));
  }, [documentId]);

  async function save() {
    setBusy("save");
    try {
      await api(`/api/documents/${documentId}`, { method: "PATCH", body: form });
      await load();
      setMsg("Enregistré. Relance la vérification pour en tenir compte.");
      onChanged?.();
    } catch (e) {
      setMsg(e.message);
    }
    setBusy("");
  }
  async function undo() {
    setBusy("undo");
    try {
      await api(`/api/documents/${documentId}`, { method: "PATCH", body: { undo: true } });
      await load();
      setMsg("Dernière modification annulée.");
      onChanged?.();
    } catch (e) {
      setMsg(e.message);
    }
    setBusy("");
  }

  if (!doc || !form) return <p className="text-xs text-slate-500">{msg || "Chargement de la source…"}</p>;
  const history = doc.metadata?.history || [];
  const pageNum = String(page || "").match(/(\d+)/)?.[1];
  const openUrl = doc.blob_url ? (doc.kind === "video" || doc.kind === "page" ? doc.blob_url : `${doc.blob_url}${pageNum ? `#page=${pageNum}` : ""}`) : null;

  return (
    <div className="bg-slate-50 border rounded p-2 space-y-2 text-xs">
      <p>
        <strong>{doc.title}</strong>
        <br />
        <span className="text-slate-500">
          {[doc.course_code || doc.course_title, doc.module_title, doc.chapter_title].filter(Boolean).join(" › ")}
        </span>
      </p>
      <div className="flex flex-wrap gap-2">
        {openUrl && <a href={openUrl} target="_blank" className="px-2 py-0.5 rounded bg-white border hover:bg-slate-100">Ouvrir {pageNum ? `(page ${pageNum})` : ""}</a>}
        <Link href={`/document/${doc.id}`} target="_blank" className="px-2 py-0.5 rounded bg-white border hover:bg-slate-100">Voir le texte</Link>
        {doc.chapter_id && <Link href={`/chapter/${doc.chapter_id}`} target="_blank" className="px-2 py-0.5 rounded bg-white border hover:bg-slate-100">Chapitre</Link>}
      </div>
      <div className="grid sm:grid-cols-3 gap-2">
        <label className="sm:col-span-1">Citation courte
          <input value={form.intext} onChange={(e) => setForm({ ...form, intext: e.target.value })} className="w-full border rounded px-1 py-0.5" />
        </label>
        <label>Type
          <select value={form.kind} onChange={(e) => setForm({ ...form, kind: e.target.value })} className="w-full border rounded px-1 py-0.5">
            {Object.entries(KINDS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
          </select>
        </label>
        <label>Titre
          <input value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} className="w-full border rounded px-1 py-0.5" />
        </label>
        <label className="sm:col-span-3">Référence complète
          <textarea value={form.reference} onChange={(e) => setForm({ ...form, reference: e.target.value })} rows={2} className="w-full border rounded px-1 py-0.5" />
        </label>
      </div>
      <div className="flex flex-wrap gap-2 items-center">
        <button onClick={save} disabled={!!busy} className="px-2 py-0.5 rounded bg-slate-900 text-white disabled:opacity-50">{busy === "save" ? "…" : "Enregistrer"}</button>
        {history.length > 0 && (
          <button onClick={undo} disabled={!!busy} className="px-2 py-0.5 rounded bg-white border hover:bg-slate-100" title={`Revenir à : (${history[history.length - 1].intext})`}>
            Annuler la dernière modification
          </button>
        )}
        {msg && <span className="text-slate-600">{msg}</span>}
      </div>
    </div>
  );
}
