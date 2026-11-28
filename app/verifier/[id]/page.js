"use client";

import { useEffect, useRef, useState } from "react";
import { useParams, useRouter } from "next/navigation";
import Link from "next/link";
import { api } from "@/lib/api";
import AutoText from "@/components/AutoText";
import Answer from "@/components/Answer";
import SafeBoundary from "@/components/SafeBoundary";
import CheckReport from "@/components/CheckReport";
import { fileToText } from "@/lib/fileText";

// Une vérification : rapport actionnable, texte modifiable, relance, discussion
export default function CheckPage() {
  const { id } = useParams();
  const router = useRouter();
  const [c, setC] = useState(null);
  const [text, setText] = useState("");
  const [busy, setBusy] = useState("");
  const [msg, setMsg] = useState("");
  const [input, setInput] = useState("");
  const bottom = useRef(null);

  async function load() {
    const r = await api(`/api/checks/${id}`);
    setC(r.check);
    setText(r.check.text);
  }
  useEffect(() => {
    load().catch((e) => setMsg(e.message));
  }, [id]);

  async function rerun(body = {}) {
    setBusy("run");
    try {
      await api(`/api/checks/${id}`, { method: "PUT", body: { text, ...body } });
      await load();
      setMsg("Vérification mise à jour.");
    } catch (e) {
      alert(e.message);
    }
    setBusy("");
  }
  async function newVersion(f) {
    setBusy("run");
    try {
      const t = await fileToText(f, () => {});
      setText(t);
      await api(`/api/checks/${id}`, { method: "PUT", body: { text: t, source: f.name } });
      await load();
      setMsg(`Nouvelle version « ${f.name} » vérifiée.`);
    } catch (e) {
      alert(e.message);
    }
    setBusy("");
  }
  async function ask() {
    const m = input.trim();
    if (!m) return;
    setBusy("ask");
    setC((x) => ({ ...x, chat: [...(x.chat || []), { role: "user", content: m }] }));
    setInput("");
    try {
      const r = await api(`/api/checks/${id}/ask`, { method: "POST", body: { message: m } });
      setC((x) => ({ ...x, chat: r.chat }));
      setTimeout(() => bottom.current?.scrollIntoView({ behavior: "smooth" }), 50);
    } catch (e) {
      alert(e.message);
      setInput(m);
    }
    setBusy("");
  }

  if (!c) return <main className="p-6">{msg || "Chargement…"}</main>;
  const changed = text !== c.text;

  return (
    <main className="max-w-5xl mx-auto p-6 space-y-4">
      <nav className="text-sm text-slate-500">
        <Link href="/verifier" className="hover:underline">Vérifications</Link>
        {c.assignment_id && <> / <Link href={`/atelier/${c.assignment_id}`} className="hover:underline">atelier</Link></>}
      </nav>
      <input defaultValue={c.title} onBlur={(e) => e.target.value !== c.title && api(`/api/checks/${id}`, { method: "PUT", body: { title: e.target.value, rerun: false } })}
        className="text-2xl font-semibold bg-transparent w-full" />
      <div className="flex flex-wrap gap-2 items-center text-sm">
        <button onClick={() => rerun()} disabled={!!busy} className="px-3 py-1.5 rounded bg-slate-900 text-white disabled:opacity-50">
          {busy === "run" ? "Vérification (1 à 3 min)…" : changed ? "Vérifier le texte modifié" : "Relancer la vérification"}
        </button>
        <label className="px-3 py-1.5 rounded bg-slate-200 hover:bg-slate-300 cursor-pointer">
          Vérifier une nouvelle version (Word, PDF)
          <input type="file" accept=".docx,.pdf,.txt,.md" className="hidden" disabled={!!busy} onChange={(e) => { const f = e.target.files[0]; e.target.value = ""; if (f) newVersion(f); }} />
        </label>
        <button onClick={async () => { if (confirm("Supprimer cette vérification ?")) { await api(`/api/checks/${id}`, { method: "DELETE" }); router.push("/verifier"); } }}
          className="text-slate-400 hover:text-red-600 ml-auto">supprimer</button>
      </div>
      {msg && <p className="text-sm text-slate-600">{msg}</p>}
      {c.source && <p className="text-xs text-slate-500">Texte vérifié : {c.source}</p>}

      <SafeBoundary where="vérification : rapport">
        <CheckReport report={c.report} onChanged={() => setMsg("Source modifiée : clique « Relancer la vérification » pour mettre le rapport à jour.")} />
      </SafeBoundary>

      <details className="bg-white border rounded-lg p-3 text-sm">
        <summary className="cursor-pointer font-medium">Le texte vérifié (modifiable)</summary>
        <div className="mt-2">
          <AutoText value={text} onChange={(e) => setText(e.target.value)} min={10} max={40} label="Texte vérifié" />
          {changed && <p className="text-xs text-amber-700">Modifié : clique « Vérifier le texte modifié ».</p>}
        </div>
      </details>

      <section className="bg-white border rounded-lg p-3 space-y-3 text-sm">
        <h2 className="font-semibold">Discuter du rapport</h2>
        <p className="text-xs text-slate-500">Ex. : « Le signalement sur Yin est-il fondé ? », « Propose une reformulation de la phrase sur la cristallisation », « Comment citer Quarantelli via Staupe-Delgado ? »</p>
        {(c.chat || []).map((m, i) =>
          m.role === "user" ? (
            <div key={i} className="ml-12 bg-slate-900 text-white rounded-xl px-3 py-2 whitespace-pre-wrap">{m.content}</div>
          ) : (
            <div key={i} className="mr-6 border rounded-xl px-3 py-2">
              <SafeBoundary where="vérification : réponse" fallback={<div className="whitespace-pre-wrap">{m.content}</div>}>
                <Answer message={{ content: m.content, citations: { segments: m.segments } }} />
              </SafeBoundary>
            </div>
          )
        )}
        {busy === "ask" && <p className="text-slate-500">Réflexion…</p>}
        <div ref={bottom} />
        <div className="flex gap-2">
          <div className="flex-1">
            <AutoText value={input} onChange={(e) => setInput(e.target.value)} min={2} max={8} label="Ma question"
              onKeyDown={(e) => { if (e.key === "Enter" && (e.ctrlKey || e.metaKey)) ask(); }} placeholder="Ta question sur un signalement… (Ctrl+Entrée)" />
          </div>
          <button onClick={ask} disabled={!!busy || !input.trim()} className="px-4 rounded-lg bg-slate-900 text-white disabled:opacity-50">Envoyer</button>
        </div>
      </section>
    </main>
  );
}
