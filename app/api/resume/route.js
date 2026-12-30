import crypto from "crypto";
import { ensureSchema } from "@/lib/schema";
import { getDeadlines, upcoming, getMarks, applyMarks } from "@/lib/deadlines";
import { composerResume } from "@/lib/resume";

export const dynamic = "force-dynamic";

// Lecture seule, pour la nébuleuse. Clé NEBULEUSE_CLE (Vercel) dans l'en-tête
// « Authorization: Bearer … ». Sans cette variable, l'adresse reste fermée.
function autorise(request) {
  const cle = process.env.NEBULEUSE_CLE;
  if (!cle || cle.length < 20) return false;
  const h = (v) => crypto.createHash("sha256").update(v).digest();
  return crypto.timingSafeEqual(h(request.headers.get("authorization") || ""), h(`Bearer ${cle}`));
}

export async function GET(request) {
  if (!autorise(request)) return Response.json({ erreur: "Accès refusé" }, { status: 401 });
  try {
    await ensureSchema();
    const items = applyMarks(upcoming(await getDeadlines()), await getMarks());
    return Response.json(
      { app: "etudes-ia", majLe: new Date().toISOString(), ...composerResume(items, new URL(request.url).origin) },
      { headers: { "Cache-Control": "no-store" } }
    );
  } catch (err) {
    console.error("Résumé nébuleuse :", err);
    return Response.json({ erreur: "Résumé indisponible" }, { status: 503 });
  }
}
