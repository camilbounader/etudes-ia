"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { api } from "@/lib/api";
import AutoText from "@/components/AutoText";
import CheckReport from "@/components/CheckReport";

// Vérifier n'importe quel texte (devoir, learning diary, Q&C) contre le corpus
export default function Verifier() {
  const [text, setText] = useState("");
  const [courses, setCourses] = useState([]);
  const [course, setCourse] = useState("");
  const [busy, setBusy] = useState(false);
  const [report, setReport] = useState(null);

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
      <AutoText value={text} onChange={(e) => setText(e.target.value)} min={12} label="Texte à vérifier" placeholder="Colle ici ton texte, avec ses citations (Auteur, année, p. X)…" />
      <button onClick={run} disabled={busy || !text.trim()} className="px-3 py-1.5 rounded bg-slate-900 text-white disabled:opacity-50">
        {busy ? "Vérification (1 à 3 min)…" : "Vérifier"}
      </button>
      <CheckReport report={report} />
    </main>
  );
}
