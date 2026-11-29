import { del } from "@vercel/blob";
import { driveIdOf, deleteFile } from "@/lib/fileStore";
import { guard } from "@/lib/auth";
import { q } from "@/lib/db";
import { detectMetadata } from "@/lib/metadata";
import { harvardInText, harvardReference } from "@/lib/harvard";

export const maxDuration = 60;

// GET : détail d'un document avec la correspondance des pages
export async function GET(request, { params }) {
  const denied = await guard();
  if (denied) return denied;
  const { id } = await params;
  const docs = await q(
    `select d.*, ch.title as chapter_title, m.id as module_id, m.title as module_title, co.id as course_id, co.code as course_code, co.title as course_title
       from documents d left join chapters ch on ch.id = d.chapter_id left join modules m on m.id = ch.module_id left join courses co on co.id = m.course_id
      where d.id = $1`,
    [Number(id)]
  );
  if (!docs.length) return Response.json({ error: "Introuvable" }, { status: 404 });
  const pages = await q(
    `select pdf_page, printed_page, left(text, 160) as preview from pages where document_id = $1 order by pdf_page`,
    [Number(id)]
  );
  // ?full=1 : tout le texte indexé (pour vérifier une transcription ou une capture)
  if (new URL(request.url).searchParams.get("full")) {
    const chunks = await q(
      `select pdf_page, printed_page, content, kind from chunks where document_id = $1 order by pdf_page, id`,
      [Number(id)]
    );
    return Response.json({ document: docs[0], pages, chunks });
  }
  return Response.json({ document: docs[0], pages });
}

