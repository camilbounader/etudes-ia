"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { api } from "@/lib/api";
import AutoText from "@/components/AutoText";
import CheckReport from "@/components/CheckReport";
import { fileToText } from "@/lib/fileText";

// Vérifier n'importe quel texte (devoir, learning diary, Q&C) contre le corpus
export default function Verifier() {
  const [text, setText] = useState("");
  const [courses, setCourses] = useState([]);
  const [course, setCourse] = useState("");
  const [busy, setBusy] = useState(false);
  const [report, setReport] = useState(null);
  const [gdoc, setGdoc] = useState("");
  const [status, setStatus] = useState("");
  async function loadFile(f) {
    setStatus(`${f.name} : lecture…`);
    try {
      setText(await fileToText(f, setStatus));
      setStatus(`✓ ${f.name} chargé : vérifie que c'est bien ta dernière version, puis clique « Vérifier ».`);
    } catch (e) {
      setStatus(`✗ ${e.message}`);
    }
  }
  async function loadGdoc() {
    setStatus("Lecture du Google Doc…");
    try {
      const r = await api("/api/files/gdoc", { method: "POST", body: { url: gdoc } });
      setText(r.text);
      setStatus("✓ Google Doc chargé.");
    } catch (e) {
      setStatus(`✗ ${e.message}`);
    }
  }

  useEffect(() => {
    api("/api/structure").then((d) => setCourses(d.courses || [])).catch(() => {});
  }, []);

  async function run() {
    setBusy(true);
    setReport(null);
    try {
      const r = await api("/api/check", { method: "POST", body: { text, scopeType: course ? "course" : "master", scopeId: course || null } });
      setReport(r.report);
    } catch (e) {
      alert(e.message);
    }
    setBusy(false);
  }

  return (
    <main className="max-w-4xl mx-auto p-6 space-y-4">
      <nav className="text-sm text-slate-500">
        <Link href="/" className="hover:underline">Accueil</Link> / <Link href="/ateliers" className="hover:underline">Atelier</Link>
      </nav>
      <h1 className="text-2xl font-semibold">Vérifier un texte (citations et copies)</h1>
      <p className="text-sm text-slate-600">
        Colle ton texte : l'outil repère les passages copiés ou paraphrasés de trop près sans citation, les idées reprises de tes fiches perso, et les citations
        qui ne correspondent pas à la source, à la page ou au bon auteur. Tout reste dans l'appli : rien n'est déposé dans une base anti-plagiat. Coût : quelques
        centimes.
      </p>
      <select value={course} onChange={(e) => setCourse(e.target.value)} className="border rounded px-2 py-1 text-sm">
        <option value="">Comparer avec tout le master</option>
        {courses.map((c) => (
          <option key={c.id} value={c.id}>Comparer avec {c.code || c.title}</option>
        ))}
      </select>
      <div className="bg-white border rounded-lg p-3 space-y-2 text-sm">
        <p className="font-medium">Ta version modifiée ailleurs :</p>
        <div className="flex flex-wrap gap-2 items-center">
          <label className="px-3 py-1.5 rounded bg-slate-200 hover:bg-slate-300 cursor-pointer">
            Déposer le fichier (Word ou PDF)
            <input type="file" accept=".docx,.pdf,.txt,.md" className="hidden" onChange={(e) => { const f = e.target.files[0]; e.target.value = ""; if (f) loadFile(f); }} />
          </label>
          <span className="text-slate-500">ou</span>
          <input value={gdoc} onChange={(e) => setGdoc(e.target.value)} placeholder="lien du Google Doc créé par l'appli" className="border rounded px-2 py-1 flex-1 min-w-60" />
          <button onClick={loadGdoc} disabled={!gdoc.trim()} className="px-3 py-1.5 rounded bg-slate-200 hover:bg-slate-300 disabled:opacity-50">Charger</button>
        </div>
        <p className="text-xs text-slate-500">La liste de références et la déclaration IA sont ignorées : seul le corps du texte est vérifié.</p>
        {status && <p>{status}</p>}
      </div>
      <AutoText value={text} onChange={(e) => setText(e.target.value)} min={12} label="Texte à vérifier" placeholder="Colle ici ton texte, avec ses citations (Auteur, année, p. X)…" />
      <button onClick={run} disabled={busy || !text.trim()} className="px-3 py-1.5 rounded bg-slate-900 text-white disabled:opacity-50">
        {busy ? "Vérification (1 à 3 min)…" : "Vérifier"}
      </button>
      <CheckReport report={report} />
    </main>
  );
}
