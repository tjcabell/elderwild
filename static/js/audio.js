
let _ttsAudioEl = null;
let _ttsAbort = null;
let _lastDMText = "";
let _lastTtsText = "";
let _lastTtsBlob = null;

export function stopDMVoice() {
  setMusicDucked(false);
  if (_ttsAbort) { _ttsAbort.abort(); _ttsAbort = null; }
  if (_ttsAudioEl) {
    _ttsAudioEl.pause();
    if (_ttsAudioEl._blobUrl) URL.revokeObjectURL(_ttsAudioEl._blobUrl);
    _ttsAudioEl = null;
  }
  if (typeof window !== "undefined" && window.speechSynthesis) {
    window.speechSynthesis.cancel();
  }
}

import { store, VOICE_KEY } from "./state.js";

let audioCtx = null;
function ctx() {
  const AC = window.AudioContext || window.webkitAudioContext;
  if (!AC) return null;
  if (!audioCtx) audioCtx = new AC();
  if (audioCtx.state === "suspended") audioCtx.resume().catch(() => {});
  return audioCtx;
}

export function playCoinClink() {
  const ac = ctx();
  if (!ac) return;
  const now = ac.currentTime;
  [1680, 2240].forEach((freq, i) => {
    const osc = ac.createOscillator();
    const g = ac.createGain();
    osc.type = "triangle";
    osc.frequency.setValueAtTime(freq, now + i * 0.05);
    g.gain.setValueAtTime(0.09, now + i * 0.05);
    g.gain.exponentialRampToValueAtTime(0.001, now + i * 0.05 + 0.2);
    osc.connect(g); g.connect(ac.destination);
    osc.start(now + i * 0.05); osc.stop(now + i * 0.05 + 0.22);
  });
}

export function playHealChime() {
  const ac = ctx();
  if (!ac) return;
  const now = ac.currentTime;
  [523.25, 659.25, 783.99].forEach((freq, i) => {
    const osc = ac.createOscillator();
    const g = ac.createGain();
    osc.type = "sine";
    osc.frequency.setValueAtTime(freq, now + i * 0.06);
    g.gain.setValueAtTime(0.07, now + i * 0.06);
    g.gain.exponentialRampToValueAtTime(0.001, now + i * 0.06 + 0.24);
    osc.connect(g); g.connect(ac.destination);
    osc.start(now + i * 0.06); osc.stop(now + i * 0.06 + 0.25);
  });
}

export function playDiceSfx(kind = "tick") {
  const ac = ctx();
  if (!ac) return;
  const now = ac.currentTime;
  const osc = ac.createOscillator();
  const g = ac.createGain();
  if (kind === "tick") {
    osc.type = "triangle";
    osc.frequency.setValueAtTime(420 + Math.random() * 240, now);
    g.gain.setValueAtTime(0.04, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.04);
    osc.connect(g); g.connect(ac.destination);
    osc.start(now); osc.stop(now + 0.045);
  } else if (kind === "crit") {
    osc.type = "sine";
    osc.frequency.setValueAtTime(660, now);
    osc.frequency.exponentialRampToValueAtTime(1100, now + 0.2);
    g.gain.setValueAtTime(0.1, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.25);
    osc.connect(g); g.connect(ac.destination);
    osc.start(now); osc.stop(now + 0.26);
  } else {
    osc.type = kind === "hit" ? "triangle" : "sawtooth";
    osc.frequency.setValueAtTime(kind === "hit" ? 240 : 140, now);
    osc.frequency.exponentialRampToValueAtTime(75, now + 0.16);
    g.gain.setValueAtTime(0.09, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.18);
    osc.connect(g); g.connect(ac.destination);
    osc.start(now); osc.stop(now + 0.19);
  }
}

export function isVoiceMuted() {
  if (typeof voiceEnabled !== "undefined") return !voiceEnabled;
  if (typeof store !== "undefined" && typeof store.voiceEnabled === "boolean") return !store.voiceEnabled;
  return false;
}

