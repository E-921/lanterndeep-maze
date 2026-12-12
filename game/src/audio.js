// Lanterndeep sound: everything is synthesised with WebAudio — drips in the
// dark, a brass key's chime, the gate grinding open, a warden's clank.
// No audio files, so the game still loads with no network request.

let context = null;
let master = null;
let muted = false;
let dripTimer = null;

export function ensureAudio() {
  if (context) {
    if (context.state === "suspended") context.resume();
    return context;
  }
  const AudioCtor = window.AudioContext || window.webkitAudioContext;
  if (!AudioCtor) return null;
  context = new AudioCtor();
  master = context.createGain();
  master.gain.value = muted ? 0 : 0.5;
  master.connect(context.destination);
  scheduleDrips();
  return context;
}

export function toggleMute() {
  muted = !muted;
  if (master) master.gain.value = muted ? 0 : 0.5;
  return muted;
}

function tone({ freq, endFreq, type = "sine", seconds = 0.18, gain = 0.2, delay = 0 }) {
  if (!context || muted) return;
  const start = context.currentTime + delay;
  const osc = context.createOscillator();
  const amp = context.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, start);
  if (endFreq) osc.frequency.exponentialRampToValueAtTime(Math.max(30, endFreq), start + seconds);
  amp.gain.setValueAtTime(0, start);
  amp.gain.linearRampToValueAtTime(gain, start + 0.012);
  amp.gain.exponentialRampToValueAtTime(0.0001, start + seconds);
  osc.connect(amp).connect(master);
  osc.start(start);
  osc.stop(start + seconds + 0.05);
}

function noiseBurst({ seconds = 0.12, gain = 0.12, delay = 0, lowpass = 900 }) {
  if (!context || muted) return;
  const start = context.currentTime + delay;
  const frames = Math.max(1, Math.floor(context.sampleRate * seconds));
  const buffer = context.createBuffer(1, frames, context.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < frames; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / frames);
  const source = context.createBufferSource();
  source.buffer = buffer;
  const filter = context.createBiquadFilter();
  filter.type = "lowpass";
  filter.frequency.value = lowpass;
  const amp = context.createGain();
  amp.gain.value = gain;
  source.connect(filter).connect(amp).connect(master);
  source.start(start);
}

function scheduleDrips() {
  if (dripTimer) return;
  const drip = () => {
    if (!muted && Math.random() < 0.8) {
      tone({ freq: 1150 + Math.random() * 500, endFreq: 620, seconds: 0.14, gain: 0.045 });
    }
    dripTimer = window.setTimeout(drip, 2600 + Math.random() * 4200);
  };
  dripTimer = window.setTimeout(drip, 1800);
}

export const sfx = {
  step(inPool) {
    if (inPool) noiseBurst({ seconds: 0.09, gain: 0.05, lowpass: 1400 });
    else noiseBurst({ seconds: 0.05, gain: 0.028, lowpass: 620 });
  },
  bumpWall() {
    tone({ freq: 96, endFreq: 62, type: "triangle", seconds: 0.11, gain: 0.14 });
    noiseBurst({ seconds: 0.06, gain: 0.05, lowpass: 420 });
  },
  deadEnd() {
    tone({ freq: 220, endFreq: 174, type: "triangle", seconds: 0.22, gain: 0.1 });
  },
  chalk() {
    noiseBurst({ seconds: 0.16, gain: 0.07, lowpass: 3200 });
  },
  dash() {
    noiseBurst({ seconds: 0.22, gain: 0.09, lowpass: 2400 });
    tone({ freq: 520, endFreq: 880, seconds: 0.18, gain: 0.05 });
  },
  shard() {
    tone({ freq: 1318, seconds: 0.16, gain: 0.09 });
    tone({ freq: 1760, seconds: 0.2, gain: 0.07, delay: 0.06 });
  },
  tideKey(keysHeld, keysNeeded) {
    const base = 660 + keysHeld * 110;
    tone({ freq: base, type: "triangle", seconds: 0.3, gain: 0.16 });
    tone({ freq: base * 1.5, type: "triangle", seconds: 0.38, gain: 0.13, delay: 0.1 });
    if (keysHeld >= keysNeeded) {
      tone({ freq: base * 2, type: "triangle", seconds: 0.55, gain: 0.14, delay: 0.22 });
    }
  },
  gateOpens() {
    tone({ freq: 82, endFreq: 55, type: "sawtooth", seconds: 0.9, gain: 0.1 });
    noiseBurst({ seconds: 0.8, gain: 0.1, lowpass: 500 });
    tone({ freq: 523, type: "triangle", seconds: 0.5, gain: 0.12, delay: 0.55 });
    tone({ freq: 784, type: "triangle", seconds: 0.7, gain: 0.12, delay: 0.72 });
  },
  gateLocked() {
    tone({ freq: 147, type: "square", seconds: 0.14, gain: 0.07 });
    tone({ freq: 147, type: "square", seconds: 0.14, gain: 0.07, delay: 0.18 });
  },
  wardenNear() {
    tone({ freq: 1180, endFreq: 940, type: "square", seconds: 0.09, gain: 0.035 });
  },
  wardenHit() {
    tone({ freq: 196, endFreq: 73, type: "sawtooth", seconds: 0.45, gain: 0.18 });
    noiseBurst({ seconds: 0.3, gain: 0.16, lowpass: 900 });
    tone({ freq: 1568, type: "square", seconds: 0.2, gain: 0.06, delay: 0.05 });
  },
  depthComplete() {
    [523, 659, 784, 1046].forEach((freq, i) =>
      tone({ freq, type: "triangle", seconds: 0.55, gain: 0.14, delay: i * 0.14 }));
  },
  campaignComplete() {
    [392, 523, 659, 784, 1046, 1318].forEach((freq, i) =>
      tone({ freq, type: "triangle", seconds: 0.8, gain: 0.14, delay: i * 0.17 }));
  },
};
