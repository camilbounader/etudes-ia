import { guard } from "@/lib/auth";
import { ensureSchema } from "@/lib/schema";
import { q } from "@/lib/db";

// POST { name, data (JPEG en base64, déjà réduit) } : ajoute une photo de fond
export async function POST(request) {
  const denied = await guard();
  if (denied) return denied;
  await ensureSchema();
  const { name, data } = await request.json();
  if (!data || data.length > 3_500_000) return Response.json({ error: "Image trop lourde" }, { status: 400 });
  const r = await q(`insert into bg_photos (name, data) values ($1, $2) returning id`, [String(name || "photo").slice(0, 120), data]);
  return Response.json({ url: `/api/bg/${r[0].id}`, name });
}

// DELETE ?id= : supprime une photo ajoutée
export async function DELETE(request) {
  const denied = await guard();
  if (denied) return denied;
  const id = Number(new URL(request.url).searchParams.get("id"));
  if (id) await q(`delete from bg_photos where id = $1`, [id]);
  return Response.json({ ok: true });
}
