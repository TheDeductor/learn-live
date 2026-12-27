/** Mouth shapes read from the teacher's real voice clip, so the lips match what is heard. */

/** One moment of speech: how loud it is, and how hissy ("s", "ee") rather than round ("o", "m"). Both 0 to 1. */
export type MouthShape = { open: number; wide: number };

export const FRAMES_PER_SECOND = 50;
const SILENT: MouthShape = { open: 0, wide: 0 };

/** Loudness and brightness for each 20 ms of a clip. */
export function readSpeech(samples: Float32Array, sampleRate: number): MouthShape[] {
  const size = Math.max(1, Math.round(sampleRate / FRAMES_PER_SECOND));
  const raw: { loud: number; bright: number }[] = [];
  for (let start = 0; start + size <= samples.length; start += size) {
    let sum = 0;
    let crossings = 0;
    for (let i = start; i < start + size; i++) {
      sum += samples[i] * samples[i];
      if (i > start && samples[i] >= 0 !== samples[i - 1] >= 0) crossings += 1;
    }
    raw.push({ loud: Math.sqrt(sum / size), bright: ((crossings / size) * sampleRate) / 2 });
  }
  // Measured against this clip's own loud parts, so a quiet voice still moves the mouth fully.
  const sorted = raw.map((f) => f.loud).sort((a, b) => a - b);
  const peak = sorted[Math.floor(sorted.length * 0.95)] || 0;
  if (peak < 0.002) return raw.map(() => SILENT);
  return raw.map((f) => {
    const level = f.loud / peak;
    return {
      open: level < 0.08 ? 0 : Math.min(1, level ** 0.7),
      wide: Math.min(1, Math.max(0, (f.bright - 500) / 2500)),
    };
  });
}

const clips = new Map<string, MouthShape[]>();
let speaking: HTMLAudioElement | null = null;

/** Tells the teacher which clip is playing. The clip itself is only read, never re-routed. */
export function speakWith(audio: HTMLAudioElement) {
  speaking = audio;
  const url = audio.src;
  if (clips.has(url) || typeof OfflineAudioContext === "undefined") return;
  void (async () => {
    try {
      const data = await (await fetch(url)).arrayBuffer();
      const clip = await new OfflineAudioContext(1, 1, 22050).decodeAudioData(data);
      clips.set(url, readSpeech(clip.getChannelData(0), clip.sampleRate));
      if (clips.size > 12) clips.delete(clips.keys().next().value!);
    } catch {
      // Without a reading, the mouth uses its own rhythm.
    }
  })();
}

/** How much of the clip's speech has been heard, 0 to 1, without its pauses. Null until the clip has been read. */
export function spokenShare(audio: HTMLAudioElement): number | null {
  const frames = clips.get(audio.src);
  return frames ? shareAt(frames, audio.currentTime) : null;
}

export function shareAt(frames: MouthShape[], seconds: number): number | null {
  const all = frames.filter((f) => f.open > 0).length;
  if (!all) return null;
  return frames.slice(0, Math.floor(seconds * FRAMES_PER_SECOND)).filter((f) => f.open > 0).length / all;
}

/** The mouth right now. Null when nothing is being said. */
export function mouthNow(): MouthShape | null {
  if (!speaking || speaking.paused || speaking.ended) return null;
  const frames = clips.get(speaking.src);
  const t = speaking.currentTime;
  if (!frames) return { open: 0.35 + 0.35 * Math.sin(t * 17) * Math.sin(t * 5.3), wide: 0.4 };
  // Lips lead the sound slightly, as they do in real speech.
  return frames[Math.floor((t + 0.04) * FRAMES_PER_SECOND)] ?? SILENT;
}
