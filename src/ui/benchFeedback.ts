// Short, synthetic cues for direct manipulations. No autoplay or external samples.
export type FeedbackCue = "shift" | "ratchet" | "click" | "brake" | "spring" | "spoke" | "knock";
const AudioEngine = typeof window === "undefined" ? undefined :
  window.AudioContext || (window as Window & { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
export const canSound = typeof AudioEngine === "function";
export const canVibrate = typeof navigator !== "undefined" && typeof navigator.vibrate === "function";

let audio: AudioContext | undefined;
let noise: AudioBuffer | undefined;
let touchEnabled = false;
let lastCue = -Infinity;
let lastPulse = -Infinity;
const active = new Set<AudioScheduledSourceNode>();
const pulseMs: Record<FeedbackCue, number> = {
  shift: 15, ratchet: 6, click: 8, brake: 10, spring: 12, spoke: 8, knock: 18,
};

function silence() {
  for (const voice of active) {
    voice.disconnect();
    try { voice.stop(); } catch { /* A previously scheduled voice may have ended. */ }
  }
  active.clear();
  if (Number.isFinite(lastPulse)) {
    try { navigator.vibrate(0); } catch { /* Unsupported in some embedded contexts. */ }
  }
  lastCue = lastPulse = -Infinity;
}

function onVisibility() {
  if (document.hidden) silence();
}

function releaseAudio() {
  const context = audio;
  noise = audio = undefined;
  if (context && context.state !== "closed") void context.close().catch(() => {});
}

/** Invoke synchronously inside the user's opt-in gesture. */
export function setFeedback(sound: boolean, touch: boolean): void {
  if (typeof document === "undefined") return;
  silence();
  touchEnabled = canVibrate && touch;
  if (!sound || !AudioEngine) {
    releaseAudio();
  } else if (!document.hidden) {
    try {
      if (!audio || audio.state === "closed") audio = new AudioEngine();
      const context = audio;
      if (context.state !== "running") {
        void context.resume().catch(() => {
          if (audio === context) releaseAudio();
        });
      }
    } catch {
      releaseAudio();
    }
  }
  if (audio || touchEnabled) document.addEventListener("visibilitychange", onVisibility);
  else document.removeEventListener("visibilitychange", onVisibility);
}

/** Stop pending cues and release resources when the user leaves the workbench. */
export function stopFeedback(): void {
  setFeedback(false, false);
}

function play(c: AudioContext, cue: FeedbackCue, strength: number) {
  const now = c.currentTime;
  // Every voice uses a soft onset and decay, even for short pawl clicks.
  function envelope(voice: AudioScheduledSourceNode, duration: number, level: number, delay = 0) {
    const t = now + delay;
    const gain = c.createGain();
    gain.gain.setValueAtTime(0, t);
    gain.gain.linearRampToValueAtTime(level * strength, t + 0.002);
    gain.gain.exponentialRampToValueAtTime(0.00001, t + duration);
    gain.connect(c.destination);
    voice.connect(gain);
    voice.onended = () => {
      active.delete(voice);
      voice.disconnect();
      gain.disconnect();
    };
    voice.start(t);
    voice.stop(t + duration);
    active.add(voice);
  }
  function tone(from: number, to: number, duration: number, level: number, delay = 0) {
    const oscillator = c.createOscillator();
    oscillator.frequency.setValueAtTime(from, now + delay);
    oscillator.frequency.exponentialRampToValueAtTime(to, now + delay + duration);
    envelope(oscillator, duration, level, delay);
  }
  function scrape(duration: number) {
    if (!noise) {
      noise = c.createBuffer(1, Math.ceil(c.sampleRate * 0.16), c.sampleRate);
      const data = noise.getChannelData(0);
      let sample = 0;
      for (let i = 0; i < data.length; i++) {
        sample = 0.65 * sample + 0.35 * (Math.random() * 2 - 1);
        data[i] = sample;
      }
    }
    const source = c.createBufferSource();
    source.buffer = noise;
    envelope(source, duration, 0.06);
  }
  switch (cue) {
    case "shift":
      tone(1550, 620, 0.044, 0.026);
      tone(840, 260, 0.086, 0.046, 0.038);
      scrape(0.058);
      break;
    case "ratchet":
      tone(2250, 1180, 0.029, 0.018);
      scrape(0.024);
      break;
    case "click":
      tone(1230, 480, 0.05, 0.032);
      break;
    case "brake":
      scrape(0.15);
      tone(480, 285, 0.106, 0.018);
      break;
    case "spring":
      tone(220 + strength * 120, 110, 0.19, 0.04);
      scrape(0.095);
      break;
    case "spoke": {
      const hz = 305 + 310 * strength;
      tone(hz, hz, 0.33, 0.03);
      tone(hz * 2.06, hz * 2.06, 0.12, 0.011);
      break;
    }
    case "knock":
      tone(260, 84, 0.12, 0.062);
      scrape(0.031);
      break;
  }
}

/** Normalized force (0–1). A zero force is silent. No queuing or automatic resume. */
export function feedback(cue: FeedbackCue, force = 0.72): void {
  if ((!audio && !touchEnabled) || document.hidden || !Number.isFinite(force) || force <= 0) return;
  const now = performance.now();
  if (now - lastCue < (cue === "ratchet" ? 48 : 75)) return;
  lastCue = now;
  const strength = Math.min(force, 1);
  if (touchEnabled && now - lastPulse >= 95) {
    try {
      if (navigator.vibrate(Math.max(3, Math.round(pulseMs[cue] * strength)))) lastPulse = now;
    } catch { /* A platform policy may reject an otherwise available API. */ }
  }
  if (audio?.state === "running") {
    try { play(audio, cue, strength); } catch { /* Leave the simulation responsive. */ }
  }
}
