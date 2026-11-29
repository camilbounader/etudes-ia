import { q, vec } from "@/lib/db";
import { embedTexts } from "@/lib/gemini";
import { callClaude, parseJson, MODELS } from "@/lib/anthropic";
import { extractCitations, matchDocument } from "@/lib/citeParse";
import { stripNotes } from "@/lib/checks";

// Vérification d'un texte de Camil contre SON corpus, dans l'appli uniquement
// (rien n'est déposé dans une base anti-plagiat) :
//  1. passages copiés mot pour mot ou paraphrasés de trop près sans citation ;
//  2. idées reprises d'une fiche perso au lieu du corpus ;
//  3. citations qui ne correspondent pas à la source, à la page ou au bon auteur.

const words = (t) =>
  String(t || "")
    .toLowerCase()
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/[‘’`´]/g, "'")
    .match(/[a-z0-9']+/g) || [];

// plus longue suite de mots identiques entre deux textes
export function longestRun(a, b) {
  let best = 0;
  let bestEnd = 0;
  const prev = new Array(b.length + 1).fill(0);
  for (let i = 1; i <= a.length; i++) {
    let diag = 0;
    for (let j = 1; j <= b.length; j++) {
      const tmp = prev[j];
      prev[j] = a[i - 1] === b[j - 1] ? diag + 1 : 0;
      if (prev[j] > best) {
        best = prev[j];
        bestEnd = i;
      }
      diag = tmp;
    }
  }
  return { len: best, text: a.slice(bestEnd - best, bestEnd).join(" ") };
}

export function ngramShare(a, b, n = 4) {
  if (a.length < n) return 0;
  const set = new Set();
  for (let i = 0; i + n <= b.length; i++) set.add(b.slice(i, i + n).join(" "));
  let hit = 0;
  let tot = 0;
  for (let i = 0; i + n <= a.length; i++, tot++) if (set.has(a.slice(i, i + n).join(" "))) hit++;
  return tot ? hit / tot : 0;
}

// le texte copié est-il entre guillemets dans la phrase ?
function quotedIn(sentence, run) {
  const quotes = [...String(sentence).matchAll(/[“"«]([^”"»]{3,})[”"»]/g)].map((m) => words(m[1]).join(" "));
  return quotes.some((qt) => qt.includes(run) || run.includes(qt));
}

export function splitSentences(text) {
  const DOT = "\u2024"; // point protégé (abréviations, points dans les parenthèses)
  const out = [];
  const paras = String(text || "").split(/\n+/);
  for (const [pi, para0] of paras.entries()) {
    let para = para0.replace(/\(([^()]*)\)/g, (m) => m.replace(/\./g, DOT));
    para = para.replace(/\b(et al|e\.g|i\.e|cf|vs|pp|p|no|vol|ed|eds|fig|approx|ca)\./gi, (m) => m.replace(/\./g, DOT));
    const parts = para.match(/[^.!?]+(?:[.!?]+["”»)]*|$)/g) || [];
    for (const p of parts) {
      const t = p.replace(new RegExp(DOT, "g"), ".").trim();
      if (words(t).length >= 6) out.push({ text: t, para: pi });
    }
  }
  return out;
}

const SELECT = `select c.id, c.content, c.pdf_page, c.printed_page, d.id as document_id, d.title, d.intext, d.kind, d.blob_url,
                       ch.id as chapter_id, ch.title as chapter_title, m.title as module_title, co.code as course_code,
                       1 - (c.embedding <=> $1::vector) as score
                  from chunks c join documents d on d.id = c.document_id
                  join chapters ch on ch.id = d.chapter_id join modules m on m.id = ch.module_id join courses co on co.id = m.course_id`;

const where = (c) => ({ documentId: c.document_id, chapterId: c.chapter_id, location: [c.course_code, c.module_title, c.chapter_title].filter(Boolean).join(" › "), url: c.blob_url ? (c.kind === "video" || c.kind === "page" ? c.blob_url : `${c.blob_url}#page=${c.pdf_page}`) : null, excerpt: String(c.content || "").slice(0, 500) });

async function nearest(v, scope, k = 4) {
  const where = scope?.type === "course" ? "m.course_id = $2" : "true";
  const params = scope?.type === "course" ? [vec(v), Number(scope.id), k] : [vec(v), k];
  return q(`${SELECT} where ${where} and coalesce(c.kind, 'text') <> 'refs' order by c.embedding <=> $1::vector limit ${scope?.type === "course" ? "$3" : "$2"}`, params);
}
async function nearestInDoc(v, docId, k = 3) {
  return q(`${SELECT} where d.id = $2 and coalesce(c.kind, 'text') <> 'refs' order by c.embedding <=> $1::vector limit $3`, [vec(v), docId, k]);
}

const pageOf = (c) => (c.kind === "slides" ? `diapo ${c.pdf_page}` : c.printed_page ? `p. ${c.printed_page}` : `page PDF ${c.pdf_page}`);
const NOT_SOURCE = new Set(["notes", "own", "assignment"]);

export function bodyOnly(text) {
  const m = String(text || "").match(/^\s*(?:#+\s*)?(?:references?|reference list|bibliography|works cited|références|bibliographie|ai[- ]usage statement|déclaration d'usage de l'ia)\s*:?\s*$/im);
  return m ? String(text).slice(0, m.index) : String(text || "");
}

export async function checkText(text, { scope, literature = [] } = {}) {
  const sentences = splitSentences(stripNotes(bodyOnly(text))).slice(0, 260);
  if (!sentences.length) throw new Error("Texte vide ou trop court.");
  const docs = await q(`select id, title, intext, kind, reference from documents where intext is not null`);
  const pool = [...docs, ...literature.map((x) => ({ id: `lit-${x.id}`, intext: x.intext, title: x.title, kind: "external" }))];

  // phrases débarrassées des références pour la comparaison
  const clean = sentences.map((s) => s.text.replace(/\([^()]*\b(?:19|20)\d{2}[^()]*\)/g, " "));
  const vectors = await embedTexts(clean, "RETRIEVAL_QUERY");

  const similarity = [];
  const citations = [];
  for (const [i, s] of sentences.entries()) {
    const near = await nearest(vectors[i], scope, 4);
    const sw = words(clean[i]);
    const cites = extractCitations(s.text).map((c) => ({ ...c, doc: matchDocument(c, pool) }));

    // 1-2. copie, paraphrase proche, reprise d'une fiche
    for (const c of near) {
      const cw = words(c.content);
      const run = longestRun(sw, cw);
      const share = ngramShare(sw, cw, 4);
      const citedHere = cites.some((x) => x.doc && x.doc.id === c.document_id);
      const isQuoted = run.len >= 6 && quotedIn(s.text, run.text);
      let issue = null;
      if (NOT_SOURCE.has(c.kind) && (run.len >= 7 || share >= 0.3 || c.score >= 0.86)) issue = "fiche";
      else if (run.len >= 9 && !isQuoted) issue = citedHere ? "guillemets" : "copie";
      else if ((run.len >= 6 || share >= 0.3) && !citedHere && !isQuoted) issue = "paraphrase";
      if (issue) {
        similarity.push({
          sentence: s.text,
          issue,
          run: run.len >= 5 ? run.text : "",
          share: Math.round(share * 100),
          source: { intext: c.intext, title: c.title, page: pageOf(c), kind: c.kind, ...where(c) },
        });
        break; // un signalement par phrase suffit
      }
    }

    // 3. citations : à vérifier ensuite par Claude
    for (const c of cites) {
      const item = { sentence: s.text, raw: c.raw, page: c.page, intext: c.doc?.intext || null, title: c.doc?.title || null, documentId: typeof c.doc?.id === "number" ? c.doc.id : null };
      if (!c.doc) citations.push({ ...item, verdict: "inconnue", note: "Cette référence ne correspond à aucun document de l'appli (orthographe de l'auteur ou année ?). Si c'est une source hors corpus, vérifie-la à la main." });
      else if (NOT_SOURCE.has(c.doc.kind)) citations.push({ ...item, verdict: "fiche", note: "Cette citation renvoie à une fiche perso ou à ton propre travail, qui ne sont pas des sources : retrouve l'idée dans la lecture d'origine." });
      else if (c.doc.kind === "external") citations.push({ ...item, verdict: "hors-pensum", note: "Publication hors pensum retenue : l'appli n'en connaît que le résumé, vérifie la page dans le texte." });
      else {
        const own = await nearestInDoc(vectors[i], c.doc.id, 3);
        const best = near.find((x) => !NOT_SOURCE.has(x.kind));
        citations.push({ ...item, docId: c.doc.id, documentId: c.doc.id, own, alt: best && best.document_id !== c.doc.id && best.score > (own[0]?.score || 0) + 0.03 ? best : null });
      }
    }
  }

  // Jugement des citations par Claude (un seul appel, en lot)
  const toJudge = citations.filter((c) => c.docId);
  if (toJudge.length) {
    const items = toJudge.slice(0, 60).map((c, n) => ({
      n,
      sentence: c.sentence.slice(0, 600),
      citation: c.raw,
      cited_document: c.intext,
      cited_passages: c.own.map((p) => ({ page: pageOf(p), text: p.content.slice(0, 900) })),
      other_candidate: c.alt ? { document: c.alt.intext, page: pageOf(c.alt), text: c.alt.content.slice(0, 700) } : null,
    }));
    const r = await callClaude({
      feature: "vérification des citations",
      model: MODELS.main,
      max_tokens: 6000,
      system: `You check the citations of a Master's student's text against the passages of his course corpus. For each item, decide whether the cited document supports the sentence.
Verdicts:
- "ok": the cited document supports the idea (and the page, if given, matches one of the passages or is plausible).
- "page": right document but the page given does not match; give the page where the idea is ("suggested_page").
- "auteur": the idea comes from the other candidate rather than the cited document (or the cited author is only reported by another author: then suggest "X, cited in Y"); give "suggested".
- "non-trouve": nothing in the passages supports the sentence (it may be elsewhere in the text: say so with caution).
Answer ONLY with JSON: {"items":[{"n":0,"verdict":"ok|page|auteur|non-trouve","suggested":"","suggested_page":"","note":"one short sentence in French"}]}`,
      messages: [{ role: "user", content: JSON.stringify(items) }],
    });
    const verdicts = parseJson(r.text)?.items || [];
    for (const v of verdicts) {
      const c = toJudge[v.n];
      if (!c) continue;
      c.verdict = v.verdict || "ok";
      c.suggested = v.suggested || "";
      c.suggested_page = v.suggested_page || "";
      c.note = v.note || "";
    }
  }
  for (const c of citations) {
    if (c.own?.[0]) c.source = { ...where(c.own[0]), page: pageOf(c.own[0]), intext: c.own[0].intext, title: c.own[0].title, kind: c.own[0].kind };
    delete c.own;
    if (c.alt) c.alt = { intext: c.alt.intext, page: pageOf(c.alt), ...where(c.alt) };
    if (!c.verdict) c.verdict = "ok";
  }

  const count = (v) => citations.filter((c) => c.verdict === v).length;
  return {
    at: new Date().toISOString(),
    sentences: sentences.length,
    similarity,
    citations,
    summary: {
      copies: similarity.filter((s) => s.issue === "copie").length,
      guillemets: similarity.filter((s) => s.issue === "guillemets").length,
      paraphrases: similarity.filter((s) => s.issue === "paraphrase").length,
      fiches: similarity.filter((s) => s.issue === "fiche").length + count("fiche"),
      citations: citations.length,
      ok: count("ok"),
      problems: citations.length - count("ok") - count("hors-pensum"),
    },
  };
}
