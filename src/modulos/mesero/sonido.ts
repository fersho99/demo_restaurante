"use client";

let audio: AudioContext | undefined;

/** Los navegadores solo dejan sonar después de un toque. */
export function prepararSonido() {
  try {
    audio ??= new AudioContext();
    if (audio.state === "suspended") void audio.resume();
  } catch {}
}

/** Dos notas cortas. Sin archivo que descargar. */
export function sonar() {
  navigator.vibrate?.([180, 90, 180]);
  if (audio?.state !== "running") return;
  for (const [i, hz] of [784, 1047].entries()) {
    const [nota, volumen] = [audio.createOscillator(), audio.createGain()];
    const t = audio.currentTime + i * 0.17;
    nota.frequency.value = hz;
    volumen.gain.setValueAtTime(0.0001, t);
    volumen.gain.exponentialRampToValueAtTime(0.4, t + 0.02);
    volumen.gain.exponentialRampToValueAtTime(0.0001, t + 0.32);
    nota.connect(volumen).connect(audio.destination);
    nota.start(t);
    nota.stop(t + 0.34);
  }
}
