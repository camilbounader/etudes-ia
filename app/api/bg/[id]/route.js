import { q } from "@/lib/db";
import { isAuthed } from "@/lib/auth";

// Photo de fond ajoutée par Camil (stockée dans la base, en JPEG réduit)
export async function GET(request, { params }) {
  if (!(await isAuthed())) return new Response(null, { status: 401 });
  const { id } = await params;
  const r = (await q(`select data from bg_photos where id = $1`, [Number(id)]))[0];
  if (!r) return new Response("introuvable", { status: 404 });
  return new Response(Buffer.from(r.data, "base64"), {
    headers: { "Content-Type": "image/jpeg", "Cache-Control": "private, max-age=31536000, immutable" },
  });
}
