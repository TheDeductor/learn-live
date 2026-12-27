/**
 * Short classroom sounds, made in the browser so there is nothing to download.
 * Each one answers something the student did or marks a change on the board. There is no background music.
 */

export type SoundName = "tap" | "stick" | "wipe" | "right" | "again" | "finish" | "bell";

let enabled = true;
let context: AudioContext | null = null;
let noise: AudioBuffer | null = null;

export function setSounds(on: boolean) {
  enabled = on;
}

/** The audio engine, or null when sound is off or the page has not been touched yet. */
function engine(): AudioContext | null {
  if (!enabled || typeof window === "undefined" || typeof AudioContext === "undefined") return null;
  // Browsers block sound before the first tap.
  if (navigator.userActivation && !navigator.userActivation.hasBeenActive) return null;
  context ??= new AudioContext();
  if (context.state === "suspended") void context.resume();
  return context;
}

/** One soft bell-like note. */
function note(ac: AudioContext, pitch: number, delay: number, length: number, volume: number) {
  const at = ac.currentTime + delay;
  const gain = ac.createGain();
  gain.gain.setValueAtTime(0.0001, at);
  gain.gain.exponentialRampToValueAtTime(volume, at + 0.012);
  gain.gain.exponentialRampToValueAtTime(0.0001, at + length);
  gain.connect(ac.destination);
  for (const [ratio, level] of [[1, 1], [2, 0.28]]) {
    const osc = ac.createOscillator();
    const part = ac.createGain();
    osc.type = "sine";
    osc.frequency.value = pitch * ratio;
    part.gain.value = level;
    osc.connect(part).connect(gain);
    osc.start(at);
    osc.stop(at + length + 0.05);
  }
}

/** A brass bell struck three times: the overtones of metal, not of a flute. */
function brass(ac: AudioContext) {
  for (const strike of [0, 0.24, 0.48]) {
    for (const [ratio, level, length] of [[1, 0.05, 1.5], [2.01, 0.035, 1.1], [2.74, 0.03, 0.8], [4.07, 0.018, 0.45], [5.4, 0.012, 0.3]]) {
      const at = ac.currentTime + strike;
      const osc = ac.createOscillator();
      const gain = ac.createGain();
      osc.frequency.value = 740 * ratio;
      gain.gain.setValueAtTime(0.0001, at);
      gain.gain.exponentialRampToValueAtTime(level, at + 0.004);
      gain.gain.exponentialRampToValueAtTime(0.0001, at + length);
      osc.connect(gain).connect(ac.destination);
      osc.start(at);
      osc.stop(at + length + 0.05);
    }
  }
}

/** Filtered noise: felt on a board, or a small click. */
function brush(ac: AudioContext, from: number, to: number, length: number, volume: number) {
  if (!noise) {
    noise = ac.createBuffer(1, ac.sampleRate, ac.sampleRate);
    const data = noise.getChannelData(0);
    for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
  }
  const at = ac.currentTime;
  const source = ac.createBufferSource();
  source.buffer = noise;
  const filter = ac.createBiquadFilter();
  filter.type = "bandpass";
  filter.Q.value = 0.9;
  filter.frequency.setValueAtTime(from, at);
  filter.frequency.linearRampToValueAtTime(to, at + length);
  const gain = ac.createGain();
  gain.gain.setValueAtTime(0.0001, at);
  gain.gain.linearRampToValueAtTime(volume, at + length * 0.2);
  gain.gain.linearRampToValueAtTime(0.0001, at + length);
  source.connect(filter).connect(gain).connect(ac.destination);
  source.start(at);
  source.stop(at + length + 0.02);
}

export function playSound(name: SoundName) {
  try {
    const ac = engine();
    if (!ac) return;
    if (name === "tap") brush(ac, 2600, 1800, 0.035, 0.12);
    else if (name === "stick") {
      brush(ac, 1500, 700, 0.05, 0.22);
      note(ac, 190, 0, 0.09, 0.1);
    } else if (name === "bell") brass(ac);
    else if (name === "wipe") brush(ac, 900, 2100, 0.6, 0.05);
    else if (name === "right") {
      note(ac, 659, 0, 0.35, 0.09);
      note(ac, 988, 0.11, 0.55, 0.09);
    } else if (name === "again") {
      // Low and soft: a nudge, not a buzzer.
      note(ac, 330, 0, 0.3, 0.06);
      note(ac, 294, 0.13, 0.4, 0.05);
    } else {
      [523, 659, 784, 1047].forEach((pitch, i) => note(ac, pitch, i * 0.1, 0.6, 0.07));
    }
  } catch {
    // A lesson works the same without sound.
  }
}
