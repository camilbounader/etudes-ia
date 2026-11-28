"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { api } from "@/lib/api";
import AutoText from "@/components/AutoText";
import { fileToText } from "@/lib/fileText";

// Vérifications enregistrées + nouvelle vérification (texte, fichier ou Google Doc)
export default function Verifier() {
  const router = useRouter();
  const [list, setList] = useState(null);
  const [text, setText] = useState("");
  const [title, setTitle] = useState("");
  const [source, setSource] = useState("");
  const [courses, setCourses] = useState([]);
  const [course, setCourse] = useState("");
  const [busy, setBusy] = useState(false);
  const [gdoc, setGdoc] = useState("");
  const [status, setStatus] = useState("");

  useEffect(() => {
    api("/api/checks").then((d) => setList(d.checks)).catch(() => setList([]));
    api("/api/structure").then((d) => setCourses(d.courses || [])).catch(() => {});
  }, []);

  async function loadFile(f) {
    setStatus(`${f.name} : lecture…`);
    try {
      setText(await fileToText(f, setStatus));
      setSource(f.name);
      if (!title) setTitle(f.name.replace(/\.[a-z0-9]+$/i, ""));
      setStatus(`✓ ${f.name} chargé : vérifie que c'est bien ta dernière version.`);
    } catch (e) {
      setStatus(`✗ ${e.message}`);
    }
  }
  async function loadGdoc() {
    setStatus("Lecture du Google Doc…");
    try {
      const r = await api("/api/files/gdoc", { method: "POST", body: { url: gdoc } });
      setText(r.text);
      setSource("Google Doc");
      setStatus("✓ Google Doc chargé.");
    } catch (e) {
      setStatus(`✗ ${e.message}`);
    }
  }
  async function run() {
    setBusy(true);
    try {
      const r = await api("/api/checks", { method: "POST", body: { title: title || "Vérification", text, source, scopeType: course ? "course" : "master", scopeId: course || null } });
      router.push(`/verifier/${r.id}`);
    } catch (e) {
      alert(e.message);
      setBusy(false);
    }
  }

  return (
    <main className="max-w-4xl mx-auto p-6 space-y-4">
      <nav className="text-sm text-slate-500">
        <Link href="/" className="hover:underline">Accueil</Link> / <Link href="/ateliers" className="hover:underline">Atelier</Link>
      </nav>
      <h1 className="text-2xl font-semibold">Vérifier un texte (citations et copies)</h1>
      <p className="text-sm text-slate-600">
        L'outil repère les passages copiés ou paraphrasés de trop près sans citation, les idées reprises de tes fiches, et les citations qui ne correspondent pas
        à la source, à la page ou au bon auteur. Chaque vérification est gardée : tu peux la rouvrir, corriger les sources, la relancer sur une nouvelle version
        et en discuter. Rien n'est déposé dans une base anti-plagiat.
      </p>

      {list?.length > 0 && (
        <section className="bg-white border rounded-xl p-3 text-sm">
          <h2 className="font-semibold mb-2">Mes vérifications</h2>
          <ul className="space-y-1">
            {list.map((c) => (
              <li key={c.id} className="flex justify-between gap-3 border-t pt-1">
                <Link href={`/verifier/${c.id}`} className="text-blue-700 hover:underline">{c.title}</Link>
                <span className="text-xs text-slate-500">
                  {c.summary ? `${c.summary.problems} citation(s) à revoir · ${c.summary.copies + c.summary.paraphrases + c.summary.fiches} passage(s) signalé(s) · ` : ""}
                  {new Date(c.updated_at).toLocaleString("fr-FR")}
                </span>
              </li>
            ))}
          </ul>
        </section>
      )}

      <section className="bg-white border rounded-xl p-3 space-y-2 text-sm">
        <h2 className="font-semibold">Nouvelle vérification</h2>
        <input value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Titre (ex. Q1 version finale)" className="w-full border rounded px-2 py-1" />
        <div className="flex flex-wrap gap-2 items-center">
          <label className="px-3 py-1.5 rounded bg-slate-200 hover:bg-slate-300 cursor-pointer">
            Déposer le fichier (Word ou PDF)
            <input type="file" accept=".docx,.pdf,.txt,.md" className="hidden" onChange={(e) => { const f = e.target.files[0]; e.target.value = ""; if (f) loadFile(f); }} />
          </label>
          <span className="text-slate-500">ou</span>
          <input value={gdoc} onChange={(e) => setGdoc(e.target.value)} placeholder="lien du Google Doc créé par l'appli" className="border rounded px-2 py-1 flex-1 min-w-60" />
          <button onClick={loadGdoc} disabled={!gdoc.trim()} className="px-3 py-1.5 rounded bg-slate-200 hover:bg-slate-300 disabled:opacity-50">Charger</button>
        </div>
        {status && <p>{status}</p>}
        <select value={course} onChange={(e) => setCourse(e.target.value)} className="border rounded px-2 py-1">
          <option value="">Comparer avec tout le master</option>
          {courses.map((c) => (
            <option key={c.id} value={c.id}>Comparer avec {c.code || c.title}</option>
          ))}
        </select>
        <AutoText value={text} onChange={(e) => setText(e.target.value)} min={10} label="Texte à vérifier" placeholder="… ou colle ici ton texte. La liste de références et la déclaration IA sont ignorées." />
        <button onClick={run} disabled={busy || !text.trim()} className="px-3 py-1.5 rounded bg-slate-900 text-white disabled:opacity-50">
          {busy ? "Vérification (1 à 3 min)…" : "Vérifier"}
        </button>
      </section>
    </main>
  );
}