export async function repeatDMVoice(overrideText = "") {
  const txt = String(overrideText || _lastDMText || "").trim();
  if (!txt) return false;
  await speakDM(txt, { force: true });
  return true;
}

export async function speakDM(text, opts = {}) {
  stopDMVoice();
  if (!text) return;

  const clean = String(text)
    .replace(/\[[^\]]+\]/g, "")
    .replace(/^DM:\s*/i, "")
    .replace(/\s+/g, " ")
    .trim();
  if (!clean) return;

  // Always remember the latest DM line, even if currently muted
  _lastDMText = clean;
  if (typeof store !== "undefined" && store) store.lastSpokenDM = clean;

  const force = opts === true || Boolean(opts && opts.force);
  if (!force && isVoiceMuted()) return;

  try {
    let blob = null;
    if (_lastTtsBlob && _lastTtsText === clean) {
      blob = _lastTtsBlob;
    } else {
      _ttsAbort = new AbortController();
      const res = await fetch("/api/tts", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ text: clean }),
        signal: _ttsAbort.signal
      });
      if (!res.ok) throw new Error(`TTS HTTP ${res.status}`);
      const mySignal = _ttsAbort.signal;
      blob = await res.blob();
      if (mySignal.aborted) return;
      _lastTtsText = clean;
      _lastTtsBlob = blob;
    }

    const url = URL.createObjectURL(blob);
    const audio = new Audio(url);
    audio._blobUrl = url;
    _ttsAudioEl = audio;
    audio.addEventListener("playing", () => setMusicDucked(true));
    audio.addEventListener("pause", () => setMusicDucked(false));
    audio.addEventListener("error", () => setMusicDucked(false));
    audio.onended = () => {
      setMusicDucked(false);
      URL.revokeObjectURL(url);
      if (_ttsAudioEl === audio) _ttsAudioEl = null;
    };
    await audio.play();
  } catch (err) {
    if (err && err.name === "AbortError") return;
    console.warn("Kokoro TTS failed, falling back to browser speech:", err);
    if (typeof window !== "undefined" && window.speechSynthesis) {
      const u = new SpeechSynthesisUtterance(clean);
      u.rate = 0.98;
      u.onstart = () => setMusicDucked(true);
      u.onend = () => setMusicDucked(false);
      u.onerror = () => setMusicDucked(false);
      window.speechSynthesis.speak(u);
    }
  }
}

export function toggleVoice() {
  store.voiceEnabled = !store.voiceEnabled;
  localStorage.setItem(VOICE_KEY, String(store.voiceEnabled));
  if (!store.voiceEnabled) stopDMVoice();
  if (typeof window !== "undefined") window.dispatchEvent(new CustomEvent("elderwild-voice-change", { detail: { muted: isVoiceMuted() } }));

  return store.voiceEnabled;
}

export function animateOverlayD20(d20, label, mod, total, dc = null) {
  return new Promise((resolve) => {
    const overlay = document.getElementById("dice-overlay");
    const svg = document.getElementById("d20-svg");
    const numEl = document.getElementById("d20-num");
    const mathEl = document.getElementById("d20-math");
    const verdictEl = document.getElementById("d20-verdict");
    if (!overlay) { resolve(); return; }

    overlay.classList.remove("hidden");
    svg.classList.add("rolling");
    mathEl.textContent = "";
    verdictEl.textContent = dc ? `Target DC ${dc}` : "";
    verdictEl.className = "d20-verdict";

    const tick = setInterval(() => {
      numEl.textContent = String(Math.floor(Math.random() * 20) + 1);
      playDiceSfx("tick");
    }, 65);

    setTimeout(() => {
      clearInterval(tick);
      svg.classList.remove("rolling");
      numEl.textContent = String(d20);
      const sign = mod >= 0 ? `+${mod}` : `${mod}`;
      mathEl.textContent = label ? `${d20} ${sign} ${label} = ${total}` : `Rolled ${d20}`;
      const passed = d20 === 20 || (d20 !== 1 && (dc ? total >= dc : total >= 12));
      playDiceSfx(d20 === 20 ? "crit" : (passed ? "hit" : "miss"));
      if (dc) {
        verdictEl.textContent = passed ? `Passed DC ${dc}!` : `Failed DC ${dc}`;
        verdictEl.className = `d20-verdict ${passed ? "pass" : "fail"}`;
      }
      setTimeout(() => {
        overlay.classList.add("hidden");
        resolve();
      }, 950);
    }, 520);
  });
}


