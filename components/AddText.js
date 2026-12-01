"use client";

import { useState } from "react";
import { api } from "@/lib/api";
import AutoText from "@/components/AutoText";

// Ajouter ou remplacer le texte d'un document : coller un texte, ou lire un fichier
// (PDF avec numéros de page, Word, photo). Vidéo : transcription avec minutage.
const PAGE_MARK = /^\s*\[(?:p\.|page|diapo|slide)\s*(\d+)\]\s*$/im;

function pagesFromText(text) {
  const t = String(text || "").trim();
  if (!t) return [];
  // repères « [p. 12] » ou « [diapo 3] » en début de ligne : une page par repère
  if (PAGE_MARK.test(t)) {
    const out = [];
    const parts = t.split(/^\s*\[(?:p\.|page|diapo|slide)\s*(\d+)\]\s*$/gim);
    for (let i = 1; i < parts.length; i += 2) {
      const txt = (parts[i + 1] || "").trim();
      if (txt) out.push({ pdfPage: out.length + 1, printedPage: parts[i], text: txt });
    }
    if (out.length) return out;
  }
  // sinon : morceaux d'environ 3 000 caractères, coupés entre deux paragraphes
  const out = [];
  let cur = "";
  for (const para of t.split(/\n\s*\n|\n/)) {
    if (cur.length + para.length > 3000 && cur) {
      out.push(cur);
      cur = "";
    }
    cur += (cur ? "\n" : "") + para;
  }
  if (cur) out.push(cur);
  return out.map((x, i) => ({ pdfPage: i + 1, printedPage: null, text: x }));
}

export default function AddText({ doc, hasText, onDone }) {
  const [open, setOpen] = useState(!hasText);
  const [text, setText] = useState("");
  const [busy, setBusy] = useState("");
  const isVideo = doc.kind === "video";

  async function save(pages, rawText) {
    if (hasText && !confirm("Remplacer le texte actuel de ce document ?")) return;
    setBusy("Enregistrement et indexation…");
    try {
      if (isVideo) {
        await api(`/api/documents/${doc.id}/transcript`, { method: "POST", body: { text: rawText } });
      } else {
        await api(`/api/documents/${doc.id}/pages`, { method: "DELETE" });
        for (let i = 0; i < pages.length; i += 12) {
          setBusy(`Indexation ${Math.min(i + 12, pages.length)} / ${pages.length}…`);
          await api(`/api/documents/${doc.id}/pages`, { method: "POST", body: { pages: pages.slice(i, i + 12) } });
        }
        await api(`/api/documents/${doc.id}`, { method: "PATCH", body: { status: "ready" } });
      }
      setText("");
      setOpen(false);
      await onDone?.();
    } catch (e) {
      alert(e.message);
    }
    setBusy("");
  }

  async function fromFile(f) {
    setBusy(`${f.name} : lecture…`);
    try {
      if (/\.pdf$/i.test(f.name) && !isVideo) {
        const { extractPdf } = await import("@/lib/pdfClient");
        const { detectPagination } = await import("@/lib/pagination");
        const pages = await extractPdf(f, (i, n) => setBusy(`${f.name} : page ${i}/${n}`));
        const pag = doc.kind === "slides" ? { printed: pages.map(() => null) } : detectPagination(pages);
        await save(pages.map((p, i) => ({ pdfPage: i + 1, printedPage: pag.printed[i], text: p.text })).filter((p) => p.text.trim()), "");
      } else {
        const { fileToText } = await import("@/lib/fileText");
        const t = await fileToText(f, setBusy);
        setText(t);
        setBusy("");
      }
    } catch (e) {
      alert(e.message);
      setBusy("");
    }
  }

  return (
    <div className="bg-white border rounded-lg p-3 space-y-2 text-sm">
      <button onClick={() => setOpen(!open)} className="font-medium">
        {open ? "▾" : "▸"} {hasText ? "Remplacer le texte de ce document" : "Ajouter le texte de ce document"}
      </button>
      {open && (
        <>
          <p className="text-xs text-slate-500">
            {isVideo
              ? "Colle la transcription (sous-titres Panopto, YouTube…). Si les lignes commencent par un minutage (00:12:30 ou [12:30]), il est gardé pour citer le moment de la vidéo."
              : "Dépose le PDF (les numéros de page sont détectés), un Word ou une photo, ou colle le texte. Pour garder les pages en collant, mets une ligne « [p. 12] » avant chaque page."}
          </p>
          <label className="inline-block px-3 py-1.5 rounded bg-slate-200 hover:bg-slate-300 cursor-pointer">
            Lire un fichier
            <input type="file" accept=".pdf,.docx,.txt,.md,.vtt,.srt,image/*" className="hidden" onChange={(e) => { const f = e.target.files[0]; e.target.value = ""; if (f) fromFile(f); }} />
          </label>
          <AutoText value={text} onChange={(e) => setText(e.target.value)} min={6} max={20} label="Texte du document" placeholder={isVideo ? "Colle ici la transcription…" : "Colle ici le texte…"} />
          <button onClick={() => save(pagesFromText(text), text)} disabled={!!busy || !text.trim()} className="px-3 py-1.5 rounded bg-slate-900 text-white disabled:opacity-50">
            Enregistrer ce texte
          </button>
          {busy && <p className="text-slate-600">{busy}</p>}
        </>
      )}
    </div>
  );
}
