import { guard } from "@/lib/auth";
import { ensureSchema } from "@/lib/schema";
import { q } from "@/lib/db";
import { runCheck } from "@/lib/checkStore";

export const maxDuration = 300;

export async function GET(request, { params }) {
  const denied = await guard();
  if (denied) return denied;
  await ensureSchema();
  const { id } = await params;
  const c = (await q(`select * from text_checks where id = $1`, [Number(id)]))[0];
  if (!c) return Response.json({ error: "Introuvable" }, { status: 404 });
  return Response.json({ check: c });
}

// PUT { text?, title?, source?, rerun? } : met à jour le texte et relance la vérification
export async function PUT(request, { params }) {
  const denied = await guard();
  if (denied) return denied;
  await ensureSchema();
  const { id } = await params;
  const b = await request.json();
  try {
    if (b.text !== undefined) await q(`update text_checks set text = $1, source = coalesce($2, source) where id = $3`, [b.text, b.source || null, Number(id)]);
    if (b.title !== undefined) await q(`update text_checks set title = $1 where id = $2`, [b.title, Number(id)]);
    const report = b.rerun === false ? null : await runCheck(Number(id));
    return Response.json({ ok: true, report });
  } catch (err) {
    return Response.json({ error: String(err.message || err) }, { status: 500 });
  }
}

export async function DELETE(request, { params }) {
  const denied = await guard();
  if (denied) return denied;
  const { id } = await params;
  await q(`delete from text_checks where id = $1`, [Number(id)]);
  return Response.json({ ok: true });
}
