// Photos de fond : celles fournies avec l'appli (Norvège) + celles ajoutées par Camil.
// excluded : adresses des photos décochées. Ordre de passage aléatoire.
export const DEFAULT_PHOTOS = Array.from({ length: 10 }, (_, i) => `/backgrounds/norvege-${String(i + 1).padStart(2, "0")}.jpg`);
export const DEFAULT_BG = { photos: [], excluded: [], opacity: 0.82, interval: 90 };

export function allPhotos(bg) {
  const s = { ...DEFAULT_BG, ...(bg || {}) };
  return [...DEFAULT_PHOTOS.map((url) => ({ url, name: "Norvège", builtin: true })), ...(s.photos || [])];
}

export function photoList(bg) {
  const s = { ...DEFAULT_BG, ...(bg || {}) };
  // ancien réglage « Utiliser mes photos de Norvège » décoché = photos de Norvège exclues
  const excluded = new Set([...(s.excluded || []), ...(s.useDefaults === false ? DEFAULT_PHOTOS : [])]);
  const list = allPhotos(s).map((p) => p.url).filter((u) => !excluded.has(u));
  return list.length ? list : DEFAULT_PHOTOS;
}
