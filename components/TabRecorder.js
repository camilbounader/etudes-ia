"use client";

import { useRef, useState } from "react";

// Enregistre le son d'un onglet (vidéo Panopto non téléchargeable…) pendant sa lecture,
// sans rien installer : Chrome / Edge demandent quel onglet partager, avec son audio.
export default function TabRecorder({ onRecorded }) {
  const [state, setState] = useState("idle");
  const [title, setTitle] = useState("");
  const [secs, setSecs] = useState(0);
  const [speed, setSpeed] = useState("1");
  const [silent, setSilent] = useState(true);
  const rec = useRef(null);
  const timer = useRef(null);

  async function start() {
    if (!navigator.mediaDevices?.getDisplayMedia) return alert("Ton navigateur ne permet pas cet enregistrement : utilise Chrome ou Edge sur ordinateur.");
    try {
      const stream = await navigator.mediaDevices.getDisplayMedia({
        video: true,
        // son de l'onglet enregistré sans passer par les haut-parleurs si « silencieux »
        audio: { suppressLocalAudioPlayback: silent },
        preferCurrentTab: false,
        selfBrowserSurface: "exclude",
        systemAudio: "include",
      });
      const audio = stream.getAudioTracks();
      if (!audio.length) {
        stream.getTracks().forEach((t) => t.stop());
        return alert("Aucun son partagé : recommence, choisis l'onglet de la vidéo et coche « Partager aussi l'audio de l'onglet ».");
      }
      const chunks = [];
      const mr = new MediaRecorder(new MediaStream(audio), { mimeType: MediaRecorder.isTypeSupported("audio/webm;codecs=opus") ? "audio/webm;codecs=opus" : "audio/webm" });
      mr.ondataavailable = (e) => e.data.size && chunks.push(e.data);
      mr.onstop = () => {
        stream.getTracks().forEach((t) => t.stop());
        clearInterval(timer.current);
        setState("idle");
        const blob = new Blob(chunks, { type: "audio/webm" });
        // la vitesse de lecture est gardée dans le nom : le minutage sera corrigé après la transcription
        const name = `${(title || "Enregistrement du cours").replace(/[\\/:*?"<>|.]/g, " ").slice(0, 80)}${speed !== "1" ? `.x${speed}` : ""}.audio.webm`;
        onRecorded?.(new File([blob], name, { type: "audio/webm" }));
      };
      // arrêt automatique si l'onglet n'est plus partagé
      stream.getVideoTracks()[0]?.addEventListener("ended", () => mr.state === "recording" && mr.stop());
      mr.start(10000);
      rec.current = mr;
      setSecs(0);
      timer.current = setInterval(() => setSecs((s) => s + 1), 1000);
      setState("rec");
    } catch (e) {
      if (e?.name !== "NotAllowedError") alert(e.message);
    }
  }

  const mmss = `${Math.floor(secs / 60)}:${String(secs % 60).padStart(2, "0")}`;
  return (
    <div className="bg-white border rounded-lg p-3 space-y-2 text-sm">
      <p className="font-medium">Enregistrer le son d'une vidéo en ligne (Panopto non téléchargeable…)</p>
      <p className="text-xs text-slate-500">
        Ouvre la vidéo dans un autre onglet. Ici, clique « Démarrer », choisis l'onglet de la vidéo et coche <strong>« Partager aussi l'audio de l'onglet »</strong>,
        puis lance la lecture. Clique « Arrêter » à la fin : le son est transcrit en anglais par Gemini, avec le minutage, et ajouté à ce chapitre. Pour ton usage
        personnel ; vérifie que le cours n'interdit pas l'enregistrement. Pour aller plus vite, mets la vidéo en ×1,5 ou ×2 dans Panopto et choisis la même
        vitesse ici : le minutage est recalculé. « En silence » : tu n'entends rien, tu peux travailler à côté (garde juste l'onglet ouvert).
      </p>
      {state === "idle" ? (
        <div className="flex flex-wrap gap-2">
          <input value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Titre (ex. Discourse analysis – part III, vidéo 2)" className="border rounded px-2 py-1 flex-1 min-w-60" />
          <label className="flex items-center gap-1" title="Mets la même vitesse dans le lecteur Panopto : le minutage sera recalculé">
            Vitesse de lecture
            <select value={speed} onChange={(e) => setSpeed(e.target.value)} className="border rounded px-1">
              {["1", "1.25", "1.5", "1.75", "2"].map((x) => <option key={x} value={x}>×{x}</option>)}
            </select>
          </label>
          <label className="flex items-center gap-1" title="L'onglet est enregistré sans être joué sur tes haut-parleurs : tu peux faire autre chose">
            <input type="checkbox" checked={silent} onChange={(e) => setSilent(e.target.checked)} /> en silence
          </label>
          <button onClick={start} className="px-3 py-1.5 rounded bg-red-600 text-white">● Démarrer</button>
        </div>
      ) : (
        <div className="flex items-center gap-3">
          <span className="text-red-600 animate-pulse">● Enregistrement {mmss}</span>
          <button onClick={() => rec.current?.stop()} className="px-3 py-1.5 rounded bg-slate-900 text-white">■ Arrêter et transcrire</button>
        </div>
      )}
    </div>
  );
}
