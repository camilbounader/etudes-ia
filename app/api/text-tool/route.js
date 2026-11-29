import { guard } from "@/lib/auth";
import { callClaude, MODELS } from "@/lib/anthropic";

export const maxDuration = 120;

// POST { mode: "translate" | "summary", text, lang: "fr" | "en" } : traduction ou résumé d'un passage
export async function POST(request) {
  const denied = await guard();
  if (denied) return denied;
  const { mode, text, lang = "fr" } = await request.json();
  if (!String(text || "").trim()) return Response.json({ error: "Rien à traiter" }, { status: 400 });
  const target = lang === "en" ? "English" : "French";
  const system =
    mode === "translate"
      ? `Translate the passage into ${target}, faithfully and naturally, for a Master's student who wants to understand it. Keep every citation exactly as written (e.g. (Tiller et al., 2022, p. 3)), keep verbatim quotations in their original language between quotation marks, keep placeholders like [À TOI : …] unchanged. Keep paragraph breaks. Output only the translation.`
      : `Summarise the passage in ${target} for a Master's student. Give: (1) the idea in one sentence, (2) what it proves or claims and on what basis (evidence, authors cited), (3) its role in the argument (definition, evidence, nuance, transition, critique…). Keep the authors' names. Short: 3 to 5 lines in total, no title. If the passage has several paragraphs, give one line per paragraph, then the overall idea.`;
  try {
    const r = await callClaude({ feature: mode === "translate" ? "traduction à la demande" : "résumé à la demande", model: MODELS.main, max_tokens: 4000, system, messages: [{ role: "user", content: String(text).slice(0, 30000) }] });
    return Response.json({ text: r.text.trim() });
  } catch (err) {
    return Response.json({ error: String(err.message || err) }, { status: 500 });
  }
}
