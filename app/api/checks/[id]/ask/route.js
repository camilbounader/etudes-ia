import { guard } from "@/lib/auth";
import { ensureSchema } from "@/lib/schema";
import { q } from "@/lib/db";
import { searchPassages } from "@/lib/search";
import { callClaudeBlocks, MODELS } from "@/lib/anthropic";
import { diversify, toDocumentBlock, renderAnswer } from "@/lib/chat";

export const maxDuration = 300;

// POST { message } : discuter du rapport (pourquoi ce signalement, comment reformuler, quelle source…)
export async function POST(request, { params }) {
  const denied = await guard();
  if (denied) return denied;
  await ensureSchema();
  const { id } = await params;
  const { message } = await request.json();
  try {
    const c = (await q(`select * from text_checks where id = $1`, [Number(id)]))[0];
    if (!c) return Response.json({ error: "Introuvable" }, { status: 404 });
    const chat = Array.isArray(c.chat) ? c.chat : [];
    const scope = c.scope_type === "course" && c.scope_id ? { type: "course", id: c.scope_id } : { type: "master" };
    const passages = diversify(await searchPassages(message, scope, 30), 10, 3);
    const report = c.report || {};
    const issues = [
      ...(report.similarity || []).map((x) => `- [${x.issue}] « ${x.sentence} » ~ (${x.source?.intext}, ${x.source?.page})`),
      ...(report.citations || []).filter((x) => x.verdict !== "ok").map((x) => `- [citation ${x.verdict}] (${x.raw}) dans « ${x.sentence} »${x.note ? ` : ${x.note}` : ""}`),
    ].join("\n");
    const system = `Tu aides Camil à corriger les citations et les passages signalés par la vérification de son texte (devoir de Master, UiT). Réponds en français, concrètement : explique le signalement, dis s'il est fondé ou non (la vérification automatique peut se tromper), et propose la correction (citation exacte, page, guillemets, reformulation en anglais de niveau Master, ou « X, cited in Y »). Cite les documents joints ; l'application ajoute la référence et la page. Les « fiche perso » ne sont pas des sources.
TEXTE VÉRIFIÉ :
${String(c.text).slice(0, 14000)}

SIGNALEMENTS :
${issues || "aucun"}`;
    const history = chat.slice(-10).map((m) => ({ role: m.role, content: m.content }));
    while (history.length && history[0].role !== "user") history.shift();
    const { blocks } = await callClaudeBlocks({
      feature: "vérification : discussion",
      model: MODELS.main,
      max_tokens: 4000,
      system,
      messages: [...history, { role: "user", content: [...passages.map(toDocumentBlock), { type: "text", text: message }] }],
    });
    const { segments, plain } = renderAnswer(blocks, passages);
    const next = [...chat, { role: "user", content: message }, { role: "assistant", content: plain, segments }].slice(-60);
    await q(`update text_checks set chat = $1, updated_at = now() where id = $2`, [JSON.stringify(next), c.id]);
    return Response.json({ chat: next });
  } catch (err) {
    return Response.json({ error: String(err.message || err) }, { status: 500 });
  }
}