// ============================================================================
// Batch 4: Movement SFX (Footstep / Horse Clip-Clop / Boat) & Location MP3 BGM
// ============================================================================
const MUSIC_MUTE_KEY = "elderwild_music_muted_v1";
const BGM_TRACKS = {
  tavern:    "/static/audio/Tavern.mp3",
  overworld: "/static/audio/Overworld.mp3",
  town:      "/static/audio/Town.mp3",
  dungeon:   "/static/audio/Dungeon.mp3",
  combat:    "/static/audio/Combat.mp3"
};

let _musicMuted = (() => {
  try { return localStorage.getItem(MUSIC_MUTE_KEY) === "1"; } catch (_) { return false; }
})();
let _bgmEl = null;
let _bgmFadingEl = null;
let _bgmZone = "";
let _bgmFailedZones = new Set();
const MUSIC_VOL_KEY = "elderwild_music_vol_v1";
let _bgmTargetVol = (() => {
  try {
    const raw = parseFloat(localStorage.getItem(MUSIC_VOL_KEY));
    if (Number.isFinite(raw)) return Math.max(0, Math.min(1, raw));
  } catch (_) {}
  return 0.28;
})();
let _bgmDucked = false;

function _effectiveBgmVol() {
  if (_musicMuted || _bgmTargetVol <= 0.001) return 0;
  if (_bgmDucked) return Math.min(_bgmTargetVol, Math.max(0.02, _bgmTargetVol * 0.14));
  return _bgmTargetVol;
}

export function getMusicVolume() {
  return _bgmTargetVol;
}

export function setMusicVolume(v) {
  const num = Number(v);
  _bgmTargetVol = Math.max(0, Math.min(1, Number.isFinite(num) ? num : 0.28));
  try { localStorage.setItem(MUSIC_VOL_KEY, String(_bgmTargetVol)); } catch (_) {}
  if (_bgmEl && !_musicMuted) {
    if (_bgmFadeTimer) { clearInterval(_bgmFadeTimer); _bgmFadeTimer = null; }
    _bgmEl.volume = _effectiveBgmVol();
  }
  return _bgmTargetVol;
}

export function setMusicDucked(ducked) {
  const next = Boolean(ducked);
  if (_bgmDucked === next) return;
  _bgmDucked = next;
  if (_bgmEl && !_bgmEl.paused && !_musicMuted) {
    _fadeAudioTo(_bgmEl, _effectiveBgmVol(), next ? 180 : 520);
  }
}
let _bgmFadeTimer = null;

export function isMusicMuted() {
  return _musicMuted;
}

export function toggleMusic() {
  _musicMuted = !_musicMuted;
  try { localStorage.setItem(MUSIC_MUTE_KEY, _musicMuted ? "1" : "0"); } catch (_) {}
  if (_musicMuted && _bgmEl) {
    _bgmEl.pause();
  } else if (!_musicMuted && _bgmZone) {
    const z = _bgmZone;
    _bgmZone = "";
    syncLocationMusic(z);
  }
  return !_musicMuted;
}

function _fadeAudioTo(el, targetVol, ms = 500, onDone = null) {
  if (_bgmFadeTimer) { clearInterval(_bgmFadeTimer); _bgmFadeTimer = null; }
  const startVol = el.volume;
  const steps = Math.max(1, Math.round(ms / 40));
  let step = 0;
  _bgmFadeTimer = setInterval(() => {
    step++;
    const t = Math.min(1, step / steps);
    el.volume = Math.max(0, Math.min(1, startVol + (targetVol - startVol) * t));
    if (t >= 1) {
      clearInterval(_bgmFadeTimer);
      _bgmFadeTimer = null;
      if (onDone) onDone();
    }
  }, 40);
}

