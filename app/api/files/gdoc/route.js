import { guard } from "@/lib/auth";
import { accessToken } from "@/lib/google";

// POST { url } : texte d'un Google Doc créé par l'appli (lien collé)
export async function POST(request) {
  const denied = await guard();
  if (denied) return denied;
  const { url } = await request.json();
  const id = (String(url || "").match(/\/d\/([A-Za-z0-9_-]{20,})/) || [])[1];
  if (!id) return Response.json({ error: "Lien Google Docs non reconnu" }, { status: 400 });
  try {
    const token = await accessToken();
    const res = await fetch(`https://www.googleapis.com/drive/v3/files/${id}/export?mimeType=text/plain`, { headers: { Authorization: `Bearer ${token}` } });
    if (res.status === 404 || res.status === 403)
      throw new Error("L'appli ne peut lire que les Google Docs qu'elle a créés (bouton « Créer un Google Doc »). Sinon, télécharge le document en Word et dépose le fichier.");
    if (!res.ok) throw new Error(`Google Docs : lecture impossible (${res.status})`);
    return Response.json({ text: await res.text() });
  } catch (err) {
    return Response.json({ error: String(err.message || err) }, { status: 500 });
  }
}
