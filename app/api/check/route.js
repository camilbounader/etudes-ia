import { guard } from "@/lib/auth";
import { ensureSchema } from "@/lib/schema";
import { q } from "@/lib/db";
import { checkText } from "@/lib/textCheck";

export const maxDuration = 300;

// POST { text, scopeType?, scopeId?, assignmentId? } : vérifie citations et similarité.
// Tout reste dans l'appli : rien n'est déposé dans une base anti-plagiat.
export async function POST(request) {
  const denied = await guard();
  if (denied) return denied;
  await ensureSchema();
  const { text, scopeType, scopeId, assignmentId } = await request.json();
  try {
    let scope = scopeType === "course" && scopeId ? { type: "course", id: Number(scopeId) } : { type: "master" };
    let literature = [];
    if (assignmentId) {
      const a = (await q(`select course_id, literature from assignments where id = $1`, [Number(assignmentId)]))[0];
      if (a?.course_id) scope = { type: "course", id: a.course_id };
      literature = (a?.literature?.items || []).filter((x) => x.kept);
    }
    const report = await checkText(text, { scope, literature });
    if (assignmentId) await q(`update assignments set text_check = $1 where id = $2`, [JSON.stringify(report), Number(assignmentId)]);
    return Response.json({ report });
  } catch (err) {
    return Response.json({ error: String(err.message || err) }, { status: 500 });
  }
}