export function syncLocationMusic(zone) {
  if (!zone || !BGM_TRACKS[zone]) return;
  if (_musicMuted) {
    _bgmZone = zone;
    if (_bgmEl) _bgmEl.pause();
    return;
  }
  if (zone === _bgmZone && _bgmEl && !_bgmEl.paused) return;
  _bgmZone = zone;
  if (_bgmFailedZones.has(zone)) {
    if (_bgmEl) _bgmEl.pause();
    return;
  }

  const url = encodeURI(BGM_TRACKS[zone]);
  const startNext = () => {
    const el = new Audio(url);
    el.loop = true;
    el.volume = 0.01;
    el.addEventListener("error", () => {
      _bgmFailedZones.add(zone);
      if (_bgmEl === el) _bgmEl = null;
    });
    _bgmEl = el;
    el.play().then(() => {
      if (_bgmEl === el && !_musicMuted) _fadeAudioTo(el, _effectiveBgmVol(), 650);
    }).catch(() => {
      // Browser autoplay policy — will retry on next user click
      if (_bgmEl === el) _bgmZone = "";
    });
  };

  if (_bgmFadingEl) {
    _bgmFadingEl.pause();
    _bgmFadingEl = null;
  }
  if (_bgmEl && !_bgmEl.paused) {
    const prev = _bgmEl;
    _bgmFadingEl = prev;
    _fadeAudioTo(prev, 0.01, 320, () => {
      prev.pause();
      if (_bgmFadingEl === prev) _bgmFadingEl = null;
      startNext();
    });
  } else {
    startNext();
  }
}

export function playStepSfx(mode = "foot") {
  const ac = ctx();
  if (!ac) return;
  const now = ac.currentTime;

  if (mode === "horse") {
    // Crisp wooden double-tap clip-clop
    const taps = [
      { t: 0.00, f: 340, g: 0.075 },
      { t: 0.09, f: 270, g: 0.060 }
    ];
    taps.forEach(({ t, f, g }) => {
      const osc = ac.createOscillator();
      const gain = ac.createGain();
      osc.type = "triangle";
      osc.frequency.setValueAtTime(f, now + t);
      osc.frequency.exponentialRampToValueAtTime(110, now + t + 0.055);
      gain.gain.setValueAtTime(g, now + t);
      gain.gain.exponentialRampToValueAtTime(0.001, now + t + 0.065);
      osc.connect(gain); gain.connect(ac.destination);
      osc.start(now + t); osc.stop(now + t + 0.07);
    });
    return;
  }

  if (mode === "boat") {
    // Soft oar/water swish using filtered noise
    const buf = ac.createBuffer(1, Math.floor(ac.sampleRate * 0.14), ac.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < data.length; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / data.length);
    const src = ac.createBufferSource();
    src.buffer = buf;
    const filt = ac.createBiquadFilter();
    filt.type = "bandpass";
    filt.frequency.setValueAtTime(620, now);
    filt.Q.value = 1.4;
    const gain = ac.createGain();
    gain.gain.setValueAtTime(0.055, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.14);
    src.connect(filt); filt.connect(gain); gain.connect(ac.destination);
    src.start(now);
    return;
  }

  // Footstep: soft low thump + brief gravel crunch
  const osc = ac.createOscillator();
  const gain = ac.createGain();
  osc.type = "sine";
  osc.frequency.setValueAtTime(125 + Math.random() * 25, now);
  osc.frequency.exponentialRampToValueAtTime(52, now + 0.06);
  gain.gain.setValueAtTime(0.065, now);
  gain.gain.exponentialRampToValueAtTime(0.001, now + 0.07);
  osc.connect(gain); gain.connect(ac.destination);
  osc.start(now); osc.stop(now + 0.075);
}
