import { list, del } from "@vercel/blob";
import { guard } from "@/lib/auth";
import { ensureSchema } from "@/lib/schema";
import { q } from "@/lib/db";
import { storeBuffer } from "@/lib/fileStore";

export const maxDuration = 300;

// GET : place occupée dans Vercel Blob (offre gratuite : 1 Go) et plus gros fichiers
export async function GET() {
  const denied = await guard();
  if (denied) return denied;
  await ensureSchema();
  try {
    const blobs = [];
    let cursor;
    do {
      const r = await list({ cursor, limit: 1000 });
      blobs.push(...r.blobs);
      cursor = r.hasMore ? r.cursor : undefined;
    } while (cursor);
    const total = blobs.reduce((n, b) => n + b.size, 0);
    const docs = await q(`select id, title, kind, blob_url from documents where blob_url is not null`);
    const byUrl = new Map(docs.map((d) => [d.blob_url, d]));
    const largest = blobs
      .sort((a, b) => b.size - a.size)
      .slice(0, 40)
      .map((b) => ({ url: b.url, path: b.pathname, size: b.size, doc: byUrl.get(b.url) || null }));
    return Response.json({ total, count: blobs.length, limit: 1024 ** 3, largest });
  } catch (err) {
    return Response.json({ error: String(err.message || err) }, { status: 500 });
  }
}

// DELETE { url } : supprime le fichier d'origine ; le texte, les passages et les
// références restent dans l'appli (seul le lien vers le fichier disparaît)
export async function DELETE(request) {
  const denied = await guard();
  if (denied) return denied;
  await ensureSchema();
  const { url } = await request.json();
  if (!url) return Response.json({ error: "Adresse manquante" }, { status: 400 });
  try {
    await del(url);
    await q(`update documents set blob_url = null where blob_url = $1`, [url]);
    return Response.json({ ok: true });
  } catch (err) {
    return Response.json({ error: String(err.message || err) }, { status: 500 });
  }
}

// POST { action: "migrate" } : déplace les fichiers d'origine de Vercel Blob vers
// Google Drive (dossier de l'appli), met à jour les liens, puis libère Blob.
// Traite des fichiers pendant ~4 min et renvoie ce qui reste ; la page relance.
export async function POST(request) {
  const denied = await guard();
  if (denied) return denied;
  await ensureSchema();
  const { action } = await request.json().catch(() => ({}));
  if (action !== "migrate") return Response.json({ error: "Action inconnue" }, { status: 400 });
  const started = Date.now();
  const docs = await q(`select distinct blob_url from documents where blob_url like '%blob.vercel-storage.com%'`);
  const blobs = [];
  let cursor;
  do {
    const r = await list({ cursor, limit: 1000 });
    blobs.push(...r.blobs);
    cursor = r.hasMore ? r.cursor : undefined;
  } while (cursor);
  const sizeOf = new Map(blobs.map((b) => [b.url, b.size]));
  // les plus petits d'abord : beaucoup de place libérée vite, peu de risque de dépasser le temps
  const todo = docs.map((d) => d.blob_url).sort((a, b) => (sizeOf.get(a) || 0) - (sizeOf.get(b) || 0));
  let moved = 0, freed = 0;
  const failed = [];
  for (const url of todo) {
    if (Date.now() - started > 230_000) break;
    try {
      const size = sizeOf.get(url);
      if (size === undefined) {
        // fichier déjà absent de Blob : on retire seulement le lien mort
        await q(`update documents set blob_url = null where blob_url = $1`, [url]);
        continue;
      }
      const res = await fetch(url);
      if (!res.ok) throw new Error(`lecture Blob ${res.status}`);
      const buf = Buffer.from(await res.arrayBuffer());
      const name = decodeURIComponent(url.split("?")[0].split("/").pop() || "fichier");
      const stored = await storeBuffer(buf, name, res.headers.get("content-type") || "application/octet-stream");
      await q(`update documents set blob_url = $2 where blob_url = $1`, [url, stored.url]);
      await del(url);
      moved++;
      freed += size;
    } catch (err) {
      failed.push({ url, error: String(err.message || err) });
    }
  }
  const left = (await q(`select count(distinct blob_url)::int as n from documents where blob_url like '%blob.vercel-storage.com%'`))[0].n;
  return Response.json({ moved, freed, failed, left: left - failed.length > 0 ? left : 0, leftTotal: left });
}
