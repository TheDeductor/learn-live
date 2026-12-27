/** Hears when the student starts and stops talking, from the loudness of short bits of sound. */

const START_MS = 220;
const QUIET_MS = 1200;
export const LONGEST_MS = 25_000;
const LOWEST = 0.012;

export type GateEvent = "start" | "stop" | null;

export class SpeechGate {
  /** Loudness of the room when nobody talks. */
  private room = 0.004;
  private loudFor = 0;
  private quietFor = 0;
  private openFor = 0;
  open = false;

  /** `level` is the loudness (0 to 1) of the last `ms`. The teacher's own voice leaks into the microphone, so it must be beaten clearly. */
  push(level: number, ms: number, teacherTalking = false): GateEvent {
    const line = Math.max(LOWEST, this.room * 3) * (teacherTalking && !this.open ? 2.4 : 1);
    if (!this.open) {
      if (level < line) {
        // Falls quickly, rises slowly: one cough does not make the room "loud".
        this.room += (level - this.room) * (level < this.room ? 0.2 : 0.02);
        this.loudFor = Math.max(0, this.loudFor - ms / 2);
        return null;
      }
      this.loudFor += ms;
      if (this.loudFor < START_MS) return null;
      this.open = true;
      this.quietFor = 0;
      this.openFor = this.loudFor;
      return "start";
    }
    this.openFor += ms;
    this.quietFor = level < line * 0.8 ? this.quietFor + ms : 0;
    if (this.quietFor < QUIET_MS && this.openFor < LONGEST_MS) return null;
    this.reset();
    return "stop";
  }

  reset() {
    this.open = false;
    this.loudFor = 0;
    this.quietFor = 0;
    this.openFor = 0;
  }
}

export function loudness(samples: Float32Array): number {
  let sum = 0;
  for (const s of samples) sum += s * s;
  return Math.sqrt(sum / (samples.length || 1));
}

/** A 16 kHz mono WAV file, which is what the speech model wants. */
export function toWav(chunks: Float32Array[], sampleRate: number, outRate = 16_000): ArrayBuffer {
  const all = new Float32Array(chunks.reduce((n, c) => n + c.length, 0));
  let at = 0;
  for (const c of chunks) {
    all.set(c, at);
    at += c.length;
  }
  const ratio = Math.max(1, sampleRate / outRate);
  const rate = Math.round(sampleRate / ratio);
  const count = Math.floor(all.length / ratio);
  const buffer = new ArrayBuffer(44 + count * 2);
  const view = new DataView(buffer);
  const word = (o: number, s: string) => [...s].forEach((c, i) => view.setUint8(o + i, c.charCodeAt(0)));
  word(0, "RIFF");
  view.setUint32(4, 36 + count * 2, true);
  word(8, "WAVEfmt ");
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true);
  view.setUint16(22, 1, true);
  view.setUint32(24, rate, true);
  view.setUint32(28, rate * 2, true);
  view.setUint16(32, 2, true);
  view.setUint16(34, 16, true);
  word(36, "data");
  view.setUint32(40, count * 2, true);
  for (let i = 0; i < count; i++) {
    // The mean of the samples each new one stands for, so high sounds do not turn into noise.
    const from = Math.floor(i * ratio);
    const to = Math.max(from + 1, Math.floor((i + 1) * ratio));
    let sum = 0;
    for (let k = from; k < to; k++) sum += all[k];
    const v = Math.max(-1, Math.min(1, sum / (to - from)));
    view.setInt16(44 + i * 2, v * 0x7fff, true);
  }
  return buffer;
}
