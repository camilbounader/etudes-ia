"use client";

import { useRef, useState } from "react";
import { api } from "@/lib/api";

// Traduire ou résumer à la demande : tout le bloc, ou seulement le passage sélectionné.
// Les résultats s'affichent dessous, repliables, et rien n'est fait tant qu'on ne clique pas.
export default function TextTools({ children, getText, className = "" }) {
  const box = useRef(null);
  const [sel, setSel] = useState("");
  const [busy, setBusy] = useState("");
  const [results, setResults] = useState([]);
  const [bar, setBar] = useState(false);

  function readSelection() {
    const s = window.getSelection?.();
    if (!s || s.isCollapsed || !box.current) return setSel("");
    const node = s.anchorNode;
    if (node && box.current.contains(node.nodeType === 3 ? node.parentNode : node)) setSel(s.toString().trim());
    else setSel("");
  }

  async function run(mode, lang, scope) {
    const text = scope === "sel" ? sel : getText ? getText() : box.current?.innerText || "";
    if (!text.trim()) return;
    const key = `${mode}-${lang}-${scope}`;
    setBusy(key);
    try {
      const r = await api("/api/text-tool", { method: "POST", body: { mode, text, lang } });
      setResults((x) => [
        { id: Date.now(), mode, lang, scope, source: text.slice(0, 160), text: r.text, open: true },
        ...x,
      ]);
    } catch (e) {
      alert(e.message);
    }
    setBusy("");
  }

  const btn = (mode, lang, scope, label) => (
    <button onClick={() => run(mode, lang, scope)} disabled={!!busy || (scope === "sel" && !sel)}
      className="px-2 py-0.5 rounded bg-white border hover:bg-slate-100 disabled:opacity-40">
      {busy === `${mode}-${lang}-${scope}` ? "…" : label}
    </button>
  );

  return (
    <div className={className}>
      <div className="flex flex-wrap items-center gap-1 text-xs text-slate-600 mb-1">
        <button onClick={() => setBar(!bar)} className="px-2 py-0.5 rounded bg-slate-100 hover:bg-slate-200" title="Traduire ou résumer ce bloc, ou un passage sélectionné">
          🌐 Traduire / résumer {bar ? "▴" : "▾"}
        </button>
        {bar && (
          <>
            <span className="ml-1">Tout le bloc :</span>
            {btn("translate", "fr", "all", "Traduire en français")}
            {btn("summary", "fr", "all", "Résumer (FR)")}
            {btn("summary", "en", "all", "Summary (EN)")}
          </>
        )}
        {(bar || sel) && (
          <>
            <span className="ml-2">{sel ? `Sélection (${sel.split(/\s+/).length} mots) :` : "Sélectionne un passage pour :"}</span>
            {btn("translate", "fr", "sel", "la traduire")}
            {btn("translate", "en", "sel", "en anglais")}
            {btn("summary", "fr", "sel", "la résumer")}
          </>
        )}
      </div>
      <div ref={box} onMouseUp={readSelection} onKeyUp={readSelection} onTouchEnd={readSelection}>
        {children}
      </div>
      {results.map((r) => (
        <div key={r.id} className="mt-2 border-l-4 border-blue-300 bg-blue-50 rounded p-2 text-sm">
          <div className="flex justify-between gap-2 text-xs text-slate-600">
            <button onClick={() => setResults((x) => x.map((y) => (y.id === r.id ? { ...y, open: !y.open } : y)))} className="text-left">
              {r.open ? "▾" : "▸"} {r.mode === "translate" ? `Traduction (${r.lang === "fr" ? "français" : "anglais"})` : `Résumé (${r.lang === "fr" ? "français" : "anglais"})`}
              {r.scope === "sel" ? ` de : « ${r.source.slice(0, 70)}… »` : " du bloc"}
            </button>
            <span className="flex gap-2">
              <button onClick={() => navigator.clipboard?.writeText(r.text)} className="underline">copier</button>
              <button onClick={() => setResults((x) => x.filter((y) => y.id !== r.id))} className="underline">fermer</button>
            </span>
          </div>
          {r.open && <div className="whitespace-pre-wrap mt-1">{r.text}</div>}
        </div>
      ))}
    </div>
  );
}
