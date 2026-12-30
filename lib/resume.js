// Résumé lu par la nébuleuse (portail des applis) : devoirs à rendre, sans aucun contenu de cours ni de devoir.
const MAX = 20;
const jour = (t) => new Date(t).toLocaleDateString("sv-SE", { timeZone: "Europe/Paris" });

export function composerResume(items, base, now = Date.now()) {
  const l = items
    .filter((i) => !i.submitted)
    .map((i) => {
      const t = Date.parse(i.due_at);
      return {
        id: `etudes-${i.id}`,
        titre: `${i.course} : ${i.name}`.slice(0, 120),
        date: jour(t),
        niveau: t < now ? "retard" : t - now <= 14 * 86400000 ? "bientot" : "info",
        lien: `${base}/scope/course/${i.courseId}`,
      };
    })
    .sort((a, b) => a.date.localeCompare(b.date));
  return { total: l.length, elements: l.slice(0, MAX) };
}
