"use client";

// Rapport de vérification : copies et paraphrases proches, fiches, citations
const ISSUE = {
  copie: ["Copie mot à mot sans guillemets ni citation", "text-red-700"],
  guillemets: ["Mot à mot, cité, mais sans guillemets : mets des guillemets ou reformule", "text-amber-700"],
  paraphrase: ["Paraphrase très proche, sans citer cette source", "text-amber-700"],
  fiche: ["Repris d'une fiche perso ou de ton travail : retrouve la source dans le corpus", "text-red-700"],
};
const VERDICT = {
  ok: ["✓ correspond", "text-green-700"],
  page: ["⚠ bonne source, mauvaise page", "text-amber-700"],
  auteur: ["⚠ l'idée vient d'un autre auteur", "text-red-700"],
  "non-trouve": ["⚠ non retrouvée dans la source", "text-amber-700"],
  inconnue: ["⚠ source absente de l'appli", "text-amber-700"],
  fiche: ["✗ renvoie à une fiche perso", "text-red-700"],
  "hors-pensum": ["• hors pensum (page à vérifier)", "text-slate-600"],
};

export default function CheckReport({ report }) {
  if (!report) return null;
  const s = report.summary;
  const problems = report.citations.filter((c) => c.verdict !== "ok");
  const ok = report.citations.filter((c) => c.verdict === "ok");
  return (
    <div className="space-y-3 text-sm">
      <div className="bg-white border rounded-lg p-3">
        <p className="font-medium">
          {report.sentences} phrases vérifiées · {s.citations} citation(s), {s.ok} conforme(s), {s.problems} à revoir · {s.copies} copie(s), {s.guillemets} guillemets manquants,{" "}
          {s.paraphrases} paraphrase(s) proche(s), {s.fiches} reprise(s) de fiche
        </p>
        <p className="text-xs text-slate-500 mt-1">
          Comparaison avec ton corpus uniquement, dans l'appli : ton texte n'est envoyé à aucune base anti-plagiat. Les sources absentes de l'appli (livres non
          importés, internet) ne sont pas couvertes.
        </p>
      </div>

      {report.similarity.length > 0 && (
        <section className="bg-white border rounded-lg p-3 space-y-2">
          <h3 className="font-semibold">Passages trop proches d'une source</h3>
          {report.similarity.map((x, i) => (
            <div key={i} className="border-t pt-2">
              <p className={`font-medium ${ISSUE[x.issue][1]}`}>{ISSUE[x.issue][0]}</p>
              <p className="italic">« {x.sentence} »</p>
              <p className="text-slate-600">
                Source proche : ({x.source.intext}, {x.source.page}){x.source.kind === "notes" ? " — fiche perso" : ""}
                {x.run && <> · passage identique : « {x.run} »</>}
              </p>
            </div>
          ))}
        </section>
      )}

      {problems.length > 0 && (
        <section className="bg-white border rounded-lg p-3 space-y-2">
          <h3 className="font-semibold">Citations à revoir</h3>
          {problems.map((c, i) => (
            <div key={i} className="border-t pt-2">
              <p className={`font-medium ${VERDICT[c.verdict]?.[1] || ""}`}>
                ({c.raw}) {VERDICT[c.verdict]?.[0] || c.verdict}
              </p>
              <p className="italic">« {c.sentence} »</p>
              {c.note && <p>{c.note}</p>}
              {(c.suggested || c.suggested_page) && (
                <p className="text-slate-600">Suggestion : {[c.suggested, c.suggested_page].filter(Boolean).join(", ")}</p>
              )}
            </div>
          ))}
        </section>
      )}

      {ok.length > 0 && (
        <details className="bg-white border rounded-lg p-3">
          <summary className="cursor-pointer">Citations conformes ({ok.length})</summary>
          <ul className="mt-2 space-y-1">
            {ok.map((c, i) => (
              <li key={i} className="text-green-700">✓ ({c.raw})</li>
            ))}
          </ul>
        </details>
      )}
    </div>
  );
}
