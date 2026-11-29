import { guard } from "@/lib/auth";
import { ensureSchema } from "@/lib/schema";
import { q } from "@/lib/db";

// GET : toutes les sources, rangées par cours › module › chapitre, avec leurs champs bibliographiques
export async function GET() {
  const denied = await guard();
  if (denied) return denied;
  await ensureSchema();
  const rows = await q(
    `select d.id, d.title, d.kind, d.intext, d.reference, d.blob_url, d.metadata - 'history' as metadata,
            coalesce(jsonb_array_length(d.metadata->'history'), 0) as history_count,
            ch.id as chapter_id, ch.title as chapter_title, m.id as module_id, m.title as module_title,
            co.id as course_id, co.code as course_code, co.title as course_title, co.semester
       from documents d join chapters ch on ch.id = d.chapter_id join modules m on m.id = ch.module_id join courses co on co.id = m.course_id
      where d.kind not in ('notes', 'own', 'assignment')
      order by co.semester nulls last, co.code nulls last, co.id, m.position, m.id, ch.position, ch.id, d.id`
  );
  return Response.json({ documents: rows });
}
