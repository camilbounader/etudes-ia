import { q } from "@/lib/db";
import { checkText } from "@/lib/textCheck";

// (Re)lance une vérification enregistrée et garde son rapport
export async function runCheck(id) {
  const c = (await q(`select * from text_checks where id = $1`, [Number(id)]))[0];
  if (!c) throw new Error("Vérification introuvable");
  let scope = c.scope_type === "course" && c.scope_id ? { type: "course", id: c.scope_id } : { type: "master" };
  let literature = [];
  if (c.assignment_id) {
    const a = (await q(`select course_id, literature from assignments where id = $1`, [c.assignment_id]))[0];
    if (a?.course_id) scope = { type: "course", id: a.course_id };
    literature = (a?.literature?.items || []).filter((x) => x.kept);
  }
  const report = await checkText(c.text, { scope, literature });
  await q(`update text_checks set report = $1, updated_at = now() where id = $2`, [JSON.stringify(report), c.id]);
  if (c.assignment_id) await q(`update assignments set text_check = $1 where id = $2`, [JSON.stringify({ ...report, checkId: c.id, source: c.source }), c.assignment_id]);
  return report;
}