// PATCH : { intext?, reference?, kind?, status?, offset? }
// Changer le décalage recalcule le numéro imprimé de toutes les pages.
export async function PATCH(request, { params }) {
  const denied = await guard();
  if (denied) return denied;
  const { id } = await params;
  const docId = Number(id);
  const b = await request.json();

  // Relance la détection de la référence Harvard à partir des pages stockées
  if (b.redetect) {
    const doc = (await q(`select title from documents where id = $1`, [docId]))[0];
    const pages = await q(
      `select text, printed_page from pages where document_id = $1 order by pdf_page`,
      [docId]
    );
    const nums = pages.map((p) => Number(p.printed_page)).filter((n) => n > 0);
    const printedRange = nums.length ? `${Math.min(...nums)}–${Math.max(...nums)}` : "";
    const firstPagesText = pages.slice(0, 3).map((p) => p.text).join("\n\n");
    const { metadata, intext, reference } = await detectMetadata({ title: doc?.title || "", printedRange, firstPagesText });
    if (metadata.error) return Response.json({ error: metadata.error }, { status: 500 });
    // l'état précédent reste dans l'historique (bouton « annuler »)
    const cur = (await q(`select intext, reference, kind, title, metadata from documents where id = $1`, [docId]))[0] || {};
    const hist = Array.isArray(cur.metadata?.history) ? cur.metadata.history : [];
    const { history: _h, ...prevMeta } = cur.metadata || {};
    const history = [...hist, { intext: cur.intext, reference: cur.reference, kind: cur.kind, title: cur.title, metadata: prevMeta, at: new Date().toISOString() }].slice(-15);
    await q(
      `update documents set metadata = $1, intext = $2, reference = $3, title = coalesce(nullif($4, ''), title) where id = $5`,
      [JSON.stringify({ ...metadata, history, verified: false }), intext, reference, metadata.title || "", docId]
    );
    return Response.json({ ok: true, intext, reference });
  }

  // Marquer la référence comme vérifiée (ou non) par Camil
  if (b.verified !== undefined && Object.keys(b).length === 1) {
    await q(`update documents set metadata = jsonb_set(coalesce(metadata, '{}'::jsonb), '{verified}', $1::jsonb) where id = $2`, [JSON.stringify(!!b.verified), docId]);
    return Response.json({ ok: true });
  }

  // Annuler la dernière modification de référence (auteur, type, référence, titre)
  if (b.undo) {
    const cur = (await q(`select metadata from documents where id = $1`, [docId]))[0];
    const hist = Array.isArray(cur?.metadata?.history) ? [...cur.metadata.history] : [];
    const last = hist.pop();
    if (!last) return Response.json({ error: "Rien à annuler" }, { status: 400 });
    const restoredMeta = { ...(last.metadata || cur.metadata || {}), history: hist };
    await q(`update documents set intext = $1, reference = $2, kind = $3, title = $4, metadata = $5 where id = $6`, [
      last.intext,
      last.reference,
      last.kind,
      last.title,
      JSON.stringify(restoredMeta),
      docId,
    ]);
    return Response.json({ ok: true, restored: last });
  }

  // Avant toute modification à la main : on garde l'état précédent (pour « annuler »)
  if (["intext", "reference", "kind", "title", "metadata"].some((f) => b[f] !== undefined)) {
    const cur = (await q(`select intext, reference, kind, title, metadata from documents where id = $1`, [docId]))[0];
    if (cur) {
      const hist = Array.isArray(cur.metadata?.history) ? cur.metadata.history : [];
      const { history: _h, ...prevMeta } = cur.metadata || {};
      const entry = { intext: cur.intext, reference: cur.reference, kind: cur.kind, title: cur.title, metadata: prevMeta, at: new Date().toISOString() };
      await q(`update documents set metadata = jsonb_set(coalesce(metadata, '{}'::jsonb), '{history}', $1::jsonb) where id = $2`, [JSON.stringify([...hist, entry].slice(-15)), docId]);
    }
  }

  // Champs bibliographiques modifiés à la main (auteurs, année, titre exact…) :
  // la citation courte et la référence complète sont recalculées
  if (b.metadata) {
    const cur = (await q(`select metadata from documents where id = $1`, [docId]))[0]?.metadata || {};
    const meta = { ...cur, ...b.metadata, error: undefined, ref_ok: true, edited_at: new Date().toISOString() };
    const intext = meta.authors?.length || meta.year ? harvardInText(meta) : b.intext;
    const reference = meta.title ? harvardReference(meta) : undefined;
    await q(
      `update documents set metadata = $1, intext = coalesce($2, intext), reference = coalesce($3, reference) where id = $4`,
      [JSON.stringify(meta), intext || null, reference || null, docId]
    );
    if (b.intext === undefined) return Response.json({ ok: true, intext, reference });
  }

  // Une référence saisie ou validée à la main n'est plus signalée dans le Bilan
  if (b.intext !== undefined || b.refOk) {
    await q(`update documents set metadata = (coalesce(metadata, '{}'::jsonb) - 'error') || '{"ref_ok":true}'::jsonb where id = $1`, [docId]);
  }
  for (const field of ["intext", "reference", "kind", "status", "title"]) {
    if (b[field] !== undefined) {
      await q(`update documents set ${field} = $1 where id = $2`, [b[field], docId]);
    }
  }
  if (b.offset !== undefined) {
    const off = b.offset === null || b.offset === "" ? null : Number(b.offset);
    await q(`update documents set page_offset = $1, page_confidence = 1 where id = $2`, [off, docId]);
    const expr = off === null ? "null" : `case when pdf_page + $2 >= 1 then (pdf_page + $2)::text else null end`;
    const params2 = off === null ? [docId] : [docId, off];
    await q(`update pages set printed_page = ${expr} where document_id = $1`, params2);
    await q(`update chunks set printed_page = ${expr} where document_id = $1`, params2);
  }
  return Response.json({ ok: true });
}

// DELETE : supprime le document, ses passages et le PDF stocké
export async function DELETE(request, { params }) {
  const denied = await guard();
  if (denied) return denied;
  const { id } = await params;
  const rows = await q(`delete from documents where id = $1 returning blob_url`, [Number(id)]);
  if (rows[0]?.blob_url) {
    try {
      const driveId = driveIdOf(rows[0].blob_url);
      if (driveId) await deleteFile(driveId);
      else if (/blob\.vercel-storage\.com/.test(rows[0].blob_url)) await del(rows[0].blob_url);
    } catch {}
  }
  return Response.json({ ok: true });
}
