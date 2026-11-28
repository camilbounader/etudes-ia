import { guard } from "@/lib/auth";
import { ensureSchema } from "@/lib/schema";
import { q } from "@/lib/db";
import { runCheck } from "@/lib/checkStore";

export const maxDuration = 300;

// GET : vérifications enregistrées (les plus récentes d'abord)
export async function GET() {
  const denied = await guard();
  if (denied) return denied;
  await ensureSchema();
  const rows = await q(
    `select id, title, source, scope_type, scope_id, assignment_id, report->'summary' as summary, created_at, updated_at
       from text_checks order by updated_at desc limit 100`
  );
  return Response.json({ checks: rows });
}

// POST { title, text, source, scopeType, scopeId, assignmentId } : nouvelle vérification
export async function POST(request) {
  const denied = await guard();
  if (denied) return denied;
  await ensureSchema();
  const b = await request.json();
  try {
    if (!b.text?.trim()) return Response.json({ error: "Texte vide" }, { status: 400 });
    const row = (
      await q(
        `insert into text_checks (title, scope_type, scope_id, assignment_id, source, text) values ($1, $2, $3, $4, $5, $6) returning id`,
        [String(b.title || b.source || "Vérification").slice(0, 200), b.scopeType || null, b.scopeId ? Number(b.scopeId) : null, b.assignmentId ? Number(b.assignmentId) : null, b.source || null, b.text]
      )
    )[0];
    const report = await runCheck(row.id);
    return Response.json({ id: row.id, report });
  } catch (err) {
    return Response.json({ error: String(err.message || err) }, { status: 500 });
  }
}
