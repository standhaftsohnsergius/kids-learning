'use strict';
/* ===================== Школа Колобка ===================== */
const APP_VERSION = '1.14.1';
const verFoot = () => `<div class="ver-foot">Kids-Learning · v${APP_VERSION}</div>`;
const fmtSess = sec => {
  const s = Math.max(0, Math.floor(Number(sec) || 0));
  return String(Math.floor(s / 60)).padStart(2, '0') + ':' + String(s % 60).padStart(2, '0');
};
/* ---------- analytics (GoatCounter, Web HTTPS only, cookie-free, no PII) ---------- */
function trackEvent(path, title) {
  try {
    if (window.goatcounter && typeof window.goatcounter.count === 'function') {
      window.goatcounter.count({ path, title: title || path, event: true });
    }
  } catch (e) {}
}
const $ = (s, r = document) => r.querySelector(s);
const app = $('#app');
const rnd = n => Math.floor(Math.random() * n);
const shuffle = a => { a = a.slice(); for (let i = a.length - 1; i > 0; i--) { const j = rnd(i + 1); [a[i], a[j]] = [a[j], a[i]]; } return a; };
const sleep = ms => new Promise(r => setTimeout(r, ms));
const h = (html) => { const t = document.createElement('template'); t.innerHTML = html.trim(); return t.content.firstElementChild; };
const ruPlural = (n, one, few, many) => {
  const m10 = n % 10, m100 = n % 100;
  if (m10 === 1 && m100 !== 11) return one;
  if (m10 >= 2 && m10 <= 4 && (m100 < 10 || m100 >= 20)) return few;
  return many;
};

/* ---------- storage ---------- */
const MEM = {};
let LS = null; try { LS = window.localStorage; LS.setItem('_t', '1'); LS.removeItem('_t'); } catch (e) { LS = null; }
const hasNativeStore = () => !!(window.AndroidApp && typeof window.AndroidApp.load === 'function' && typeof window.AndroidApp.save === 'function');
const store = {
  get(k, d) {
    try {
      if (hasNativeStore()) { const v = JSON.parse(window.AndroidApp.load(k)); return v == null ? d : v; }
      const v = LS ? LS.getItem('kolobok_' + k) : MEM[k];
      return v == null ? d : JSON.parse(v);
    } catch (e) { return d; }
  },
  set(k, v) {
    try {
      const j = JSON.stringify(v);
      if (hasNativeStore()) { window.AndroidApp.save(k, j); return; }
      if (LS) LS.setItem('kolobok_' + k, j); else MEM[k] = j;
    } catch (e) {}
  }
};
const settings = Object.assign({
  voice: true, voicePack: 'xenia', voiceVol: 1.0, sound: true, music: true, musicVol: 0.22, musicTrack: 'auto', limit: 15, breakMin: 15, trailMode: 'autogen',
  readSyllables: 'auto',
  featRocket: false, featDaily: false, featStickers: false, featExtraSections: false, featOutfits: false
}, store.get('settings', {}));
const saveSettings = () => store.set('settings', settings);
if (!settings.v113VoiceSafe) {
  if (!settings.voicePack || settings.voicePack === 'cast') settings.voicePack = 'xenia';
  settings.v113VoiceSafe = true;
  saveSettings();
}
function applyVoiceVolume() {
  const v = Math.max(0.1, Math.min(1.0, Number(settings.voiceVol ?? 1.0)));
  settings.voiceVol = v;
  if (window.KBVoices && typeof KBVoices.setVolume === 'function') KBVoices.setVolume(v);
  if (window.AndroidApp && typeof window.AndroidApp.setVoiceVolume === 'function') {
    try { window.AndroidApp.setVoiceVolume(v); } catch (e) {}
  }
}
const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const makeId = () => 'p_' + Date.now().toString(36) + '_' + Math.random().toString(36).slice(2, 6);
function makeProfile(name, avatar, ageGroup) {
  const ag = (ageGroup && KBEngine.AGE_GROUPS[ageGroup]) ? ageGroup : 'auto';
  return {
    id: makeId(),
    name: (name || 'Друг').trim().slice(0, 12) || 'Друг',
    avatar: CH[avatar] ? avatar : 'kolobok',
    ageGroup: ag,
    progress: {},
    genProgress: {},
    genTrailSkill: {},
    genSteps: {},
    bankedStars: 0,
    letterStats: {},
    booksRead: {},
    genSeed: { motor: 1, neuro: 1, read: 1, puzzle: 1, math: 1, musiclab: 1, world: 1 },
    skill: KBEngine.defaultSkill(ag !== 'auto' ? ag : null),
    history: [],
    stats: { minutes: 0, sessions: 0, lessons: 0, endless: 0 }
  };
}
let profiles = store.get('profiles', []);
let activeProfileId = store.get('activeProfile', null);
function saveProfiles() {
  store.set('profiles', profiles);
  store.set('activeProfile', activeProfileId);
}
function ensureProfiles() {
  if (!Array.isArray(profiles)) profiles = [];
  // Миграция старого одиночного прогресса v1.0–v1.5 при первом обновлении
  if (!profiles.length) {
    const oldProg = store.get('progress', null);
    const oldStats = store.get('stats', null);
    if ((oldProg && Object.keys(oldProg).length) || (oldStats && oldStats.lessons > 0)) {
      const p = makeProfile('Друг', 'kolobok');
      p.progress = oldProg && typeof oldProg === 'object' ? oldProg : {};
      if (oldStats && typeof oldStats === 'object') {
        p.stats = Object.assign(p.stats, oldStats);
      }
      profiles = [p];
      activeProfileId = p.id;
      saveProfiles();
    }
  }
  profiles.forEach(p => {
    p.ageGroup = (p.ageGroup && (p.ageGroup === 'auto' || KBEngine.AGE_GROUPS[p.ageGroup])) ? p.ageGroup : 'auto';
    p.avatar = CH[p.avatar] ? p.avatar : 'kolobok';
    p.progress = p.progress && typeof p.progress === 'object' ? p.progress : {};
    p.genProgress = p.genProgress && typeof p.genProgress === 'object' ? p.genProgress : {};
    p.genTrailSkill = p.genTrailSkill && typeof p.genTrailSkill === 'object' ? p.genTrailSkill : {};
    p.genSteps = p.genSteps && typeof p.genSteps === 'object' ? p.genSteps : {};
    p.bankedStars = Number(p.bankedStars) || 0;
    p.letterStats = p.letterStats && typeof p.letterStats === 'object' ? p.letterStats : {};
    p.booksRead = p.booksRead && typeof p.booksRead === 'object' ? p.booksRead : {};
    p.genSeed = Object.assign({ motor: 1, neuro: 1, read: 1, puzzle: 1, math: 1, musiclab: 1, world: 1 }, p.genSeed || {});
    p.skill = Object.assign(KBEngine.defaultSkill(KBEngine.AGE_GROUPS[p.ageGroup] ? p.ageGroup : null), p.skill || {});
    p.history = Array.isArray(p.history) ? p.history : [];
    p.stats = Object.assign({ minutes: 0, sessions: 0, lessons: 0, endless: 0 }, p.stats || {});
  });
  if (profiles.length && !profiles.some(p => p.id === activeProfileId)) {
    activeProfileId = profiles[0].id;
    saveProfiles();
  }
}
const curProfile = () => profiles.find(p => p.id === activeProfileId) || profiles[0] || null;
function applyAgeGroupToProfile(p, newAge, resetSkillToAge) {
  if (!p || !KBEngine.AGE_GROUPS[newAge]) return;
  const gp = p.genProgress || {};
  const earned = Object.values(gp).reduce((sum, v) => sum + (Number(v) || 0), 0);
  p.bankedStars = (Number(p.bankedStars) || 0) + earned;
  p.ageGroup = newAge;
  p.genProgress = {};
  p.genTrailSkill = {};
  if (resetSkillToAge) p.skill = KBEngine.defaultSkill(newAge);
  const allSids = ['motor', 'neuro', 'read', 'puzzle', 'math', 'musiclab', 'world'];
  p.genSeed = Object.assign({ motor: 1, neuro: 1, read: 1, puzzle: 1, math: 1, musiclab: 1, world: 1 }, p.genSeed || {});
  allSids.forEach(s => { p.genSeed[s] = (Number(p.genSeed[s]) || 1) + 1; });
}
function deleteProfileById(id) {
  profiles = profiles.filter(pr => pr.id !== id);
  try {
    if (LS) LS.removeItem('kolobok_drawings_' + id);
    else store.set('drawings_' + id, []);
  } catch (e) {}
  if (!profiles.length) {
    activeProfileId = null;
    saveProfiles();
    return false;
  }
  if (!profiles.some(pr => pr.id === activeProfileId)) activeProfileId = profiles[0].id;
  saveProfiles();
  return true;
}
function drawingCtx(backFn) {
  return {
    app, h, $, IC, go, backScreen: backFn || (() => go(home)), verFoot,
    speak, sfx, RATE, settings, curProfile, saveProfiles, setHero,
    store, chEl, CH, esc, trackEvent
  };
}
const IDLE_PAUSE_MS = 60 * 1000;
const breakResetMs = () => Math.max(1, Number(settings.breakMin) || 15) * 60 * 1000;
function loadSessionTimer() {
  const raw = store.get('session', null);
  const now = Date.now();
  const refAt = raw && typeof raw === 'object' ? (Number(raw.restSince || raw.lastAt) || 0) : 0;
  if (!raw || typeof raw !== 'object' || !refAt || (now - refAt) >= breakResetMs()) {
    return { sec: 0, lastAt: now, restSince: 0, unlockedUntil: 0 };
  }
  return {
    sec: Math.max(0, Number(raw.sec) || 0),
    lastAt: Number(raw.lastAt) || now,
    restSince: Number(raw.restSince) || 0,
    unlockedUntil: Number(raw.unlockedUntil) || 0
  };
}
const sessionTimer = loadSessionTimer();
const saveSessionTimer = () => store.set('session', sessionTimer);
let lastTickAt = Date.now();
let lastInteractionAt = Date.now();
let restAutoResume = null;
let saveTickAcc = 0;
let minuteTickAcc = 0;
let currentScreenFn = null;

function noteInteraction() {
  if (currentScreenFn === restScreen) return;
  lastInteractionAt = Date.now();
}
['pointerdown', 'keydown', 'touchstart'].forEach(ev => {
  window.addEventListener(ev, noteInteraction, { passive: true, capture: true });
});

function restRemainingMs(now = Date.now()) {
  const ref = sessionTimer.restSince || sessionTimer.lastAt || now;
  return Math.max(0, breakResetMs() - (now - ref));
}
function resetSessionTimer() {
  const now = Date.now();
  sessionTimer.sec = 0;
  sessionTimer.lastAt = now;
  sessionTimer.restSince = 0;
  sessionTimer.unlockedUntil = 0;
  lastInteractionAt = now;
  saveSessionTimer();
}
function tickSessionTimer() {
  const now = Date.now();
  if (document.hidden) {
    lastTickAt = now;
    return;
  }
  const refAt = sessionTimer.restSince || sessionTimer.lastAt || 0;
  // После перерыва / отсутствия активности >= breakMin — автоматически сбрасываем таймер и закрываем плашку отдыха
  if (refAt && (now - refAt) >= breakResetMs()) {
    const wasRest = (currentScreenFn === restScreen);
    const resumeFn = restAutoResume;
    resetSessionTimer();
    if (wasRest) {
      if (sfx && sfx.ok) sfx.ok();
      if (typeof resumeFn === 'function') resumeFn();
      else go(home);
      return;
    }
  }
  if (currentScreenFn === restScreen) {
    lastTickAt = now;
    const cd = $('#restCountdown');
    if (cd) cd.textContent = `⏳ До новой игры: ${fmtSess(Math.ceil(restRemainingMs(now) / 1000))}`;
    return;
  }
  const dt = Math.min(5, Math.max(0, (now - lastTickAt) / 1000));
  lastTickAt = now;
  const isIdle = (now - lastInteractionAt) >= IDLE_PAUSE_MS;
  if (!isIdle && currentScreenFn !== parents && currentScreenFn !== profileEditorScreen) {
    sessionTimer.sec += dt;
    sessionTimer.lastAt = now;
    saveTickAcc += dt;
    minuteTickAcc += dt;
    if (saveTickAcc >= 5) { saveTickAcc = 0; saveSessionTimer(); }
    if (minuteTickAcc >= 60) {
      const mins = Math.floor(minuteTickAcc / 60);
      minuteTickAcc -= mins * 60;
      if (curProfile()) { curProfile().stats.minutes = (curProfile().stats.minutes || 0) + mins; saveProfiles(); }
    }
    if (needRest()) {
      if (!sessionTimer.restSince) sessionTimer.restSince = now;
      saveSessionTimer();
      go(restScreen, () => go(home));
    }
  }
}
setInterval(tickSessionTimer, 1000);
document.addEventListener('visibilitychange', () => {
  if (document.hidden) {
    saveSessionTimer();
    lastTickAt = Date.now();
  } else {
    lastTickAt = Date.now();
    tickSessionTimer();
    if (currentScreenFn !== restScreen) lastInteractionAt = Date.now();
  }
});
window.addEventListener('pagehide', saveSessionTimer);

/* ---------- audio ---------- */
let actx;
function tone(freq, dur = .15, type = 'sine', vol = .18, delay = 0) {
  if (!settings.sound) return;
  try {
    actx = actx || new (window.AudioContext || window.webkitAudioContext)();
    const t = actx.currentTime + delay, o = actx.createOscillator(), g = actx.createGain();
    o.type = type; o.frequency.value = freq; g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(.001, t + dur);
    o.connect(g); g.connect(actx.destination); o.start(t); o.stop(t + dur + .02);
  } catch (e) {}
}
const sfx = {
  ok() { tone(660, .12, 'triangle'); tone(880, .18, 'triangle', .18, .1); },
  bad() { tone(220, .22, 'sine', .12); },
  tap() { tone(520, .06, 'triangle', .08); },
  win() { [523, 659, 784, 1046].forEach((f, i) => tone(f, .25, 'triangle', .18, i * .12)); },
  pad(i) { if (window.KBMusic) KBMusic.duck(1100); tone([330, 392, 494, 587][i], .3, 'triangle', .2); }
};
let ruVoice = null;
function pickVoice() {
  if (!('speechSynthesis' in window)) return;
  const vs = speechSynthesis.getVoices();
  ruVoice = (settings.webVoiceName && vs.find(v => v.name === settings.webVoiceName && /ru/i.test(v.lang)))
    || vs.find(v => /ru/i.test(v.lang) && /female|милена|milena|google/i.test(v.name))
    || vs.find(v => /ru/i.test(v.lang))
    || null;
}
if ('speechSynthesis' in window) { pickVoice(); speechSynthesis.onvoiceschanged = pickVoice; }
let curSpeechPromise = Promise.resolve();
let curSpeechResolve = null;
let curSpeechTimer = null;
let speechSeq = 0;
let speechActive = false;
function isSpeaking() { return speechActive; }
function resolveCurSpeech() {
  if (curSpeechTimer) { clearTimeout(curSpeechTimer); curSpeechTimer = null; }
  if (curSpeechResolve) { const r = curSpeechResolve; curSpeechResolve = null; r(); }
}
window.__kbTtsDone = resolveCurSpeech;
function stopSpeech() {
  speechSeq++; speechActive = false;
  resolveCurSpeech();
  curSpeechPromise = Promise.resolve();
  if (window.KBVoices) KBVoices.stop();
  if (window.KBMusic) KBMusic.unduck();
  if (window.AndroidApp && typeof window.AndroidApp.stop === 'function') window.AndroidApp.stop();
  else if ('speechSynthesis' in window) speechSynthesis.cancel();
}
const RATE = { talk: .85, praise: .95, hint: .76, listen: .78, syl: .68 };
/* тембр героев: выше — звонче, ниже — «медвежий» */
const PITCH = { kolobok: 1.0, bunny: 1.18, fox: 1.1, owl: 1.06, hedgehog: 1.12, bear: .9 };
let curHero = 'kolobok';
let curPitch = PITCH.kolobok;
function setHero(h) {
  curHero = CH[h] ? h : 'kolobok';
  curPitch = PITCH[curHero] || PITCH.kolobok;
}
function speak(text, rate = RATE.talk, pitch = curPitch) {
  if (!settings.voice) {
    speechSeq++; speechActive = false;
    resolveCurSpeech();
    curSpeechPromise = Promise.resolve();
    return curSpeechPromise;
  }
  const sText = String(text);
  resolveCurSpeech();
  const mySeq = ++speechSeq;
  speechActive = true;
  const trackSpeech = p => {
    const pr = Promise.resolve(p);
    pr.finally(() => { if (speechSeq === mySeq) speechActive = false; });
    return pr;
  };
  if (settings.voicePack !== 'tts' && window.KBVoices) {
    const res = KBVoices.speak(sText, settings.voicePack || 'xenia', { rate, hero: curHero });
    if (res && res.handled) {
      curSpeechPromise = trackSpeech(res.done || Promise.resolve());
      return curSpeechPromise;
    }
    KBVoices.stop();
  }
  if (window.KBMusic) KBMusic.duck(Math.max(1400, sText.length * 75));
  if (window.AndroidApp && typeof window.AndroidApp.say === 'function') {
    curSpeechPromise = trackSpeech(new Promise(r => {
      curSpeechResolve = r;
      curSpeechTimer = setTimeout(resolveCurSpeech, Math.max(1200, sText.length * 95 + 700));
    }));
    window.AndroidApp.say(sText.toLowerCase(), rate, pitch);
    return curSpeechPromise;
  }
  if (!('speechSynthesis' in window)) {
    curSpeechPromise = trackSpeech(Promise.resolve());
    return curSpeechPromise;
  }
  curSpeechPromise = trackSpeech(new Promise(r => {
    curSpeechResolve = r;
    curSpeechTimer = setTimeout(resolveCurSpeech, Math.max(1400, sText.length * 105 + 800));
    try {
      speechSynthesis.cancel();
      const u = new SpeechSynthesisUtterance(sText.toLowerCase());
      u.lang = 'ru-RU';
      if (ruVoice) u.voice = ruVoice;
      u.rate = rate;
      u.pitch = pitch;
      u.volume = Math.max(0.1, Math.min(1.0, Number(settings.voiceVol ?? 1.0)));
      u.onend = () => { if (window.KBMusic) KBMusic.unduck(); resolveCurSpeech(); };
      u.onerror = () => { if (window.KBMusic) KBMusic.unduck(); resolveCurSpeech(); };
      speechSynthesis.speak(u);
    } catch (e) {
      resolveCurSpeech();
    }
  }));
  return curSpeechPromise;
}

/* ---------- icons ---------- */
const IC = {
  back: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"><path d="M15 5l-7 7 7 7"/></svg>',
  bulb: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M9 18h6M10 21h4M12 3a6 6 0 0 0-4 10.5c.7.7 1 1.5 1 2.5h6c0-1 .3-1.8 1-2.5A6 6 0 0 0 12 3z"/></svg>',
  sound: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M11 5L6 9H3v6h3l5 4z"/><path d="M15.5 8.5a5 5 0 0 1 0 7M18.5 5.5a9 9 0 0 1 0 13"/></svg>',
  music: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M9 18V6l11-2v12"/><circle cx="6" cy="18" r="3"/><circle cx="17" cy="16" r="3"/></svg>',
  musicOff: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M9 18V6l11-2v12"/><circle cx="6" cy="18" r="3"/><circle cx="17" cy="16" r="3"/><path d="M3 3l18 18"/></svg>',
  parent: '<svg viewBox="0 0 24 24" fill="none" stroke="#7D52FF" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><circle cx="8" cy="7" r="3"/><circle cx="17" cy="9" r="2.3"/><path d="M2.5 20c0-3.3 2.5-6 5.5-6s5.5 2.7 5.5 6M13.5 20c.2-2.6 1.6-4.6 3.5-4.6s3.4 2 3.5 4.6"/></svg>',
  gear: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"><circle cx="12" cy="12" r="3.2"/><path d="M12 2v3M12 19v3M2 12h3M19 12h3M4.9 4.9l2.1 2.1M17 17l2.1 2.1M4.9 19.1L7 17M17 7l2.1-2.1"/></svg>',
  redo: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"><path d="M4 12a8 8 0 1 0 2.5-5.8L4 8.5"/><path d="M4 3v5.5h5.5"/></svg>'
};

/* ---------- characters (оригинальные персонажи русских народных сказок) ---------- */
const eyes = (x1, x2, y, r = 5.5) => `<circle cx="${x1}" cy="${y}" r="${r}" fill="#1A1F33"/><circle cx="${x2}" cy="${y}" r="${r}" fill="#1A1F33"/><circle cx="${x1 + r * .32}" cy="${y - r * .32}" r="${r * .38}" fill="#fff"/><circle cx="${x2 + r * .32}" cy="${y - r * .32}" r="${r * .38}" fill="#fff"/><circle cx="${x1 - r * .26}" cy="${y + r * .3}" r="${r * .18}" fill="#fff" opacity=".7"/><circle cx="${x2 - r * .26}" cy="${y + r * .3}" r="${r * .18}" fill="#fff" opacity=".7"/>`;
const CH = {
  kolobok: { name: 'Колобок', svg: `<svg viewBox="0 0 120 120" xmlns="http://www.w3.org/2000/svg"><defs><radialGradient id="g_kolobok" cx=".35" cy=".28" r=".78"><stop offset="0" stop-color="#FFE34D"/><stop offset="1" stop-color="#FF9F0A"/></radialGradient></defs><ellipse cx="60" cy="109" rx="34" ry="6" fill="#000" opacity=".13"/><path d="M22 68 Q9 61 12 49" stroke="#FF9F0A" stroke-width="9" stroke-linecap="round" fill="none"/><path d="M98 68 Q111 58 106 46" stroke="#FF9F0A" stroke-width="9" stroke-linecap="round" fill="none"/><circle cx="60" cy="64" r="42" fill="url(#g_kolobok)"/><ellipse cx="44" cy="39" rx="14" ry="7" fill="#fff" opacity=".36" transform="rotate(-24 44 39)"/><path d="M36 48 Q45 41 53 47M67 47 Q75 41 84 48" stroke="#9C6514" stroke-width="3.5" fill="none" stroke-linecap="round" opacity=".75"/>${eyes(45, 75, 59, 6.2)}<ellipse cx="36" cy="74" rx="8" ry="5.5" fill="#FF6B7B" opacity=".58"/><ellipse cx="84" cy="74" rx="8" ry="5.5" fill="#FF6B7B" opacity=".58"/><path d="M44 76 Q60 95 76 76 Q60 83 44 76z" fill="#7D331B"/><path d="M52 84 Q60 89 68 84" stroke="#FF6B7B" stroke-width="4" stroke-linecap="round" fill="none"/></svg>` },
  fox: { name: 'Лисичка', svg: `<svg viewBox="0 0 120 120" xmlns="http://www.w3.org/2000/svg"><defs><linearGradient id="g_fox" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#FF7029"/><stop offset="1" stop-color="#D94309"/></linearGradient></defs><ellipse cx="60" cy="110" rx="32" ry="5" fill="#000" opacity=".14"/><path d="M21 18 L45 46 L24 56z" fill="#D94309"/><path d="M99 18 L75 46 L96 56z" fill="#D94309"/><path d="M27 27 L39 44 L29 50z" fill="#3B2A1A"/><path d="M93 27 L81 44 L91 50z" fill="#3B2A1A"/><path d="M60 30 C89 30 105 52 100 72 C96 92 76 106 60 106 C44 106 24 92 20 72 C15 52 31 30 60 30z" fill="url(#g_fox)"/><ellipse cx="46" cy="43" rx="10" ry="4.5" fill="#fff" opacity=".28" transform="rotate(-18 46 43)"/><path d="M60 61 C75 61 92 72 88 84 C82 99 70 106 60 106 C50 106 38 99 32 84 C28 72 45 61 60 61z" fill="#FFFFFF"/>${eyes(45, 75, 62, 5.5)}<ellipse cx="60" cy="80" rx="7" ry="5" fill="#1A1F33"/><path d="M51 90 Q60 96 69 90" stroke="#1A1F33" stroke-width="2.8" fill="none" stroke-linecap="round"/><ellipse cx="35" cy="76" rx="6" ry="4" fill="#FF6B7B" opacity=".52"/><ellipse cx="85" cy="76" rx="6" ry="4" fill="#FF6B7B" opacity=".52"/><path d="M48 33 Q60 40 72 33 L68 25 Q60 30 52 25z" fill="#29B6FF"/></svg>` },
  bear: { name: 'Мишутка', svg: `<svg viewBox="0 0 120 120" xmlns="http://www.w3.org/2000/svg"><defs><radialGradient id="g_bear" cx=".38" cy=".3" r=".8"><stop offset="0" stop-color="#AD6636"/><stop offset="1" stop-color="#7D4420"/></radialGradient></defs><ellipse cx="60" cy="110" rx="34" ry="5" fill="#000" opacity=".14"/><circle cx="29" cy="36" r="15" fill="#7D4420"/><circle cx="91" cy="36" r="15" fill="#7D4420"/><circle cx="29" cy="36" r="8" fill="#F4CE9E"/><circle cx="91" cy="36" r="8" fill="#F4CE9E"/><circle cx="60" cy="66" r="41" fill="url(#g_bear)"/><ellipse cx="45" cy="43" rx="11" ry="5" fill="#fff" opacity=".2" transform="rotate(-20 45 43)"/><ellipse cx="60" cy="81" rx="22" ry="17" fill="#F4CE9E"/>${eyes(45, 75, 60, 5.5)}<ellipse cx="60" cy="75" rx="8" ry="5.8" fill="#1A1F33"/><path d="M51 87 Q60 94 69 87" stroke="#1A1F33" stroke-width="3" fill="none" stroke-linecap="round"/><ellipse cx="33" cy="74" rx="6.5" ry="4.5" fill="#FF6B7B" opacity=".48"/><ellipse cx="87" cy="74" rx="6.5" ry="4.5" fill="#FF6B7B" opacity=".48"/><path d="M35 28 Q60 8 85 28 L81 36 Q60 23 39 36z" fill="#FF3B47"/><circle cx="60" cy="14" r="6" fill="#fff"/></svg>` },
  bunny: { name: 'Зайка', svg: `<svg viewBox="0 0 120 120" xmlns="http://www.w3.org/2000/svg"><defs><linearGradient id="g_bunny" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#FFFFFF"/><stop offset="1" stop-color="#DCE8FF"/></linearGradient></defs><ellipse cx="60" cy="110" rx="29" ry="5" fill="#000" opacity=".13"/><ellipse cx="42" cy="28" rx="11" ry="25" fill="url(#g_bunny)" transform="rotate(-11 42 28)"/><ellipse cx="79" cy="27" rx="11" ry="25" fill="url(#g_bunny)" transform="rotate(12 79 27)"/><ellipse cx="42" cy="30" rx="5.5" ry="16" fill="#FF9EB5" transform="rotate(-11 42 30)"/><ellipse cx="79" cy="29" rx="5.5" ry="16" fill="#FF9EB5" transform="rotate(12 79 29)"/><circle cx="60" cy="72" r="36" fill="url(#g_bunny)"/><ellipse cx="46" cy="50" rx="11" ry="5" fill="#fff" opacity=".6" transform="rotate(-20 46 50)"/>${eyes(47, 73, 66, 5.6)}<ellipse cx="60" cy="79" rx="5.5" ry="4" fill="#FF7B9B"/><path d="M60 83 V89 M60 89 Q53 95 49 91 M60 89 Q67 95 71 91" stroke="#1A1F33" stroke-width="2.6" fill="none" stroke-linecap="round"/><rect x="55" y="89" width="10" height="7" rx="2.5" fill="#fff" stroke="#DCE5F5" stroke-width="1.2"/><ellipse cx="36" cy="79" rx="7" ry="4.5" fill="#FF9EB5" opacity=".72"/><ellipse cx="84" cy="79" rx="7" ry="4.5" fill="#FF9EB5" opacity=".72"/></svg>` },
  owl: { name: 'Совушка', svg: `<svg viewBox="0 0 120 120" xmlns="http://www.w3.org/2000/svg"><defs><linearGradient id="g_owl" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#8458FF"/><stop offset="1" stop-color="#5B2DD6"/></linearGradient></defs><ellipse cx="60" cy="111" rx="30" ry="5" fill="#000" opacity=".14"/><path d="M27 30 L40 47 L25 51z" fill="#5B2DD6"/><path d="M93 30 L80 47 L95 51z" fill="#5B2DD6"/><ellipse cx="60" cy="70" rx="36" ry="39" fill="url(#g_owl)"/><ellipse cx="60" cy="84" rx="22" ry="21" fill="#DDD2FF"/><path d="M47 80 q4 4 8 0 M59 86 q4 4 8 0 M50 93 q4 4 8 0" stroke="#8458FF" stroke-width="2.2" fill="none" stroke-linecap="round" opacity=".55"/><circle cx="45" cy="56" r="14.5" fill="#fff" stroke="#1A1F33" stroke-width="3"/><circle cx="75" cy="56" r="14.5" fill="#fff" stroke="#1A1F33" stroke-width="3"/><path d="M59.5 56 h1" stroke="#1A1F33" stroke-width="3"/>${eyes(45, 75, 57, 5.8)}<path d="M54 67 L60 77 L66 67z" fill="#FFC400"/><path d="M24 72 Q15 88 30 99" stroke="#5B2DD6" stroke-width="9" fill="none" stroke-linecap="round"/><path d="M96 72 Q105 88 90 99" stroke="#5B2DD6" stroke-width="9" fill="none" stroke-linecap="round"/></svg>` },
  hedgehog: { name: 'Ёжик', svg: `<svg viewBox="0 0 120 120" xmlns="http://www.w3.org/2000/svg"><defs><radialGradient id="g_hedgehog" cx=".4" cy=".32" r=".8"><stop offset="0" stop-color="#8A5E3B"/><stop offset="1" stop-color="#5B3A24"/></radialGradient></defs><ellipse cx="60" cy="110" rx="36" ry="5" fill="#000" opacity=".13"/><path d="M14 90 L20 60 L10 56 L26 40 L22 28 L40 30 L46 14 L58 26 L70 12 L76 28 L92 22 L90 38 L106 42 L96 56 L108 66 L98 76 L104 92z" fill="url(#g_hedgehog)"/><ellipse cx="66" cy="80" rx="34" ry="26" fill="#F5D5AC"/>${eyes(56, 82, 74, 5)}<circle cx="100" cy="84" r="6" fill="#1A1F33"/><path d="M64 92 Q74 98 84 92" stroke="#1A1F33" stroke-width="3" fill="none" stroke-linecap="round"/><ellipse cx="50" cy="86" rx="5.5" ry="4" fill="#FF6B7B" opacity=".55"/><circle cx="34" cy="40" r="7.5" fill="#FF3B47"/><circle cx="74" cy="26" r="6.5" fill="#FF3B47"/></svg>` }
};
let svgUid = 0;
const chEl = (id, cls = '', outfitOverride = null) => {
  const uid = ++svgUid;
  let svg = CH[id].svg
    .replace(/id="(g_[^"]+)"/g, `id="$1_${uid}"`)
    .replace(/url\(#(g_[^)]+)\)/g, `url(#$1_${uid})`);
  if (settings.featOutfits && window.KBModules && outfitOverride && outfitOverride !== 'none') {
    const ov = KBModules.getOutfitSvg(outfitOverride);
    if (ov) svg = svg.replace('</svg>', ov + '</svg>');
  }
  return `<div class="ch ${cls}">${svg}</div>`;
};
const HERO_EMOJI_MAP = { '🐻': 'bear', '🦊': 'fox', '🐰': 'bunny', '🐇': 'bunny', '🦉': 'owl', '🦔': 'hedgehog' };
const heroInline = id => {
  if (!CH[id]) return '';
  const uid = ++svgUid;
  const svg = CH[id].svg
    .replace(/id="(g_[^"]+)"/g, `id="$1_${uid}"`)
    .replace(/url\(#(g_[^)]+)\)/g, `url(#$1_${uid})`);
  return `<span class="hero-pic" role="img" aria-label="${CH[id].name}">${svg}</span>`;
};
const renderPic = raw => {
  if (raw == null) return '';
  return String(raw)
    .replace(/\{(kolobok|bear|fox|bunny|owl|hedgehog)\}/g, (_, id) => heroInline(id))
    .replace(/🐻(?!\u200D)|🦊|🐰|🐇|🦉|🦔/g, m => heroInline(HERO_EMOJI_MAP[m]));
};
window.renderPic = renderPic;

/* ---------- scenes for jigsaw ---------- */
function nest(id, x, y, s) { return CH[id].svg.replace('<svg ', `<svg x="${x}" y="${y}" width="${s}" height="${s}" `); }
function scene(kind) {
  const sky = { day: ['#9ED8FF', '#E9F7FF'], dusk: ['#FFB38A', '#FFE6C7'], night: ['#3E3C8F', '#7B76D6'], spring: ['#B8F0D8', '#F2FFF7'] }[kind.sky];
  const sun = kind.sky === 'night' ? `<circle cx="330" cy="70" r="34" fill="#FFF3B0"/><circle cx="345" cy="62" r="30" fill="${sky[0]}"/>${[[60,50],[120,90],[220,40],[270,110],[40,140]].map(([x,y])=>`<circle cx="${x}" cy="${y}" r="3" fill="#fff"/>`).join('')}` : `<circle cx="330" cy="70" r="38" fill="#FFD447"/><circle cx="330" cy="70" r="52" fill="#FFD447" opacity=".25"/>`;
  const trees = `<g><rect x="34" y="200" width="12" height="40" fill="#8B5A2B"/><path d="M40 120 L74 210 H6z" fill="#3FA65A"/><path d="M40 150 L80 230 H0z" fill="#2E8F4A"/></g><g><rect x="354" y="210" width="10" height="34" fill="#8B5A2B"/><circle cx="359" cy="196" r="30" fill="#4CB868"/></g>`;
  const flowers = [60, 120, 250, 320, 180].map((x, i) => `<g transform="translate(${x} ${340 + (i % 2) * 22})"><circle r="7" fill="${['#FF6B8A', '#FFD447', '#FFFFFF', '#B07CFF', '#FF9A3D'][i]}"/><circle r="3" fill="#F2A900"/></g>`).join('');
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 400 400"><defs><linearGradient id="s" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${sky[0]}"/><stop offset="1" stop-color="${sky[1]}"/></linearGradient></defs><rect width="400" height="400" fill="url(#s)"/>${sun}<ellipse cx="90" cy="90" rx="40" ry="14" fill="#fff" opacity=".8"/><ellipse cx="200" cy="60" rx="30" ry="10" fill="#fff" opacity=".7"/><path d="M0 250 Q100 200 200 245 T400 235 V400 H0z" fill="#7BD389"/><path d="M0 300 Q120 260 230 300 T400 290 V400 H0z" fill="#5CC273"/>${trees}${flowers}${kind.chars.map(c => nest(c[0], c[1], c[2], c[3])).join('')}</svg>`;
}
const sceneURL = k => 'url(data:image/svg+xml;base64,' + btoa(unescape(encodeURIComponent(scene(k)))) + ')';

/* ---------- sections & lessons ---------- */
const SECTIONS = [
  { id: 'motor', name: 'Ловкие пальчики', guide: 'bunny', color: 'var(--motor)', dark: 'var(--motor-d)', light: 'var(--motor-l)', fg: '#fff', hex: '#FF6B35',
    desc: 'Зайка научит вести пальчик по дорожкам — так готовится рука к письму.', skills: ['мелкая моторика', 'зрительно-моторная координация', 'подготовка к письму'] },
  { id: 'neuro', name: 'Умная зарядка', guide: 'bear', color: 'var(--neuro)', dark: 'var(--neuro-d)', light: 'var(--neuro-l)', fg: '#fff', hex: '#14C49B',
    desc: 'Мишутка покажет игры для двух рук и памяти — мозг становится гибче.', skills: ['межполушарное взаимодействие', 'память', 'внимание и самоконтроль'] },
  { id: 'read', name: 'Читаем по слогам', guide: 'owl', color: 'var(--read)', dark: 'var(--read-d)', light: 'var(--read-l)', fg: '#fff', hex: '#7D52FF',
    desc: 'Совушка шаг за шагом проведёт от звуков к слогам, словам и фразам.', skills: ['звуки и буквы', 'слияние слогов', 'чтение слов'] },
  { id: 'puzzle', name: 'Пазлы и логика', guide: 'fox', color: 'var(--puzzle)', dark: 'var(--puzzle-d)', light: 'var(--puzzle-l)', fg: '#3D2800', hex: '#FFC107',
    desc: 'Лисичка приготовила пазлы, лабиринты и загадки на смекалку.', skills: ['пространственное мышление', 'закономерности', 'классификация'] },
  { id: 'math', name: 'Счёт и математика', guide: 'hedgehog', color: 'var(--math)', dark: 'var(--math-d)', light: 'var(--math-l)', fg: '#fff', hex: '#2596FF',
    desc: 'Ёжик научит считать до 10, сравнивать числа и решать весёлые задачки.', skills: ['цифры и счёт', 'больше и меньше', 'сложение и вычитание'] }
];
const EXTRA_SECTIONS = [
  { id: 'musiclab', name: 'Музыка и ритм', guide: 'bunny', color: '#EC4899', dark: '#BE185D', light: '#FCE7F3', fg: '#fff', hex: '#EC4899',
    desc: 'Ксилофон, весёлый барабан и игры на слух и чувство ритма.', skills: ['музыкальный слух', 'чувство ритма', 'слуховая память'] },
  { id: 'world', name: 'Окружающий мир', guide: 'fox', color: '#10B981', dark: '#047857', light: '#D1FAE5', fg: '#fff', hex: '#10B981',
    desc: 'Цвета, фигуры, времена года, съедобное и кто где живёт.', skills: ['кругозор', 'классификация', 'природа и формы'] }
];
const ALL_SECTIONS = [...SECTIONS, ...EXTRA_SECTIONS];
const activeSections = () => settings.featExtraSections ? ALL_SECTIONS : SECTIONS;

/* trace path builders (normalized 0..1) */
const P = {
  line: (a, b) => [a, b],
  poly: (...pts) => pts,
  fn: (f, n = 120) => Array.from({ length: n + 1 }, (_, i) => f(i / n)),
  circle: (cx, cy, r, ry = r, start = -Math.PI / 2, turns = 1) => P.fn(t => [cx + r * Math.cos(start + t * turns * 2 * Math.PI), cy + ry * Math.sin(start + t * turns * 2 * Math.PI)]),
};
const MOTOR = [
  { t: 'Прямые дорожки', s: 'Ведём пальчик ровно', hint: 'Поставь пальчик на зелёный кружок и веди по дорожке к морковке. Не торопись!',
    paths: [{ n: 'Дорожка по полю', p: P.line([.1, .5], [.9, .5]) }, { n: 'Дождик капает', p: P.line([.5, .1], [.5, .9]) }, { n: 'С горки вниз', p: P.line([.12, .15], [.88, .85]) }] },
  { t: 'Горки', s: 'Зигзаги вверх-вниз', hint: 'Вверх — вниз, вверх — вниз, как зайка прыгает по кочкам.',
    paths: [{ n: 'Маленькие горки', p: P.poly([.08, .6], [.25, .4], [.42, .6], [.58, .4], [.75, .6], [.92, .4]) }, { n: 'Высокие горки', p: P.poly([.08, .75], [.25, .25], [.42, .75], [.58, .25], [.75, .75], [.92, .25]) }, { n: 'Заборчик', p: P.poly([.1, .7], [.1, .3], [.3, .3], [.3, .7], [.5, .7], [.5, .3], [.7, .3], [.7, .7], [.9, .7], [.9, .3]) }] },
  { t: 'Волны', s: 'Плавные движения', hint: 'Веди мягко и плавно, как лодочка по волнам.',
    paths: [{ n: 'Речка', p: P.fn(t => [.08 + .84 * t, .5 + .12 * Math.sin(t * Math.PI * 4)]) }, { n: 'Большие волны', p: P.fn(t => [.08 + .84 * t, .5 + .22 * Math.sin(t * Math.PI * 3)]) }, { n: 'Змейка', p: P.fn(t => [.5 + .25 * Math.sin(t * Math.PI * 4), .1 + .8 * t]) }] },
  { t: 'Петельки', s: 'Круглые петли', hint: 'Рисуем петельки, как ниточка у бабушки в клубочке.',
    paths: [{ n: 'Пружинка', p: P.fn(t => [.12 + .7 * t + .08 * Math.cos(t * Math.PI * 8 + Math.PI), .5 + .15 * Math.sin(t * Math.PI * 8 + Math.PI)], 200) }, { n: 'Облачко', p: P.fn(t => [.12 + .76 * t, .55 - .18 * Math.abs(Math.sin(t * Math.PI * 4))], 160) }, { n: 'Колечки', p: P.fn(t => [.15 + .65 * t + .1 * Math.cos(t * Math.PI * 6 + Math.PI), .5 + .18 * Math.sin(t * Math.PI * 6 + Math.PI)], 200) }] },
  { t: 'Круги', s: 'Солнышко и мячик', hint: 'Обведи кружок и вернись в начало. Круг должен замкнуться!',
    paths: [{ n: 'Солнышко', p: P.circle(.5, .5, .32) }, { n: 'Яичко', p: P.circle(.5, .5, .22, .34) }, { n: 'Колесо', p: P.circle(.5, .5, .38) }] },
  { t: 'Фигуры', s: 'Углы и стороны', hint: 'В уголках остановись и поверни, как машинка на повороте.',
    paths: [{ n: 'Окошко', p: P.poly([.2, .2], [.8, .2], [.8, .8], [.2, .8], [.2, .2]) }, { n: 'Ёлочка', p: P.poly([.5, .12], [.85, .82], [.15, .82], [.5, .12]) }, { n: 'Кирпичик', p: P.poly([.1, .3], [.9, .3], [.9, .7], [.1, .7], [.1, .3]) }] },
  { t: 'Улитка', s: 'Спирали', hint: 'Начни снаружи и закручивай к серединке, как домик улитки.',
    paths: [{ n: 'Домик улитки', p: P.fn(t => { const a = t * Math.PI * 5, r = .4 * (1 - t * .85); return [.5 + r * Math.cos(a), .5 + r * Math.sin(a)]; }, 220) }, { n: 'Водоворот', p: P.fn(t => { const a = -t * Math.PI * 6, r = .42 * (1 - t * .85); return [.5 + r * Math.cos(a), .5 + r * Math.sin(a)]; }, 260) }, { n: 'Раскрутка', p: P.fn(t => { const a = t * Math.PI * 4, r = .05 + .35 * t; return [.5 + r * Math.cos(a), .5 + r * Math.sin(a)]; }, 220) }] },
  { t: 'Восьмёрки', s: 'Через середину', hint: 'Восьмёрка помогает двум половинкам мозга дружить. Веди без остановки!',
    paths: [{ n: 'Ленивая восьмёрка', p: P.fn(t => { const a = t * 2 * Math.PI; return [.5 + .38 * Math.sin(a), .5 + .2 * Math.sin(2 * a)]; }, 200) }, { n: 'Восьмёрка стоит', p: P.fn(t => { const a = t * 2 * Math.PI; return [.5 + .2 * Math.sin(2 * a), .5 + .38 * Math.sin(a)]; }, 200) }, { n: 'Сердечко', p: P.fn(t => { const a = t * 2 * Math.PI; return [.5 + .022 * 16 * Math.pow(Math.sin(a), 3), .48 - .022 * (13 * Math.cos(a) - 5 * Math.cos(2 * a) - 2 * Math.cos(3 * a) - Math.cos(4 * a))]; }, 200) }] },
  { t: 'Буквы-дорожки', s: 'О, С, Г, Л', hint: 'Это части настоящих букв. Скоро ты будешь их писать!',
    paths: [{ n: 'Буква О', p: P.circle(.5, .5, .24, .34, -Math.PI / 2) }, { n: 'Буква С', p: P.fn(t => { const a = -Math.PI / 4 - t * Math.PI * 1.5; return [.52 + .28 * Math.cos(a), .5 + .34 * Math.sin(a)]; }) }, { n: 'Буква Г', p: P.poly([.3, .88], [.3, .14], [.75, .14]) }, { n: 'Буква Л', p: P.poly([.2, .86], [.5, .14], [.8, .86]) }] },
  { t: 'Без отрыва', s: 'Звезда, домик, молния', hint: 'Самое сложное! Нарисуй картинку, не отрывая пальчик.',
    paths: [{ n: 'Молния', p: P.poly([.6, .1], [.3, .55], [.6, .5], [.38, .9]) }, { n: 'Конверт', p: P.poly([.15, .85], [.15, .4], [.85, .4], [.85, .85], [.15, .85], [.5, .55], [.85, .85]) }, { n: 'Звёздочка', p: P.poly([.5, .1], [.73, .85], [.12, .38], [.88, .38], [.27, .85], [.5, .1]) }] },
  { t: 'Буквы: П, И, М, З', s: 'Пишем печатные буквы', hint: 'Веди пальчик по букве без отрыва — как настоящий писатель!',
    paths: [
      { n: 'Буква П', p: P.poly([.25, .86], [.25, .16], [.75, .16], [.75, .86]) },
      { n: 'Буква И', p: P.poly([.25, .16], [.25, .86], [.75, .16], [.75, .86]) },
      { n: 'Буква М', p: P.poly([.16, .86], [.22, .16], [.5, .58], [.78, .16], [.84, .86]) },
      { n: 'Буква З', p: P.fn(t => t <= .5 ? (() => { const a = -Math.PI * .78 + (t * 2) * Math.PI * 1.28; return [.46 + .2 * Math.cos(a), .34 + .16 * Math.sin(a)]; })() : (() => { const a = -Math.PI * .5 + ((t - .5) * 2) * Math.PI * 1.28; return [.46 + .23 * Math.cos(a), .68 + .18 * Math.sin(a)]; })(), 160) }
    ] },
  { t: 'Цифры-дорожки', s: 'Пишем 1, 2, 3, 7', hint: 'Обводи цифры по порядку: сначала носик, потом спинку!',
    paths: [
      { n: 'Цифра 1', p: P.poly([.36, .34], [.54, .14], [.54, .86]) },
      { n: 'Цифра 2', p: [...P.fn(t => { const a = -Math.PI * .92 + t * Math.PI * 1.1; return [.5 + .23 * Math.cos(a), .32 + .18 * Math.sin(a)]; }, 60), [.26, .84], [.76, .84]] },
      { n: 'Цифра 3', p: P.fn(t => t <= .5 ? (() => { const a = -Math.PI * .82 + (t * 2) * Math.PI * 1.32; return [.48 + .21 * Math.cos(a), .33 + .17 * Math.sin(a)]; })() : (() => { const a = -Math.PI * .5 + ((t - .5) * 2) * Math.PI * 1.32; return [.48 + .23 * Math.cos(a), .68 + .18 * Math.sin(a)]; })(), 160) },
      { n: 'Цифра 7', p: P.poly([.24, .18], [.76, .18], [.4, .86]) }
    ] }
];

const EXER = {
  ring: { n: 'Колечко', f: ['👌', '🤌', '🤏', '👌'], d: 40, steps: ['Соедини большой пальчик с указательным — получится колечко.', 'Теперь по очереди с каждым пальчиком: средним, безымянным, мизинцем.', 'Обратно, от мизинца! Потом двумя руками сразу.'] },
  fist: { n: 'Кулак — ребро — ладонь', f: ['✊', '🤚', '✋'], d: 40, steps: ['Положи руку на стол кулачком.', 'Поставь её ребром, потом положи ладошкой.', 'Повтори 8 раз. Потом другой рукой, а потом двумя!'] },
  earnose: { n: 'Ухо — нос', f: ['👂', '👃', '👏'], d: 30, steps: ['Левой рукой возьмись за кончик носа, правой — за левое ушко.', 'Хлопни в ладоши и поменяй руки!', 'Сделай 6 раз, сначала медленно, потом быстрее.'] },
  lezginka: { n: 'Лезгинка', f: ['✊', '🖐', '✊'], d: 30, steps: ['Левая рука — кулачок, большой палец в сторону.', 'Правая — ладошка, касается кулачка.', 'Поменяй руки быстро! 6–8 раз.'] },
  bunny: { n: 'Зайчик — коза — вилка', f: ['✌️', '🤘', '🖖'], d: 35, steps: ['Зайчик: подними указательный и средний пальцы.', 'Коза: указательный и мизинец.', 'Вилка: три пальца врозь. Меняй быстро!'] },
  eight: { n: 'Ленивая восьмёрка', f: ['♾️', '👆', '♾️'], d: 30, steps: ['Вытяни руку и нарисуй в воздухе большую лежачую восьмёрку.', 'Следи глазами за пальчиком.', 'Потом другой рукой, потом двумя вместе.'] },
  cross: { n: 'Перекрёстные шаги', f: ['🦵', '🤚', '🦵'], d: 40, steps: ['Шагай на месте.', 'Правым локтем коснись левой коленки, левым локтем — правой.', 'Как маленький солдатик! 10 раз.'] },
  mirror: { n: 'Зеркальные рисунки', f: ['🙌', '⭕', '🙌'], d: 40, steps: ['Возьми в обе руки по воображаемому карандашу.', 'Рисуй в воздухе одновременно два круга, как в зеркале.', 'А теперь два квадратика и два треугольника!'] },
  owl: { n: 'Совушка', f: ['🦉', '👈', '👉'], d: 30, steps: ['Положи правую руку на левое плечо.', 'Поворачивай голову влево и вправо, говори «Уху!».', 'Поменяй руку и повтори.'] },
  yawn: { n: 'Сонный зевок', f: ['🥱', '😌', '😊'], d: 25, steps: ['Широко зевни и нежно помассируй щёчки у ушек.', 'Скажи «Аааа» долго-долго.', 'Повтори 3 раза — голова станет свежей.'] },
  lamp: { n: 'Фонарики', f: ['✊', '🖐', '✊'], d: 25, steps: ['Одна рука — кулачок, другая — раскрыта.', 'Меняй: кулачок раскрывается, ладошка сжимается.', 'Сначала медленно, потом быстро!'] },
  cat: { n: 'Котик проснулся', f: ['🐱', '🙆', '🐱'], d: 25, steps: ['Потянись вверх высоко, как котик.', 'Покрути плечиками вперёд и назад.', 'Сделай глубокий вдох носиком и выдох ротиком.'] }
};
const NEURO = [
  { t: 'Зарядка для пальчиков', s: 'Колечко, кулак-ребро-ладонь', type: 'exercise', ex: ['ring', 'fist', 'lamp'], hint: 'Повторяй за Мишуткой вместе со взрослым. Таймер покажет, сколько ещё.' },
  { t: 'Найди пару', s: 'Память, 3 пары', type: 'memory', pairs: 3, set: ['🍓', '🍯', '🍄', '🌰', '🍎', '🥕'], hint: 'Открой две карточки. Если картинки одинаковые — пара твоя! Запоминай, где что лежит.' },
  { t: 'Две ладошки', s: 'Нажимаем двумя руками', type: 'bihand', rounds: 8, hint: 'Нажми на оба кружка одновременно: левой рукой — левый, правой — правый.' },
  { t: 'Огоньки', s: 'Повтори порядок', type: 'simon', max: 4, hint: 'Смотри, какие огоньки зажгутся, и нажми их в том же порядке.' },
  { t: 'Перекрёстная зарядка', s: 'Ухо-нос, лезгинка', type: 'exercise', ex: ['earnose', 'lezginka', 'cross'], hint: 'Эти упражнения учат руки работать по-разному. Ошибаться можно — это смешно и полезно!' },
  { t: 'Найди пару', s: 'Память, 4 пары', type: 'memory', pairs: 4, set: ['🐻', '🦊', '🐰', '🦔', '🐸', '🦉'], hint: 'Теперь карточек больше. Запоминай зверят!' },
  { t: 'Лови ягодки', s: 'Внимание и стоп-сигнал', type: 'whack', target: '🍓', other: ['🐝', '🍄'], goal: 10, speed: 1500, hint: 'Нажимай только на ягодки! Пчёлку и грибок не трогай.' },
  { t: 'Зеркало', s: 'Повтори отражение', type: 'mirror', rows: 4, half: 3, rounds: 3, hint: 'Справа — волшебное зеркало. Закрась клеточки так, как будто левая картинка отразилась.' },
  { t: 'Весёлая разминка', s: 'Зайчик-коза-вилка, совушка', type: 'exercise', ex: ['bunny', 'owl', 'mirror'], hint: 'Двигайся вместе с мамой или папой — так веселее!' },
  { t: 'Супер-память', s: 'Огоньки до 6 и пары', type: 'simon', max: 6, hint: 'Самое трудное испытание! Шепчи цвета про себя: «красный, синий…»' }
];

const READ = [
  { t: 'Поющие буквы', s: 'А, У, О', type: 'letters', intro: ['А', 'У', 'О'], pool: ['А', 'У', 'О'], extra: ['М', 'С'], hint: 'Гласные буквы поют! Послушай и найди нужную.' },
  { t: 'Ещё певуньи', s: 'Ы, И, Э', type: 'letters', intro: ['Ы', 'И', 'Э'], pool: ['Ы', 'И', 'Э', 'А', 'У', 'О'], extra: [], hint: 'Буква Ы — как толстячок с палочкой. Найди её!' },
  { t: 'Буква бежит к букве', s: 'МА, МО, ПА, ПУ', type: 'syll', intro: ['МА', 'МУ', 'ПА', 'ПО'], pool: ['МА', 'МО', 'МУ', 'МЫ', 'ПА', 'ПО', 'ПУ'], hint: 'Согласная дружит с гласной — они поют вместе в один слог!' },
  { t: 'Слоги с Л и Н', s: 'ЛА, ЛУ, НА, НО', type: 'syll', intro: ['ЛА', 'ЛУ', 'НА', 'НО'], pool: ['ЛА', 'ЛО', 'ЛУ', 'ЛЫ', 'НА', 'НО', 'НУ', 'НЫ'], hint: 'Читай плавно, без паузы между буквами: ла, лу, на, но!' },
  { t: 'Слоги с С, Т, К', s: 'СА, ТО, КУ', type: 'syll', intro: ['СА', 'ТУ', 'КО'], pool: ['СА', 'СО', 'СУ', 'ТА', 'ТО', 'ТУ', 'КА', 'КО', 'КУ'], hint: 'Соединяй буквы в один слог: са, то, ку!' },
  { t: 'Собери слово', s: 'Из двух слогов', type: 'build', words: [['МА', 'МА', '👩'], ['ЛУ', 'НА', '🌙'], ['РЫ', 'БА', '🐟'], ['СО', 'ВА', '🦉'], ['КО', 'ЗА', '🐐']], decoys: ['ПУ', 'НО', 'ТЫ', 'КИ', 'ЛО'], hint: 'Посмотри на картинку и собери слово из слогов по порядку.' },
  { t: 'Слово и картинка', s: 'КОТ, ДОМ, СОК', type: 'wordpic', items: [['КОТ', '🐱', ['🐶', '🐟']], ['ДОМ', '🏠', ['🌳', '🚗']], ['СОК', '🧃', ['🍞', '⚽']], ['ЛЕС', '🌲', ['🌊', '🏠']], ['МАК', '🌺', ['🍄', '🐝']], ['СЫР', '🧀', ['🍎', '🥕']]], hint: 'Прочитай слово по буквам и найди, что оно означает.' },
  { t: 'Первый звук', s: 'С какой буквы?', type: 'first', items: [['УТКА', '🦆', 'У', ['А', 'О']], ['МЯЧ', '⚽', 'М', ['Н', 'П']], ['ЛУНА', '🌙', 'Л', ['М', 'С']], ['СЛОН', '🐘', 'С', ['К', 'Т']], ['РЫБА', '🐟', 'Р', ['Л', 'Б']], ['ДОМ', '🏠', 'Д', ['Т', 'М']]], hint: 'Скажи слово медленно-медленно. Какой звук первый?' },
  { t: 'Длинные слова', s: 'Из трёх слогов', type: 'build', words: [['КО', 'РО', 'ВА', '🐄'], ['МА', 'ШИ', 'НА', '🚗'], ['СО', 'БА', 'КА', '🐕'], ['РА', 'КЕ', 'ТА', '🚀'], ['БА', 'НА', 'НЫ', '🍌']], decoys: ['ЛУ', 'ПО', 'ДЫ', 'МИ', 'ТО'], hint: 'Длинное слово — как поезд из вагончиков-слогов.' },
  { t: 'Читаем фразы', s: 'Первые предложения', type: 'wordpic', small: true, items: [['КОТ СПИТ', '😴🐱', ['🏃🐱', '🍽️🐱']], ['МАМА И Я', '👩👧', ['🐻🦊', '🚗🏠']], ['РЫБА В ВОДЕ', '🐟🌊', ['🐟🍳', '🐦🌳']], ['ДОМ И ЛЕС', '🏠🌲', ['🌊⛵', '🍎🍐']], ['ЛУНА НА НЕБЕ', '🌙✨', ['☀️🌻', '🌧️☂️']]], hint: 'Прочитай слова по слогам и найди подходящую картинку.' },
  { t: 'Новые слоги', s: 'РА, ВА, БА, ДА, ША', type: 'syll', intro: ['РА', 'ВА', 'БА', 'ША'], pool: ['РА', 'РО', 'РУ', 'ВА', 'ВО', 'БА', 'БУ', 'ДА', 'ДО', 'ША', 'ШУ'], hint: 'Новые согласные дружат с гласными. Слушай и находи нужный слог!' },
  { t: 'Новые слова', s: 'ШУБА, ВОДА, ГОРА', type: 'build', words: [['ШУ', 'БА', '🧥'], ['ВО', 'ДА', '💧'], ['ГО', 'РА', '⛰️'], ['РО', 'ЗА', '🌹'], ['ДО', 'РО', 'ГА', '🛣️']], decoys: ['ША', 'БУ', 'ВА', 'ДО', 'РА'], hint: 'Собери новые слова из слогов по порядку!' }
];

const PUZZ = [
  { t: 'Пазл: Колобок', s: '4 кусочка', type: 'jigsaw', r: 2, c: 2, ghost: .35, sc: { sky: 'day', chars: [['kolobok', 120, 170, 170]] }, hint: 'Перетащи кусочки на место. Бледная картинка подскажет, куда.' },
  { t: 'Что дальше?', s: 'Простые узоры', type: 'pattern', tasks: [['🔴🔵🔴🔵🔴', '🔵', ['🔴', '🟢']], ['🍎🍐🍎🍐🍎', '🍐', ['🍌', '🍎']], ['⭐⭐🌙⭐⭐', '🌙', ['⭐', '☀️']], ['🐻🦊🐻🦊🐻', '🦊', ['🐰', '🐻']], ['🟡🟡🟢🟡🟡', '🟢', ['🟡', '🔴']]], hint: 'Посмотри, как повторяются картинки. Что будет на месте вопроса?' },
  { t: 'Чья тень?', s: 'Узнай по силуэту', type: 'shadow', tasks: [['🐘', ['🐭', '🐟']], ['🦒', ['🐷', '🐔']], ['🚲', ['🚗', '⛵']], ['🍐', ['🍌', '🍇']], ['🦋', ['🐌', '🐢']]], hint: 'Сравни очертания: ушки, хвостик, ножки.' },
  { t: 'Пазл: Мишутка', s: '6 кусочков', type: 'jigsaw', r: 2, c: 3, ghost: .25, sc: { sky: 'dusk', chars: [['bear', 140, 160, 180], ['hedgehog', 40, 270, 90]] }, hint: 'Начни с уголков — их легче найти.' },
  { t: 'Что лишнее?', s: 'Найди непохожее', type: 'odd', tasks: [[['🍎', '🍐', '🍌'], '🚗', 'Яблоко, груша и банан — фрукты, а машина нет.'], [['🐶', '🐱', '🐰'], '🌷', 'Это звери, а цветок — растение.'], [['🚗', '🚌', '🚲'], '🍓', 'Это транспорт, а ягодка — нет.'], [['☀️', '⭐', '🌙'], '🍪', 'Всё это на небе, а печенье на тарелке.'], [['👟', '🧦', '🥾'], '🎩', 'Это надевают на ноги, а шляпу — на голову.']], hint: 'Три картинки дружат между собой, а одна — нет. Какая?' },
  { t: 'Лабиринт', s: 'Лисичка ищет Колобка', type: 'maze', n: 5, hint: 'Веди Лисичку пальчиком по дорожкам к Колобку. Через стенки ходить нельзя.' },
  { t: 'Пазл: Ночной лес', s: '9 кусочков', type: 'jigsaw', r: 3, c: 3, ghost: .18, sc: { sky: 'night', chars: [['owl', 130, 150, 150], ['bunny', 250, 250, 110]] }, hint: 'Ищи кусочки по цвету: тёмное небо вверху, трава внизу.' },
  { t: 'Хитрые узоры', s: 'Сложные закономерности', type: 'pattern', tasks: [['🔺🟦🟡🔺🟦', '🟡', ['🔺', '🟦']], ['🍓🍓🍋🍋🍓🍓', '🍋', ['🍓', '🍏']], ['🐣🐥🐔🐣🐥', '🐔', ['🐣', '🦆']], ['1️⃣2️⃣3️⃣1️⃣2️⃣', '3️⃣', ['1️⃣', '4️⃣']], ['🌑🌓🌕🌑🌓', '🌕', ['🌑', '🌗']]], hint: 'Здесь узор из трёх шагов. Найди, где он начинается снова.' },
  { t: 'Пазл: Весна', s: '12 кусочков', type: 'jigsaw', r: 3, c: 4, ghost: .12, sc: { sky: 'spring', chars: [['fox', 60, 180, 140], ['kolobok', 220, 210, 120]] }, hint: 'Самый большой пазл! Собирай по частям: сначала края.' },
  { t: 'Большой лабиринт', s: 'Для самых смелых', type: 'maze', n: 7, hint: 'Если зашёл в тупик — вернись назад и попробуй другую дорожку.' }
];

const MATH = [
  { t: 'Цифры от 1 до 5', s: 'Знакомство с цифрами', type: 'numintro', nums: [1, 2, 3, 4, 5], hint: 'Познакомься с цифрами от одного до пяти, а потом найди каждую!' },
  { t: 'Цифры от 6 до 10', s: 'Учим дальше', type: 'numintro', nums: [6, 7, 8, 9, 10], hint: 'Теперь цифры побольше — от шести до десяти!' },
  { t: 'Посчитай до 5', s: 'Сколько на картинке?', type: 'count', min: 1, max: 5, rounds: 5, hint: 'Посчитай картинки по порядку и нажми нужную цифру.' },
  { t: 'Посчитай до 10', s: 'Считаем по рядам', type: 'count', min: 5, max: 10, rounds: 5, hint: 'В верхнем ряду 5 штук — считай дальше от пяти!' },
  { t: 'Больше или меньше?', s: 'Сравниваем группы', type: 'compare', max: 6, rounds: 5, hint: 'Где картинок больше? Помни: клювик знака смотрит на меньшее число.' },
  { t: 'Соседи числа', s: 'Какая цифра пропала?', type: 'neighbors', max: 10, rounds: 5, hint: 'Посчитай по порядку — какое число стоит на месте вопроса?' },
  { t: 'Сложение до 5', s: 'Складываем вместе', type: 'mathops', op: '+', maxSum: 5, rounds: 5, hint: 'Посчитай, сколько всего станет, если сложить обе кучки.' },
  { t: 'Вычитание до 5', s: 'Сколько осталось?', type: 'mathops', op: '-', maxNum: 5, rounds: 5, hint: 'Зачёркнутые картинки убрали. Посчитай, сколько осталось!' },
  { t: 'Состав числа', s: 'Сколько не хватает?', type: 'compose', targets: [4, 5, 5, 6, 8], hint: 'Посмотри, сколько пустых клеточек осталось заполнить до нужного числа.' },
  { t: 'Задачки от Ёжика', s: 'Счёт до 10', type: 'mathops', op: 'mix', maxSum: 10, maxNum: 10, rounds: 6, hint: 'Внимательно смотри на знак: плюс — прибавляем, минус — убираем!' }
];

const LESSONS = { motor: MOTOR.map(l => Object.assign({ type: 'trace' }, l)), neuro: NEURO, read: READ, puzzle: PUZZ, math: MATH };

/* ---------- navigation ---------- */
let cleanup = null;
let historyGuardPushed = false;
function go(fn, ...a) {
  if (cleanup) { try { cleanup(); } catch (e) {} cleanup = null; }
  stopSpeech();
  if (!window.AndroidApp && fn !== home && !historyGuardPushed && window.history && typeof history.pushState === 'function') {
    try { history.pushState({ kbGuard: true }, ''); historyGuardPushed = true; } catch (e) {}
  }
  currentScreenFn = fn;
  app.innerHTML = '';
  fn(...a);
}
if (!window.AndroidApp) {
  window.addEventListener('popstate', () => {
    historyGuardPushed = false;
    if ($('#restScreen')) {
      try { history.pushState({ kbGuard: true }, ''); historyGuardPushed = true; } catch (e) {}
      return;
    }
    if (typeof window.appBack === 'function') window.appBack();
  });
}
const secById = id => ALL_SECTIONS.find(s => s.id === id) || SECTIONS[0];
const TRAIL_LEN = 8;
const starsOf = (sid, i, mode = 'autogen', p = curProfile()) => {
  if (!p) return 0;
  const map = mode === 'autogen' ? p.genProgress : p.progress;
  return (map && map[sid + i]) || 0;
};
const doneCount = (sid, mode = 'autogen', p = curProfile()) => {
  if (mode === 'autogen') return Object.keys((p && p.genProgress) || {}).filter(k => k.startsWith(sid) && p.genProgress[k] > 0).length;
  return (LESSONS[sid] || []).filter((_, i) => starsOf(sid, i, 'hybrid', p) > 0).length;
};
const totalStars = (p = curProfile()) => {
  if (!p) return 0;
  const a = Object.values(p.progress || {}).reduce((s, v) => s + v, 0);
  const b = Object.values(p.genProgress || {}).reduce((s, v) => s + v, 0);
  return (Number(p.bankedStars) || 0) + a + b;
};
const starStr = n => [0, 1, 2].map(i => `<span class="${i < n ? 'on' : ''}">★</span>`).join('');
const profileTitleName = raw => {
  const s = (raw || '').trim().slice(0, 12);
  return s ? s[0].toUpperCase() + s.slice(1).toLowerCase() : '';
};

/* ---------- HOME ---------- */
function home() {
  const p = curProfile();
  if (!p) return go(profileEditorScreen, { firstRun: true });
  setHero('kolobok');
  if (window.KBModules) KBModules.ensureProfileModules(p);
  const hi = `Привет, ${esc(p.name)}!`;
  const dockItems = [];
  if (window.KBDrawing) {
    const dc = KBDrawing.countDrawings(p, store);
    dockItems.push(`<button type="button" class="mod-btn mod-draw" data-mod="draw"><span>🎨</span><div><b>Мастерская</b><small>${dc > 0 ? `${dc} ${ruPlural(dc, 'рисунок', 'рисунка', 'рисунков')}` : 'Рисуй сам'}</small></div></button>`);
    dockItems.push(`<button type="button" class="mod-btn mod-color" data-mod="color"><span>🖍️</span><div><b>Раскраски</b><small>${KBDrawing.COLORING_PAGES.length} ${ruPlural(KBDrawing.COLORING_PAGES.length, 'картинка', 'картинки', 'картинок')}</small></div></button>`);
  }
  if (window.KBModules) {
    if (settings.featRocket) {
      const f = Math.max(0, (p.rocket && p.rocket.fuel) || 0);
      dockItems.push(`<button type="button" class="mod-btn mod-rocket" data-mod="rocket"><span>🚀</span><div><b>Космодром</b><small>⚡ ${f} топлива</small></div></button>`);
    }
    if (settings.featDaily) {
      const dp = KBModules.getDailyPlan(p);
      dockItems.push(`<button type="button" class="mod-btn mod-daily" data-mod="daily"><span>🗺️</span><div><b>Миссия дня</b><small>${dp.completedToday ? '✅ готово' : `${dp.doneSteps.length}/3 шагов`}</small></div></button>`);
    }
    if (settings.featStickers) {
      const cnt = (p.stickers && p.stickers.unlocked ? p.stickers.unlocked.length : 0);
      dockItems.push(`<button type="button" class="mod-btn mod-stickers" data-mod="stickers"><span>✨</span><div><b>Наклейки</b><small>${cnt}/${KBModules.STICKERS.length}</small></div></button>`);
    }
    if (settings.featOutfits) {
      dockItems.push(`<button type="button" class="mod-btn mod-wardrobe" data-mod="wardrobe"><span>🎩</span><div><b>Гардероб</b><small>Наряды</small></div></button>`);
    }
  }
  const dockHtml = dockItems.length ? `<div class="mod-dock${dockItems.length === 1 ? ' single' : ''}">${dockItems.join('')}</div>` : '';
  const el = h(`<div class="screen"><div class="top">
    <button class="prof-chip" id="profBtn" aria-label="Сменить игрока">${chEl(p.avatar, 'prof-av', p.outfit)}<span><b>${esc(p.name)}</b><small>${CH[p.avatar].name}</small></span></button>
    <div style="flex:1"></div>
    <div class="top-acts">
      <button type="button" class="icon-btn sm-bar ${settings.music ? 'music-on' : ''}" id="musicBtn" aria-label="Фоновая музыка" title="Фоновая музыка">${settings.music ? IC.music : IC.musicOff}</button>
      <div class="pill"><span class="st">★</span>${totalStars(p)}</div>
    </div>
  </div>
  <div class="scroll">
    <div class="hero">${chEl('kolobok')}<div class="bubble"><b>${hi}</b>Я Колобок. Мои друзья ждут тебя! Выбери, во что поиграем.</div></div>
    ${dockHtml}
    <div class="sections">${activeSections().map(s => `<button class="sec-card" data-s="${s.id}" style="--c:${s.color};--cd:${s.dark};--fg:${s.fg}"><h2>${s.name}</h2><p>${s.desc}</p><div class="cnt">${doneCount(s.id, 'autogen', p)} из ${TRAIL_LEN}</div><div class="bar"><i style="width:${Math.round(doneCount(s.id, 'autogen', p) / TRAIL_LEN * 100)}%"></i></div>${chEl(s.guide)}</button>`).join('')}</div>
    <button class="parents-link hold" id="par"><span class="fillbar"></span>${IC.parent}<div><b>Для взрослых</b><small>Удерживайте 2 секунды: профили, прогноз возраста и настройки</small></div></button>
    ${verFoot()}
  </div></div>`);
  app.appendChild(el);
  $('#musicBtn', el).onclick = e => {
    settings.music = !settings.music;
    saveSettings();
    e.currentTarget.classList.toggle('music-on', settings.music);
    e.currentTarget.innerHTML = settings.music ? IC.music : IC.musicOff;
    if (window.KBMusic) { KBMusic.unlock(); KBMusic.setEnabled(settings.music); }
    sfx.tap();
  };
  $('#profBtn', el).onclick = () => { sfx.tap(); go(profilePickerScreen); };
  el.querySelectorAll('.mod-btn').forEach(b => b.onclick = () => {
    sfx.tap();
    const m = b.dataset.mod;
    if (m === 'draw') go(() => KBDrawing.openStudio(drawingCtx(() => go(home)), { tab: 'draw' }));
    else if (m === 'color') go(() => KBDrawing.openStudio(drawingCtx(() => go(home)), { tab: 'color' }));
    else if (m === 'rocket') go(KBModules.openRocketScreen);
    else if (m === 'daily') go(KBModules.openDailyScreen);
    else if (m === 'stickers') go(KBModules.openStickerScreen);
    else if (m === 'wardrobe') go(KBModules.openWardrobeScreen);
  });
  el.querySelectorAll('.sec-card').forEach(b => b.onclick = () => { sfx.tap(); go(sectionScreen, b.dataset.s); });
  holdButton($('#par', el), 2000, () => go(parents));
  const greetT = setTimeout(() => speak(`Привет, ${p.name}! Я Колобок. Выбери, во что поиграем.`), 400);
  cleanup = () => clearTimeout(greetT);
}

/* ---------- PROFILES ---------- */
function profilePickerScreen(editMode = false) {
  setHero('kolobok');
  const active = curProfile();
  const cards = profiles.map(p => {
    const on = active && p.id === active.id;
    if (editMode) {
      return `<div class="prof-card editing ${on ? 'on' : ''}">
        ${on ? '<span class="prof-cur">Сейчас</span>' : ''}
        ${chEl(p.avatar, 'prof-big-av')}
        <b>${esc(p.name)}</b>
        <small>${CH[p.avatar].name}</small>
        <div class="prof-card-acts">
          <button type="button" class="icon-btn sm" data-ed="${esc(p.id)}" aria-label="Изменить">✎</button>
          <button type="button" class="icon-btn sm del" data-del="${esc(p.id)}" aria-label="Удалить">✕</button>
        </div>
      </div>`;
    }
    return `<button class="prof-card ${on ? 'on' : ''}" data-id="${esc(p.id)}">
      ${on ? '<span class="prof-cur">Сейчас</span>' : ''}
      ${chEl(p.avatar, 'prof-big-av')}
      <b>${esc(p.name)}</b>
      <small>${CH[p.avatar].name}</small>
      <span class="prof-st">★ ${totalStars(p)}</span>
    </button>`;
  }).join('');
  const el = h(`<div class="screen"><div class="top">
    ${profiles.length ? `<button class="icon-btn" id="bk" aria-label="Назад">${IC.back}</button>` : ''}
    <h1>Кто сегодня играет?<small>${editMode ? 'Измени или удали профиль (✕ дважды)' : 'Выбери свой профиль или создай новый'}</small></h1>
    ${profiles.length ? `<button type="button" class="skip-btn ${editMode ? 'on' : ''}" id="manageProf">${editMode ? 'Готово' : '✎ Изменить'}</button>` : ''}
  </div>
  <div class="scroll">
    <div class="prof-grid">${cards}<button class="prof-card prof-add" id="addProf"><span class="plus">＋</span><b>Новый игрок</b><small>Ввести имя</small></button></div>
    ${verFoot()}
  </div></div>`);
  app.appendChild(el);
  if ($('#bk', el)) $('#bk', el).onclick = () => go(home);
  if ($('#manageProf', el)) $('#manageProf', el).onclick = () => { sfx.tap(); go(profilePickerScreen, !editMode); };
  el.querySelectorAll('.prof-card[data-id]').forEach(b => b.onclick = () => {
    activeProfileId = b.dataset.id;
    const p = curProfile();
    if (p) p.stats.sessions++;
    saveProfiles();
    sfx.ok();
    go(home);
  });
  el.querySelectorAll('[data-ed]').forEach(b => b.onclick = () => {
    const target = profiles.find(pr => pr.id === b.dataset.ed);
    if (target) { sfx.tap(); go(profileEditorScreen, { profile: target, onDone: () => go(profilePickerScreen, true) }); }
  });
  el.querySelectorAll('[data-del]').forEach(b => {
    let armedDel = false;
    b.onclick = () => {
      if (!armedDel) { armedDel = true; b.textContent = '?'; b.classList.add('armed'); return; }
      const hasMore = deleteProfileById(b.dataset.del);
      sfx.tap();
      if (hasMore) go(profilePickerScreen, true);
      else go(profileEditorScreen, { firstRun: true });
    };
  });
  $('#addProf', el).onclick = () => { sfx.tap(); go(profileEditorScreen, { fromPicker: true }); };
  let greetT = null;
  if (!editMode) greetT = setTimeout(() => speak('Кто сегодня играет? Выбери себя или нажми плюсик!'), 300);
  cleanup = () => { if (greetT) clearTimeout(greetT); };
}

function profileEditorScreen(opts = {}) {
  const editing = opts.profile || null;
  const firstRun = !!opts.firstRun;
  let name = editing ? editing.name : '';
  let avatar = editing ? editing.avatar : 'kolobok';
  setHero(avatar);

  const kbHtml = KBEngine.KB_ROWS.map(row => `<div class="kb-row">${row.map(ch => {
    const cls = KBEngine.VOWELS.has(ch) ? 'vowel' : KBEngine.SIGNS.has(ch) ? 'sign' : 'cons';
    return `<button type="button" class="kb-key ${cls}" data-ch="${ch}">${ch}</button>`;
  }).join('')}</div>`).join('');

  const avKeys = Object.keys(CH);
  const el = h(`<div class="screen"><div class="top">
    ${firstRun ? '' : `<button class="icon-btn" id="bk" aria-label="Назад">${IC.back}</button>`}
    <h1>${editing ? 'Изменить профиль' : 'Как тебя зовут?'}<small>${editing ? 'Настройки игрока' : 'Нажимай буквы — Колобок их озвучит!'}</small></h1>
    ${firstRun ? '<button class="skip-btn" id="skip">Пропустить →</button>' : ''}
  </div>
  <div class="scroll prof-edit-scroll">
    <div class="name-box">
      <div class="name-preview">
        <div id="edAvWrap">${chEl(avatar, 'name-av')}</div>
        <div class="name-val" id="nameVal"></div>
      </div>
      <div class="name-acts">
        <button type="button" class="icon-btn" id="sayName" aria-label="Послушать имя" style="color:var(--read)">${IC.sound}</button>
        <button type="button" class="icon-btn" id="delCh" aria-label="Стереть букву">⌫</button>
      </div>
    </div>

    <div class="kids-kb" id="kb">${kbHtml}</div>

    <div class="ed-sec-title">Выбери своего героя</div>
    <div class="av-grid">${avKeys.map(k => `<button type="button" class="av-btn ${k === avatar ? 'on' : ''}" data-av="${k}" aria-label="${CH[k].name}">${chEl(k)}<small>${CH[k].name}</small></button>`).join('')}</div>

    <div class="ed-submit">
      <button type="button" class="big-btn" id="saveProf" style="--c:var(--ok);--cd:var(--ok-d);--fg:#fff">${editing ? 'Сохранить' : 'Поехали играть! 🚀'}</button>
      ${editing ? '<button type="button" class="big-btn danger-ghost" id="delProf">🗑 Удалить профиль</button>' : ''}
    </div>
    ${verFoot()}
  </div></div>`);
  app.appendChild(el);

  const nameVal = $('#nameVal', el);
  const avWrap = $('#edAvWrap', el);
  const renderName = () => {
    const shown = profileTitleName(name);
    if (shown) { nameVal.textContent = shown; nameVal.classList.remove('empty'); }
    else { nameVal.textContent = 'Нажми буквы ниже…'; nameVal.classList.add('empty'); }
  };
  renderName();

  const addChar = ch => {
    const up = ch.toUpperCase();
    if (!KBEngine.KB_SOUND[up] || name.length >= 12) return;
    name += up;
    sfx.tap();
    renderName();
    speak(KBEngine.KB_SOUND[up], RATE.syl);
  };
  const delChar = () => {
    if (!name.length) return;
    name = name.slice(0, -1);
    sfx.tap();
    renderName();
  };

  el.querySelectorAll('.kb-key').forEach(b => b.onclick = () => addChar(b.dataset.ch));
  $('#delCh', el).onclick = delChar;
  $('#sayName', el).onclick = () => {
    const n = profileTitleName(name);
    speak(n ? `Привет, ${n}!` : 'Нажми на буквы, чтобы написать своё имя!');
  };
  el.querySelectorAll('.av-btn').forEach(b => b.onclick = () => {
    avatar = b.dataset.av;
    el.querySelectorAll('.av-btn').forEach(x => x.classList.toggle('on', x === b));
    avWrap.innerHTML = chEl(avatar, 'name-av');
    setHero(avatar);
    sfx.tap();
    speak(`Я ${CH[avatar].name}!`);
  });

  const finish = useDefault => {
    const finalName = useDefault ? 'Друг' : (profileTitleName(name) || 'Друг');
    if (editing) {
      editing.name = finalName;
      editing.avatar = avatar;
      saveProfiles();
      sfx.ok();
      if (opts.onDone) opts.onDone(); else go(parents);
      return;
    }
    const p = makeProfile(finalName, avatar);
    p.stats.sessions = 1;
    profiles.push(p);
    activeProfileId = p.id;
    saveProfiles();
    sfx.win();
    if (opts.onDone) opts.onDone(); else go(home);
  };
  $('#saveProf', el).onclick = () => finish(false);
  if ($('#delProf', el)) {
    let armedDel = false;
    $('#delProf', el).onclick = e => {
      if (!armedDel) {
        armedDel = true;
        e.currentTarget.textContent = `Точно удалить «${editing.name}»?`;
        e.currentTarget.classList.add('armed');
        return;
      }
      const hasMore = deleteProfileById(editing.id);
      sfx.tap();
      if (!hasMore) go(profileEditorScreen, { firstRun: true });
      else if (opts.onDone) opts.onDone();
      else go(home);
    };
  }
  if ($('#skip', el)) $('#skip', el).onclick = () => { sfx.tap(); finish(true); };
  if ($('#bk', el)) $('#bk', el).onclick = () => {
    if (opts.onDone) opts.onDone();
    else if (opts.fromPicker) go(profilePickerScreen);
    else go(home);
  };

  // Поддержка физической клавиатуры на ПК
  const onKey = e => {
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    if (e.key === 'Backspace') { e.preventDefault(); delChar(); return; }
    if (e.key === 'Enter') { e.preventDefault(); finish(false); return; }
    if (e.key && e.key.length === 1) {
      const up = e.key.toUpperCase();
      if (KBEngine.KB_SOUND[up]) { e.preventDefault(); addChar(up); }
    }
  };
  window.addEventListener('keydown', onKey);
  const greetT = setTimeout(() => speak(editing ? 'Можно поменять имя или героя.' : 'Привет! Я Колобок. Как тебя зовут? Нажимай буквы!'), 350);
  cleanup = () => { clearTimeout(greetT); window.removeEventListener('keydown', onKey); };
}

function holdButton(btn, ms, cb) {
  let t, start, raf; const bar = btn.querySelector('.fillbar');
  const stop = () => { clearTimeout(t); cancelAnimationFrame(raf); if (bar) bar.style.width = '0'; };
  btn.addEventListener('pointerdown', e => { start = Date.now(); t = setTimeout(() => { stop(); cb(); }, ms); const step = () => { if (bar) bar.style.width = Math.min(100, (Date.now() - start) / ms * 100) + '%'; raf = requestAnimationFrame(step); }; step(); });
  ['pointerup', 'pointerleave', 'pointercancel'].forEach(ev => btn.addEventListener(ev, stop));
  btn.addEventListener('contextmenu', e => e.preventDefault());
}

/* ---------- SECTION (адаптивная авто-тропинка уровней, Режим Б) ---------- */
const TRAIL_DECOS = {
  motor: ['🥕', '🌼', '🍀', '🦋'],
  neuro: ['🍓', '🍯', '🌲', '⭐'],
  read: ['📚', '✨', '🌙', '🔔'],
  puzzle: ['🧩', '🍄', '🌻', '🎈'],
  math: ['🍎', '🍄', '🌰', '✨']
};
function sectionScreen(sid) {
  const p = curProfile();
  if (!p) return go(profileEditorScreen, { firstRun: true });
  setHero(secById(sid).guide);
  const s = secById(sid);
  trackEvent('section-' + sid, 'Раздел: ' + s.name);
  const mode = 'autogen';
  const genList = KBEngine.generateTrail(sid, p);
  const ls = genList;
  const skillVal = KBEngine.getSkill(p, sid);
  const curLvl = KBEngine.levelOf(skillVal);

  const done = ls.filter((_, i) => starsOf(sid, i, mode, p) > 0).length;
  const secStars = ls.reduce((sum, _, i) => sum + starsOf(sid, i, mode, p), 0);
  const next = ls.findIndex((_, i) => !starsOf(sid, i, 'autogen', p));
  const allDone = next === -1;
  const decos = TRAIL_DECOS[sid] || ['⭐', '🌼', '✨', '🍀'];

  const rowsHtml = ls.map((l, i) => {
    const st = starsOf(sid, i, mode, p);
    const state = i === next ? 'next' : st > 0 ? 'done' : 'todo';
    const side = i % 2 === 0 ? 'left' : 'right';
    const shift = (i % 4 === 1 || i % 4 === 2) ? 'shift' : '';
    const deco = i % 2 === 1 ? `<span class="t-deco" aria-hidden="true">${decos[Math.floor(i / 2) % decos.length]}</span>` : '';
    const lLvl = l._level || KBEngine.levelOf(l._diff || skillVal);
    return `<div class="t-row ${side} ${shift} ${state}">
      ${deco}
      <button class="t-hit ${state}" data-i="${i}">
        <span class="t-stone-wrap">
          ${state === 'next' ? '<span class="t-badge">ИГРАТЬ</span>' : ''}
          <span class="t-stone ${state}"><span class="t-num">${i + 1}</span>${state === 'done' ? '<span class="t-check" aria-hidden="true">✓</span>' : ''}</span>
          <span class="t-stars">${starStr(st)}</span>
        </span>
        <span class="t-card ${state}">
          <span class="t-info">
            <span class="t-meta"><span class="t-age ${lLvl === curLvl ? 'match' : ''}">Ур. ${lLvl}</span></span>
            <b>${l.t}</b>
            <small>${l.s}</small>
          </span>
          ${state === 'next' ? chEl(s.guide, 't-mascot') : ''}
        </span>
      </button>
    </div>`;
  }).join('');

  const readToolsHtml = (sid === 'read' && window.KBReading)
    ? `<button type="button" class="read-chip" id="openLMap">🔤 Карта букв (${KBReading.masteredCount(p)}/33)</button><button type="button" class="read-chip" id="openShelf">📖 Книги (${KBReading.booksDoneCount(p)}/${KBReading.BOOKS.length})</button>`
    : '';
  const modeSubHtml = `<div class="mode-sub">
      <span class="lvl-pill">Твой уровень: <b>${curLvl} из 6</b></span>
      <div class="read-tools">${readToolsHtml}<button type="button" class="action-chip" id="regenBtn">🎲 Новые задания</button></div>
    </div>`;

  const finishHtml = `<div class="t-finish ${allDone ? 'done' : ''}">
    <div class="t-finish-stone">${allDone ? '🏆' : '🏁'}</div>
    <div class="t-finish-txt">${allDone ? 'Маршрут пройден! Молодец!' : 'Финиш маршрута'}</div>
    ${allDone ? '<button type="button" class="big-btn" id="newRouteBtn" style="margin-top:6px">Новый маршрут! 🎲</button>' : ''}
  </div>`;

  const el = h(`<div class="screen" style="--c:${s.color};--cd:${s.dark};--cl:${s.light};--fg:${s.fg}">
    <div class="top">
      <button class="icon-btn" id="bk" aria-label="Назад">${IC.back}</button>
      <h1>${s.name}<small>${done} из ${ls.length} заданий</small></h1>
      <div class="pill"><span class="st">★</span>${secStars}/${ls.length * 3}</div>
    </div>
    <div class="scroll">
      <div class="sec-head">${chEl(s.guide)}<div><p><b>${CH[s.guide].name}:</b> ${s.desc}</p><div class="skills">${s.skills.map(k => `<span>${k}</span>`).join('')}</div></div></div>
      ${modeSubHtml}
      <div class="trail" id="trail">
        <svg class="trail-svg" aria-hidden="true"></svg>
        ${rowsHtml}
        ${finishHtml}
      </div>
      ${verFoot()}
    </div>
  </div>`);
  app.appendChild(el);
  const trail = $('#trail', el);
  const svg = $('.trail-svg', trail);
  let alive = true;
  function drawTrail() {
    if (!alive) return;
    const tr = trail.getBoundingClientRect();
    const W = Math.round(tr.width), H = Math.round(tr.height);
    if (!W || !H) return;
    const stones = [...trail.querySelectorAll('.t-stone, .t-finish-stone')];
    if (stones.length < 2) return;
    const pts = stones.map(st => {
      const r = st.getBoundingClientRect();
      return [r.left - tr.left + r.width / 2, r.top - tr.top + r.height / 2];
    });
    const segs = [];
    for (let k = 0; k < pts.length - 1; k++) {
      const [x0, y0] = pts[k], [x1, y1] = pts[k + 1];
      const midY = (y0 + y1) / 2;
      segs.push(`M ${x0.toFixed(1)} ${y0.toFixed(1)} C ${x0.toFixed(1)} ${midY.toFixed(1)}, ${x1.toFixed(1)} ${midY.toFixed(1)}, ${x1.toFixed(1)} ${y1.toFixed(1)}`);
    }
    const fullD = segs.join(' ');
    const doneD = segs.filter((_, k) => k < ls.length && starsOf(sid, k, mode, p) > 0).join(' ');
    svg.setAttribute('viewBox', `0 0 ${W} ${H}`);
    svg.setAttribute('width', W);
    svg.setAttribute('height', H);
    svg.innerHTML =
      `<path d="${fullD}" stroke="#CFDDF5" stroke-width="24" stroke-linecap="round" fill="none"/>` +
      `<path d="${fullD}" stroke="#E7F0FF" stroke-width="18" stroke-linecap="round" fill="none"/>` +
      `<path d="${fullD}" stroke="#FFFFFF" stroke-width="4" stroke-dasharray="10 12" stroke-linecap="round" fill="none"/>` +
      (doneD ? `<path d="${doneD}" stroke="${s.hex}" stroke-width="16" stroke-linecap="round" fill="none" opacity="0.92"/>` +
        `<path d="${doneD}" stroke="rgba(255,255,255,0.75)" stroke-width="3.5" stroke-dasharray="9 12" stroke-linecap="round" fill="none"/>` : '');
  }
  requestAnimationFrame(drawTrail);
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(drawTrail);
  const ro = typeof ResizeObserver === 'function' ? new ResizeObserver(drawTrail) : null;
  if (ro) ro.observe(trail);
  window.addEventListener('resize', drawTrail);
  let scrollT = null;
  if (next >= 3) {
    scrollT = setTimeout(() => {
      if (!alive) return;
      const cur = $('.t-row.next', trail);
      if (cur && cur.scrollIntoView) cur.scrollIntoView({ block: 'center', behavior: 'smooth' });
    }, 120);
  }
  let greetT = null;
  cleanup = () => {
    alive = false;
    if (scrollT) clearTimeout(scrollT);
    if (greetT) clearTimeout(greetT);
    if (ro) ro.disconnect();
    window.removeEventListener('resize', drawTrail);
  };
  $('#bk', el).onclick = () => go(home);
  if ($('#openLMap', el)) {
    $('#openLMap', el).onclick = () => {
      sfx.tap();
      go(() => KBReading.openLetterMap({ app, h, $, IC, go, backScreen: () => sectionScreen('read'), verFoot, speak, sfx, RATE, curProfile, setHero }));
    };
  }
  if ($('#openShelf', el)) {
    $('#openShelf', el).onclick = () => {
      sfx.tap();
      go(() => KBReading.openBookshelf({ app, h, $, IC, go, backScreen: () => sectionScreen('read'), verFoot, speak, sfx, RATE, settings, curProfile, saveProfiles, setHero, starStr, renderPic }));
    };
  }
  const regen = () => {
    let earned = 0;
    Object.keys(p.genProgress).forEach(k => {
      if (k.startsWith(sid)) {
        earned += Number(p.genProgress[k]) || 0;
        delete p.genProgress[k];
      }
    });
    p.bankedStars = (Number(p.bankedStars) || 0) + earned;
    p.genSeed[sid] = ((p.genSeed[sid] || 1) + 1);
    if (p.genSteps && typeof p.genSteps === 'object') delete p.genSteps[sid];
    if (p.genTrailSkill && typeof p.genTrailSkill === 'object') delete p.genTrailSkill[sid];
    saveProfiles();
    sfx.ok();
    go(sectionScreen, sid);
  };
  if ($('#regenBtn', el)) $('#regenBtn', el).onclick = regen;
  if ($('#newRouteBtn', el)) $('#newRouteBtn', el).onclick = regen;
  el.querySelectorAll('.t-hit').forEach(b => b.onclick = () => {
    sfx.tap();
    go(lesson, sid, +b.dataset.i, { mode, customList: genList });
  });
  greetT = setTimeout(() => speak(CH[s.guide].name + ' приветствует тебя! ' + s.desc), 300);
}

/* ---------- REST (screen-time limit) ---------- */
function needRest() {
  return settings.limit > 0 && Date.now() > (sessionTimer.unlockedUntil || 0) && sessionTimer.sec >= settings.limit * 60;
}
function restScreen(after) {
  currentScreenFn = restScreen;
  setHero('kolobok');
  if (!sessionTimer.restSince) {
    sessionTimer.restSince = Date.now();
    saveSessionTimer();
  }
  restAutoResume = () => {
    if (typeof after === 'function') after();
    else go(home);
  };
  cleanup = () => { restAutoResume = null; };
  const mins = Math.max(1, Math.round(sessionTimer.sec / 60));
  const addMin = settings.limit > 0 ? settings.limit : 10;
  const cdInit = fmtSess(Math.ceil(restRemainingMs() / 1000));
  const el = h(`<div class="screen" id="restScreen"><div class="scroll" style="display:flex;align-items:center;justify-content:center"><div class="modal" style="margin-top:60px">${chEl('kolobok')}<h2>Пора отдохнуть</h2><p>Ты отлично позанимался (${mins} ${ruPlural(mins, 'минуту', 'минуты', 'минут')})! Глазкам нужен отдых. Давай сделаем зарядку «Котик проснулся»: потянись, покрути плечиками и посмотри в окно.</p><div class="rest-cd" id="restCountdown">⏳ До новой игры: ${cdInit}</div><div class="row"><button class="big-btn hold" id="un" style="--c:#5C6B8A;--cd:#3E4A63;--fg:#fff"><span class="fillbar"></span>Взрослый: ещё +${addMin} мин (держать 3 с)</button></div></div></div></div>`);
  app.appendChild(el);
  speak('Ты отлично позанимался! Пора отдохнуть. Потянись, как котик, и посмотри в окно.');
  holdButton($('#un', el), 3000, () => {
    resetSessionTimer();
    if (typeof after === 'function') after();
    else go(home);
  });
}

/* ---------- LESSON SHELL ---------- */
function lesson(sid, idx, opts = {}) {
  const p = curProfile();
  if (!p) return go(profileEditorScreen, { firstRun: true });
  const mode = opts.mode || 'hybrid';
  const customList = opts.customList || null;
  if (needRest()) return restScreen(() => go(lesson, sid, idx, opts));

  const s = secById(sid);
  const skillVal = KBEngine.getSkill(p, sid);
  let L, listLen = (LESSONS[sid] || []).length;
  if (mode === 'endless' || mode === 'daily') {
    L = KBEngine.generateLesson(sid, skillVal, Date.now() ^ (rnd(1 << 20)), { profile: p });
  } else if (mode === 'autogen' && customList && customList[idx]) {
    L = customList[idx];
    listLen = customList.length;
  } else {
    L = KBEngine.adaptLesson(sid, LESSONS[sid][idx], idx, skillVal);
  }
  const tierLbl = L._levelLabel || ('Уровень ' + KBEngine.levelOf(skillVal));
  const subtitle = mode === 'daily'
    ? `Миссия дня · ${tierLbl}`
    : mode === 'endless'
      ? `Тренировка · ${tierLbl}`
      : `Занятие ${idx + 1} из ${listLen} · ${tierLbl}`;

  setHero(s.guide);
  const icColor = s.id === 'puzzle' ? 'var(--puzzle-d)' : s.color;
  const el = h(`<div class="screen lesson" style="--c:${s.color};--cd:${s.dark};--cl:${s.light};--fg:${s.fg}"><div class="top"><button class="icon-btn" id="bk" aria-label="Назад">${IC.back}</button><h1>${L.t}<small>${subtitle}</small></h1><div class="dots" id="dots"></div></div>
   <div class="stage" id="stage"></div>
   <div class="guide">${chEl(s.guide)}<div class="say" id="say"></div><div class="tools"><button class="icon-btn" id="hint" aria-label="Подсказка" style="color:${icColor}">${IC.bulb}</button><button class="icon-btn" id="rep" aria-label="Повторить" style="color:${icColor}">${IC.sound}</button></div></div></div>`);
  app.appendChild(el);
  const stage = $('#stage', el), sayEl = $('#say', el), chr = $('.guide .ch', el);
  let mistakes = 0, hints = 0, lastSay = '', hintFn = null, finished = false, lessonAlive = true;
  const startedAt = Date.now();
  const api = {
    color: s.hex,
    say(t, o = {}) {
      sayEl.textContent = t;
      lastSay = o.speak || t;
      return o.silent ? Promise.resolve() : speak(lastSay, o.rate ?? RATE.talk);
    },
    good(t, o = {}) {
      sfx.ok();
      chr.classList.remove('happy'); void chr.offsetWidth; chr.classList.add('happy');
      return t ? api.say(t, Object.assign({ rate: RATE.praise }, o)) : Promise.resolve();
    },
    bad(t, o = {}) {
      mistakes++; sfx.bad();
      chr.classList.remove('sad'); void chr.offsetWidth; chr.classList.add('sad');
      return t ? api.say(t, o) : Promise.resolve();
    },
    dots(n, k) { if (n > 8) { $('#dots', el).innerHTML = `<span class="pill" style="font-size:14px;padding:6px 12px">${k} / ${n}</span>`; return; } $('#dots', el).innerHTML = Array.from({ length: n }, (_, i) => `<i class="${i < k ? 'on' : ''}"></i>`).join(''); },
    waitSpeech() { return curSpeechPromise; },
    onHint(fn) { hintFn = fn; },
    done(tol = 0, extraPen = 0) {
      if (finished) return; finished = true;
      const pen = mistakes + hints + (extraPen || 0);
      const st = pen <= tol ? 3 : pen <= tol + 2 ? 2 : 1;
      const durationSec = Math.max(2, (Date.now() - startedAt) / 1000);
      const diff = L._diff != null ? L._diff : KBEngine.lessonMeta(sid, Math.max(0, idx)).diff;
      if (mode === 'endless' || mode === 'daily') {
        p.stats.endless = (p.stats.endless || 0) + 1;
      } else if (mode === 'autogen') {
        p.genSteps = (p.genSteps && typeof p.genSteps === 'object') ? p.genSteps : {};
        p.genSteps[sid] = (p.genSteps[sid] && typeof p.genSteps[sid] === 'object') ? p.genSteps[sid] : {};
        if (!p.genSteps[sid][idx]) {
          p.genSteps[sid][idx] = {
            skill: L._skill != null ? L._skill : diff,
            seed: L._seed || ((p.genSeed[sid] || 1) * 9973 + (idx + 1) * 7919),
            type: L.type
          };
        }
        p.genProgress[sid + idx] = Math.max(starsOf(sid, idx, 'autogen', p), st);
      } else {
        p.progress[sid + idx] = Math.max(starsOf(sid, idx, 'hybrid', p), st);
      }
      p.stats.lessons = (p.stats.lessons || 0) + 1;
      const upd = KBEngine.recordAttempt(p, { sid, type: L.type, diff, mistakes, hints, durationSec, stars: st, mode });
      if (typeof KBEngine.markSessionUsed === 'function') KBEngine.markSessionUsed(p, L);
      const leveledUp = upd.nextLevel > upd.prevLevel;
      if (window.KBModules && typeof KBModules.onLessonDone === 'function') {
        KBModules.onLessonDone(p, { sid, type: L.type, stars: st, mode, dailyStep: opts.dailyStep });
      }
      saveProfiles();
      trackEvent('lesson-done-' + sid, 'Урок пройден: ' + s.name);
      (async () => {
        await curSpeechPromise;
        if (!lessonAlive) return;
        await sleep(settings.voice ? 280 : 600);
        if (!lessonAlive) return;
        result(el, s, sid, idx, st, { mode, customList, listLen, leveledUp, onDailyDone: opts.onDailyDone });
      })();
    }
  };
  const isMusicLesson = sid === 'musiclab' || ['xylorepeat', 'pitchcmp', 'soundlen', 'rhythm'].includes(L.type);
  if (isMusicLesson && window.KBMusic) KBMusic.setEnabled(false);
  $('#bk', el).onclick = () => mode === 'daily' && typeof opts.onDailyDone === 'function' ? opts.onDailyDone() : go(sectionScreen, sid);
  $('#rep', el).onclick = () => speak(lastSay);
  $('#hint', el).onclick = () => { hints++; if (hintFn) hintFn(); else api.say(L.hint, { rate: RATE.hint }); };
  const autoSpeakHint = ['trace', 'finishdraw', 'memory', 'simon', 'whack', 'bihand', 'mirror', 'jigsaw', 'maze', 'xylorepeat', 'pitchcmp', 'soundlen', 'rhythm'].includes(L.type);
  api.say(L.hint, { rate: RATE.hint, silent: !autoSpeakHint });
  const runner = RUN[L.type];
  const innerCleanup = runner(stage, L, api) || null;
  cleanup = () => {
    lessonAlive = false;
    if (typeof innerCleanup === 'function') innerCleanup();
    if (isMusicLesson && window.KBMusic) KBMusic.setEnabled(settings.music);
  };
}
function result(el, s, sid, idx, st, meta = {}) {
  sfx.win();
  const mode = meta.mode || 'hybrid';
  const customList = meta.customList || null;
  const listLen = meta.listLen || (LESSONS[sid] || []).length;
  const praise = ['Молодец!', 'Здорово!', 'Ты умница!', 'Великолепно!', 'Супер!'][rnd(5)];
  const last = (mode === 'endless' || mode === 'daily') ? false : idx >= listLen - 1;
  const lvlNote = meta.leveledUp ? '<div class="lvl-up">🚀 Уровень вырос!</div>' : '';
  const stMsg = st === 3
    ? 'Три звезды! Идеально, без ошибок!'
    : st === 2
      ? 'Две звезды! Отлично, почти без ошибок — можно попробовать на три!'
      : 'Звезда за старание! Попробуй ещё раз — получится ещё лучше!';
  const fuelMsg = settings.featRocket ? `<div class="fuel-bonus">⚡ +${st} ${ruPlural(st, 'звезда', 'звезды', 'звёзд')} топлива в ракету!</div>` : '';
  const nextBtn = mode === 'daily'
    ? `<button class="big-btn" id="nx">К миссии дня 🗺️</button>`
    : mode === 'endless'
      ? `<button class="big-btn" id="nx">Ещё уровень! ⚡</button>`
      : last ? `<button class="big-btn" id="sec">Все занятия</button>` : `<button class="big-btn" id="nx">Дальше</button>`;
  const ov = h(`<div class="overlay"><div class="modal" style="--c:${s.color};--cd:${s.dark};--cl:${s.light};--fg:${s.fg}">${chEl(s.guide)}<h2>${praise}</h2>${lvlNote}<div class="big-stars">${[0, 1, 2].map(i => `<span class="${i < st ? 'on' : ''}" style="animation-delay:${.2 + i * .25}s">★</span>`).join('')}</div>${fuelMsg}<p>${stMsg}</p><div class="row"><button class="big-btn ghost" id="again">${IC.redo.replace('<svg', '<svg width="20" height="20" style="vertical-align:-3px"')} ${mode === 'endless' || mode === 'daily' ? 'Домой' : 'Ещё раз'}</button>${nextBtn}</div></div></div>`);
  const conf = h('<div class="confetti"></div>');
  const cols = ['#FF6B35', '#14C49B', '#7D52FF', '#FFC107', '#27AEFF', '#FF4D5E'];
  for (let i = 0; i < 42; i++) { const c = document.createElement('i'); c.style.cssText = `left:${rnd(100)}%;background:${cols[i % cols.length]};animation-duration:${1.6 + Math.random() * 1.6}s;animation-delay:${Math.random() * .5}s`; conf.appendChild(c); }
  el.appendChild(ov); el.appendChild(conf);
  speak(praise + (st === 3 ? ' Три звезды!' : '') + (meta.leveledUp ? ' Уровень вырос!' : ''), RATE.praise);
  if (mode === 'daily') {
    $('#again', ov).onclick = () => go(home);
    $('#nx', ov).onclick = () => typeof meta.onDailyDone === 'function' ? meta.onDailyDone() : go(home);
  } else if (mode === 'endless') {
    $('#again', ov).onclick = () => go(sectionScreen, sid);
    $('#nx', ov).onclick = () => go(lesson, sid, -1, { mode: 'endless' });
  } else {
    $('#again', ov).onclick = () => go(lesson, sid, idx, { mode, customList });
    if (last) $('#sec', ov).onclick = () => go(sectionScreen, sid);
    else $('#nx', ov).onclick = () => {
      const nextList = mode === 'autogen' ? KBEngine.generateTrail(sid, curProfile()) : customList;
      go(lesson, sid, idx + 1, { mode, customList: nextList });
    };
  }
}

/* ===================== RUNNERS ===================== */
const RUN = {};

/* ---- TRACE (моторика) ---- */
function resample(pts, step = .010) {
  if (!pts || pts.length < 2) return pts ? pts.slice() : [];
  const cum = [0];
  for (let i = 1; i < pts.length; i++) {
    cum.push(cum[i - 1] + Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]));
  }
  const total = cum[cum.length - 1];
  if (total < 1e-6) return [pts[0]];
  const count = Math.max(2, Math.round(total / step));
  const out = [];
  let seg = 0;
  for (let k = 0; k <= count; k++) {
    const target = (k / count) * total;
    while (seg < cum.length - 2 && cum[seg + 1] < target) seg++;
    const segLen = cum[seg + 1] - cum[seg];
    const t = segLen > 1e-9 ? (target - cum[seg]) / segLen : 0;
    out.push([
      pts[seg][0] + (pts[seg + 1][0] - pts[seg][0]) * t,
      pts[seg][1] + (pts[seg + 1][1] - pts[seg][1]) * t
    ]);
  }
  return out;
}
RUN.trace = (stage, L, api) => {
  const cv = document.createElement('canvas'); cv.className = 'full'; stage.appendChild(cv);
  const label = h('<div class="task-label"></div>'); stage.appendChild(label);
  const reset = h(`<button class="mini-btn">Заново</button>`); stage.appendChild(reset);
  const ctx = cv.getContext('2d');
  let W, H, S, ox, oy, dpr, pi = 0, samples, covered, fading = [], cur = null, activeId = null, offCount = 0, onCount = 0, complete = false, nextIdx = 0;
  let lastPx = null, lastPy = null;
  let warnBusy = false, lastWarnAt = 0, doodleCount = 0, guidePulseUntil = 0, animRaf = 0;
  const finishEmoji = ['🥕', '🍓', '🌼', '🍎', '⭐', '🥕', '🐚', '❤️', '✏️', '🏆', '✏️', '🔢'];
  function scheduleAnim() {
    if (animRaf || !alive) return;
    animRaf = requestAnimationFrame(() => {
      animRaf = 0;
      if (!alive) return;
      draw();
    });
  }
  function pulseGuide(ms = 2200) {
    guidePulseUntil = Math.max(guidePulseUntil, performance.now() + ms);
    scheduleAnim();
  }
  function notifyOnce(msg, speakText, { mistake = false } = {}) {
    pulseGuide(2200);
    const now = Date.now();
    if (warnBusy || isSpeaking() || (now - lastWarnAt) < 4500) return;
    warnBusy = true;
    const p = mistake
      ? api.bad(msg, { speak: speakText })
      : api.say(msg, { speak: speakText });
    Promise.resolve(p).finally(() => {
      warnBusy = false;
      lastWarnAt = Date.now();
    });
  }
  function size() { dpr = window.devicePixelRatio || 1; const r = stage.getBoundingClientRect(); W = r.width; H = r.height; cv.width = W * dpr; cv.height = H * dpr; ctx.setTransform(dpr, 0, 0, dpr, 0, 0); S = Math.min(W, H - 50) * .9; ox = (W - S) / 2; oy = 40 + (H - 40 - S) / 2; draw(); }
  const X = p => [ox + p[0] * S, oy + p[1] * S];
  const toNorm = (px, py) => [(px - ox) / (S || 1), (py - oy) / (S || 1)];
  function load() {
    const P0 = L.paths[pi]; samples = resample(P0.p); covered = new Array(samples.length).fill(false); fading = []; cur = null; activeId = null; lastPx = null; lastPy = null; complete = false; nextIdx = 0; doodleCount = 0; guidePulseUntil = 0;
    label.textContent = P0.n; api.dots(L.paths.length, pi); draw();
  }
  function draw() {
    if (!samples) return;
    const now = performance.now();
    ctx.clearRect(0, 0, W, H);
    // dotted grid paper
    ctx.fillStyle = '#E1E9F8'; for (let x = 20; x < W; x += 28) for (let y = 20; y < H; y += 28) { ctx.beginPath(); ctx.arc(x, y, 1.8, 0, 7); ctx.fill(); }
    const lw = Math.max(30, S * .085);
    ctx.lineCap = 'round'; ctx.lineJoin = 'round';
    const pathAll = () => { ctx.beginPath(); samples.forEach((p, i) => { const [x, y] = X(p); i ? ctx.lineTo(x, y) : ctx.moveTo(x, y); }); };
    pathAll(); ctx.strokeStyle = complete ? '#DCFCE7' : '#FFE5D6'; ctx.lineWidth = lw; ctx.stroke();
    pathAll(); ctx.setLineDash([2, 14]); ctx.strokeStyle = '#F0AD8E'; ctx.lineWidth = 6; ctx.stroke(); ctx.setLineDash([]);
    // covered
    ctx.strokeStyle = complete ? '#22C55E' : api.color; ctx.lineWidth = lw * .55;
    for (let i = 1; i < samples.length; i++) if (covered[i] && covered[i - 1]) { const a = X(samples[i - 1]), b = X(samples[i]); ctx.beginPath(); ctx.moveTo(...a); ctx.lineTo(...b); ctx.stroke(); }
    // fading trails (normalized so resize/rotate keeps them aligned, vanish smoothly after lift)
    fading = fading.filter(st => (now - st.start) < st.dur);
    fading.forEach(st => {
      const a = Math.max(0, 1 - (now - st.start) / st.dur) * (st.offTrack ? .24 : .26);
      ctx.strokeStyle = st.offTrack ? `rgba(148,163,184,${a})` : `rgba(33,42,62,${a})`;
      ctx.lineWidth = 4.5;
      ctx.setLineDash(st.offTrack ? [4, 8] : []);
      ctx.beginPath();
      st.pts.forEach((np, i) => { const [x, y] = X(np); i ? ctx.lineTo(x, y) : ctx.moveTo(x, y); });
      ctx.stroke();
      ctx.setLineDash([]);
    });
    // active stroke while finger is down
    if (cur && cur.length > 1) {
      const offNow = onCount === 0 && offCount > 4;
      ctx.strokeStyle = offNow ? 'rgba(148,163,184,.38)' : 'rgba(33,42,62,.20)';
      ctx.lineWidth = offNow ? 4 : 4.5;
      ctx.setLineDash(offNow ? [4, 8] : []);
      ctx.beginPath();
      cur.forEach((np, i) => { const [x, y] = X(np); i ? ctx.lineTo(x, y) : ctx.moveTo(x, y); });
      ctx.stroke();
      ctx.setLineDash([]);
    }
    // direction arrow + start / finish
    const [sx, sy] = X(samples[0]), last = samples[samples.length - 1], [ex, ey] = X(last);
    const closed = Math.hypot(last[0] - samples[0][0], last[1] - samples[0][1]) < .03;
    if (!closed) { const eIdx = (L._idx != null ? L._idx : Math.max(0, MOTOR.indexOf(L))) % finishEmoji.length; ctx.font = `${lw * 1.1}px serif`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText(finishEmoji[eIdx] || '🥕', ex, ey); }
    ctx.fillStyle = '#22C55E'; ctx.beginPath(); ctx.arc(sx, sy, lw * .42, 0, 7); ctx.fill(); ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.arc(sx, sy, lw * .16, 0, 7); ctx.fill();
    // next-point guide + directional chevron
    if (!complete) {
      const guideIdx = Math.min(samples.length - 1, nextIdx + 3);
      const [gx, gy] = X(samples[guideIdx]);
      if (guidePulseUntil > now) {
        const t = (now % 900) / 900;
        ctx.strokeStyle = `rgba(34,197,94,${(1 - t) * .55})`;
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.arc(gx, gy, lw * (.34 + t * .42), 0, 7);
        ctx.stroke();
      }
      ctx.fillStyle = 'rgba(255,255,255,.88)';
      ctx.strokeStyle = '#22C55E';
      ctx.lineWidth = 3.5;
      ctx.beginPath();
      ctx.arc(gx, gy, lw * .31, 0, 7);
      ctx.fill();
      ctx.stroke();
      // directional arrow pointing forward along path tangent
      const i0 = Math.max(0, guideIdx - 1), i1 = Math.min(samples.length - 1, guideIdx + 6);
      const [ax0, ay0] = X(samples[i0]), [ax1, ay1] = X(samples[i1]);
      if (Math.hypot(ax1 - ax0, ay1 - ay0) > 1.5) {
        const ang = Math.atan2(ay1 - ay0, ax1 - ax0);
        const r = lw * .14;
        ctx.save();
        ctx.translate(gx, gy);
        ctx.rotate(ang);
        ctx.strokeStyle = '#15803D';
        ctx.lineWidth = 3;
        ctx.lineCap = 'round';
        ctx.lineJoin = 'round';
        ctx.beginPath();
        ctx.moveTo(-r * .55, -r * .85);
        ctx.lineTo(r * .65, 0);
        ctx.lineTo(-r * .55, r * .85);
        ctx.stroke();
        ctx.restore();
      }
    }
    if ((fading.length > 0 || (!complete && guidePulseUntil > now)) && alive) scheduleAnim();
  }
  function getTol() { return Math.max(24, S * .07 * (L.tolScale || 1)); }
  function markPoint(px, py) {
    const tol = getTol();
    const back = 12, ahead = 22;
    const from = Math.max(0, nextIdx - back);
    const to = Math.min(samples.length - 1, nextIdx + ahead);
    let hit = false;
    // Sequential forward scan with corner-bridging (stays strictly below smallest loop gap)
    let bestForward = -1;
    const bridgeLim = tol * 2.0;
    for (let i = nextIdx; i <= to; i++) {
      const [x, y] = X(samples[i]);
      const d = Math.hypot(x - px, y - py);
      if (d > bridgeLim) break;
      if (d < tol) bestForward = i;
    }
    if (bestForward >= nextIdx) {
      for (let k = nextIdx; k <= bestForward; k++) covered[k] = true;
      nextIdx = Math.max(nextIdx, bestForward + 1);
      hit = true;
    }
    // Also mark nearby samples just behind/at frontier
    const localTo = Math.min(samples.length - 1, nextIdx + 4);
    for (let i = from; i <= localTo; i++) {
      const [x, y] = X(samples[i]);
      if (Math.hypot(x - px, y - py) < tol) { covered[i] = true; hit = true; }
    }
    while (nextIdx < samples.length && covered[nextIdx]) nextIdx++;
    if (nextIdx >= samples.length - 2) {
      for (let k = Math.max(0, samples.length - 2); k < samples.length; k++) covered[k] = true;
      nextIdx = samples.length;
    }
    let near = hit;
    if (!near) {
      for (let i = 0; i < samples.length; i += 2) {
        const [x, y] = X(samples[i]);
        if (Math.hypot(x - px, y - py) < tol * 1.5) { near = true; break; }
      }
    }
    near ? onCount++ : offCount++;
  }
  function markSegment(x0, y0, x1, y1) {
    if (x0 == null || y0 == null) { markPoint(x1, y1); return; }
    const dist = Math.hypot(x1 - x0, y1 - y0);
    const stepPx = Math.max(8, getTol() * .35);
    const steps = Math.max(1, Math.ceil(dist / stepPx));
    for (let k = 1; k <= steps; k++) {
      const t = k / steps;
      markPoint(x0 + (x1 - x0) * t, y0 + (y1 - y0) * t);
    }
  }
  let alive = true;
  async function check() {
    const ratio = covered.filter(Boolean).length / covered.length;
    if (ratio > .92 && !complete) {
      complete = true; draw();
      if (pi < L.paths.length - 1) {
        await api.good('Отлично! Следующая дорожка.');
        if (!alive) return;
        await sleep(settings.voice ? 250 : 750);
        if (!alive) return;
        pi++; load();
      } else {
        api.dots(L.paths.length, L.paths.length);
        await api.good('Ура! Все дорожки пройдены!');
        if (!alive) return;
        api.done(0);
      }
    }
  }
  cv.addEventListener('pointerdown', e => {
    if (complete || activeId !== null || (e.button && e.button !== 0)) return;
    activeId = e.pointerId;
    try { cv.setPointerCapture(e.pointerId); } catch (err) {}
    const r = cv.getBoundingClientRect();
    const px = e.clientX - r.left, py = e.clientY - r.top;
    cur = [toNorm(px, py)];
    offCount = 0; onCount = 0;
    lastPx = px; lastPy = py;
    markPoint(px, py);
    draw();
  });
  cv.addEventListener('pointermove', e => {
    if (!cur || e.pointerId !== activeId) return;
    const r = cv.getBoundingClientRect();
    const px = e.clientX - r.left, py = e.clientY - r.top;
    cur.push(toNorm(px, py));
    markSegment(lastPx, lastPy, px, py);
    lastPx = px; lastPy = py;
    draw();
  });
  const up = e => {
    if (!cur || e.pointerId !== activeId) return;
    activeId = null;
    lastPx = null; lastPy = null;
    let strokeLen = 0;
    for (let i = 1; i < cur.length; i++) strokeLen += Math.hypot(cur[i][0] - cur[i - 1][0], cur[i][1] - cur[i - 1][1]);
    const total = offCount + onCount;
    const doneNow = covered.filter(Boolean).length / covered.length > .92;
    if (cur.length > 1) {
      fading.push({ pts: cur, start: performance.now(), dur: 380, offTrack: onCount === 0 && offCount > 4 });
      scheduleAnim();
    }
    if (!doneNow) {
      if (onCount === 0 && (offCount >= 5 || strokeLen >= 0.05)) {
        doodleCount++;
        if (doodleCount % 2 === 1) {
          notifyOnce(
            'Какой классный рисунок! Сейчас давай проведём пальчиком по дорожке — а порисовать сможем в Мастерской!',
            'Какой классный рисунок! Сейчас давай проведём пальчиком по дорожке — а порисовать сможем в Мастерской!',
            { mistake: false }
          );
        } else {
          notifyOnce(
            'Порисуем чуть позже! Сейчас поставь пальчик на зелёный кружок и веди по дорожке.',
            'Поставь пальчик на зелёный кружок и веди по дорожке!',
            { mistake: false }
          );
        }
      } else if (onCount > 0 && total > 12 && offCount / total > .35) {
        notifyOnce(
          'Старайся вести пальчик по дорожке. Продолжай с того места, где остановился!',
          'Старайся вести пальчик по дорожке. Продолжай с того места, где остановился!',
          { mistake: true }
        );
      }
    }
    cur = null;
    check();
    draw();
  };
  cv.addEventListener('pointerup', up);
  cv.addEventListener('pointercancel', up);
  cv.addEventListener('lostpointercapture', up);
  reset.onclick = () => load();
  api.onHint(() => { api.say('Начни с зелёного кружка. Зелёное колечко показывает, куда вести дальше.', { rate: RATE.hint }); });
  window.addEventListener('resize', size); load(); requestAnimationFrame(size);
  return () => { alive = false; if (animRaf) cancelAnimationFrame(animRaf); window.removeEventListener('resize', size); };
};

/* ---- FINISH DRAW (творческое «Дорисуй картинку») ---- */
RUN.finishdraw = (stage, L, api) => window.KBDrawing ? KBDrawing.runFinishDraw(stage, L, api, drawingCtx()) : null;

/* ---- generic choice tasks ---- */
function choiceTasks(stage, api, tasks, { tol = 0, onDone, onStep } = {}) {
  let k = 0, busy = false, cur, alive = true;
  const wrap = h('<div class="center"></div>'); stage.appendChild(wrap);
  function show() {
    if (typeof onStep === 'function') onStep();
    const t = tasks[k]; cur = t; busy = false; api.dots(tasks.length, k);
    const opts = shuffle(t.options);
    wrap.innerHTML = `${t.top || ''}<div class="display ${t.small ? 'small' : ''}">${t.display || ''}</div><div class="options">${opts.map((o, i) => `<button class="opt ${o.txt ? 'txt' : ''} ${o.cls || ''}" data-i="${i}" data-ok="${o.correct ? 1 : 0}">${o.html}</button>`).join('')}</div>`;
    api.say(t.prompt, { speak: t.speak || t.prompt });
    wrap.querySelectorAll('.opt').forEach(b => b.onclick = async () => {
      if (busy) return; const o = opts[+b.dataset.i];
      if (o.correct) {
        busy = true; b.classList.add('right');
        if (typeof t.onAnswer === 'function') t.onAnswer(true);
        await api.good(t.praise || ['Верно!', 'Правильно!', 'Молодец!'][rnd(3)]);
        if (!alive) return;
        if (t.after) {
          await sleep(180);
          if (!alive) return;
          await speak(t.after);
          if (!alive) return;
        }
        await sleep(settings.voice ? 320 : 750);
        if (!alive) return;
        k++;
        if (k < tasks.length) show();
        else { api.dots(tasks.length, tasks.length); onDone ? onDone() : api.done(tol); }
      } else {
        if (typeof t.onAnswer === 'function') t.onAnswer(false);
        b.classList.remove('wrong'); void b.offsetWidth; b.classList.add('wrong');
        api.bad(t.retry || 'Почти! Попробуй ещё.');
      }
    });
    const ls = wrap.querySelector('.listen'); if (ls) ls.onclick = () => speak(t.listen || t.speak || t.prompt, RATE.listen);
  }
  api.onHint(() => { const els = wrap.querySelectorAll('.opt'); els.forEach(x => x.classList.remove('pulse')); const right = [...els].find(x => x.dataset.ok === '1'); if (right) { void right.offsetWidth; right.classList.add('pulse'); } api.say(cur.hint || 'Посмотри внимательно, я подсвечу правильный ответ.', { rate: RATE.hint }); });
  show();
  return () => { alive = false; };
}
const listenBtn = (txt = 'Послушать') => `<button class="listen">${IC.sound}${txt}</button>`;

/* ---- READ: letters ---- */
const LETTER_SAY = (window.KBReading && KBReading.LETTER_SAY) || { 'А': 'а', 'У': 'у', 'О': 'о', 'Ы': 'ы', 'И': 'и', 'Э': 'э', 'М': 'м', 'С': 'с', 'Л': 'л', 'Н': 'н', 'П': 'п', 'Т': 'т', 'К': 'к', 'Р': 'р', 'В': 'в', 'Б': 'б', 'Д': 'д', 'Г': 'г', 'З': 'з', 'Ш': 'ш' };
const LETTER_TALE = (window.KBReading && KBReading.LETTER_TALE) || { 'А': 'А — как домик с крылечком. Поёт: ааа!', 'У': 'У — как веточка. Гудит, как поезд: ууу!', 'О': 'О — круглая, как бублик. Удивляется: ооо!', 'Ы': 'Ы — толстячок с палочкой: ыыы!', 'И': 'И — как лесенка набок: иии!', 'Э': 'Э — как ушко: эээ!', 'М': 'М — как две горки рядом: ммм!', 'С': 'С — как полумесяц на небе: ссс!', 'Л': 'Л — как шалашик в лесу: ллл!' };
const VOWEL_TALES = new Set(['А', 'У', 'О', 'Ы', 'И', 'Э', 'Е', 'Ё', 'Ю', 'Я']);
function introCards(stage, api, items, render, sayFn, onEnd) {
  let i = 0, innerStop = null;
  const wrap = h('<div class="center"></div>'); stage.appendChild(wrap);
  function step() {
    api.dots(items.length, i);
    wrap.innerHTML = render(items[i]) + `<div class="row" style="display:flex;gap:10px">${listenBtn('Ещё раз')}<button class="big-btn" id="nx">${i < items.length - 1 ? 'Дальше' : 'Играем!'}</button></div>`;
    const t = sayFn(items[i]); api.say(t.text, { speak: t.speak });
    wrap.querySelector('.listen').onclick = () => speak(t.speak, RATE.listen);
    wrap.querySelector('#nx').onclick = () => { sfx.tap(); i++; if (i < items.length) step(); else { wrap.remove(); innerStop = onEnd() || null; } };
  }
  step();
  return () => { if (typeof innerStop === 'function') innerStop(); };
}
RUN.letters = (stage, L, api) => {
  return introCards(stage, api, L.intro, l => `<div class="letter-big">${l}</div>`, l => ({ text: LETTER_TALE[l] || l, speak: VOWEL_TALES.has(l) ? (LETTER_TALE[l] || l) : (LETTER_SAY[l] || l) }), () => {
    const tasks = [];
    const tCnt = L.taskCount || 6;
    const dCnt = (L.optCount || 3) - 1;
    for (let n = 0; n < tCnt; n++) {
      const target = L.pool[n % L.pool.length === 0 ? 0 : rnd(L.pool.length)] || L.pool[0];
      const t = n < L.intro.length ? L.intro[n] : target;
      const others = shuffle([...L.pool, ...L.extra].filter(x => x !== t)).slice(0, dCnt);
      tasks.push({
        prompt: `Найди букву ${t}`,
        speak: `Найди букву ${LETTER_SAY[t] || t}`,
        top: listenBtn(),
        display: '',
        options: [{ html: t, correct: true }, ...others.map(o => ({ html: o }))],
        onAnswer: ok => { if (window.KBReading) { KBReading.recordLetter(curProfile(), t, ok); saveProfiles(); } }
      });
    }
    return choiceTasks(stage, api, tasks);
  });
};
/* ---- READ: syllables ---- */
const sylSpeak = s => s.toLowerCase();
const SMOOTH_C = new Set(['М', 'Л', 'Н', 'С', 'В', 'Ш', 'Р', 'З', 'Ж', 'Ф', 'Х']);
RUN.syll = (stage, L, api) => {
  return introCards(stage, api, L.intro, s => `<div class="merge"><span class="c">${s[0]}</span><span class="v">${s[1]}</span></div>`, s => {
    const sy = sylSpeak(s);
    if (SMOOTH_C.has(s[0])) {
      return { text: `${s[0]} плавно к ${s[1]}: ${s}!`, speak: `Слушай вместе: ${sy}${s[1].toLowerCase()}. ${sy}!` };
    }
    return { text: `${s[0]} и ${s[1]} вместе: ${s}!`, speak: `Читаем вместе: ${sy}! ${sy}!` };
  }, () => {
    const tCnt = L.taskCount || 6;
    const dCnt = (L.optCount || 3) - 1;
    const order = shuffle(L.pool).slice(0, tCnt);
    const tasks = order.map(t => ({ prompt: `Где слог ${t}?`, speak: `Найди слог ${sylSpeak(t)}`, listen: sylSpeak(t), top: listenBtn(), options: [{ html: t, correct: true, txt: 1 }, ...shuffle(L.pool.filter(x => x !== t)).slice(0, dCnt).map(o => ({ html: o, txt: 1 }))] }));
    return choiceTasks(stage, api, tasks);
  });
};
/* ---- READ: build word ---- */
RUN.build = (stage, L, api) => {
  let k = 0, alive = true, busy = false;
  const wrap = h('<div class="center"></div>'); stage.appendChild(wrap);
  function show() {
    busy = false;
    const w = L.words[k], syl = w.slice(0, -1), pic = w[w.length - 1], word = syl.join('');
    const sylChain = syl.map(sylSpeak).join(' - ');
    let pos = 0; api.dots(L.words.length, k);
    const opts = shuffle([...syl.map((s, i) => ({ s, i })), ...shuffle(L.decoys.filter(d => !syl.includes(d))).slice(0, 2).map(s => ({ s, i: -1 }))]);
    wrap.innerHTML = `<div class="display">${renderPic(pic)}</div><div class="slots">${syl.map(() => '<div class="slot"></div>').join('')}</div><div class="options" style="${opts.length === 4 ? 'display:grid;grid-template-columns:repeat(2,minmax(106px,1fr));width:min(260px,100%)' : ''}">${opts.map((o, i) => `<button class="opt txt" data-i="${i}">${o.s}</button>`).join('')}</div>`;
    api.say(`Собери слово: ${syl.join('-')}`, { speak: `Собери слово: ${sylChain}. ${word.toLowerCase()}` });
    const slots = wrap.querySelectorAll('.slot');
    wrap.querySelectorAll('.opt').forEach(b => b.onclick = async () => {
      if (busy) return;
      const o = opts[+b.dataset.i];
      if (o.s === syl[pos]) {
        slots[pos].textContent = o.s; slots[pos].classList.add('filled'); b.style.visibility = 'hidden'; pos++;
        if (pos < syl.length) {
          sfx.ok(); speak(sylSpeak(o.s), RATE.syl);
        } else {
          busy = true;
          await api.good(`${word}! Молодец!`, { speak: `${sylChain}. ${word.toLowerCase()}! Молодец!`, rate: RATE.syl });
          if (!alive) return;
          await sleep(settings.voice ? 320 : 850);
          if (!alive) return;
          k++;
          if (k < L.words.length) show();
          else { api.dots(L.words.length, L.words.length); api.done(0); }
        }
      } else { b.classList.remove('wrong'); void b.offsetWidth; b.classList.add('wrong'); api.bad(`Нужен слог ${syl[pos]}`); }
    });
  }
  api.onHint(() => { const w = L.words[k]; const s = w.slice(0, -1); speak(s.map(sylSpeak).join(' - '), RATE.syl); api.say('Слушай: ' + s.join(' - '), { silent: true }); });
  show();
  return () => { alive = false; };
};
/* ---- READ: word -> picture ---- */
RUN.wordpic = (stage, L, api) => {
  const p = curProfile();
  const sylHtml = w => window.KBReading ? KBReading.formatWordHtml(w, p, settings) : w.split(' ').map(x => `<span class="syl-word"><span>${x}</span></span>`).join(' ');
  const tasks = shuffle(L.items).map(([w, pic, bad]) => ({ prompt: `Прочитай: ${w}`, speak: 'Прочитай слово и найди картинку', small: true, display: sylHtml(w), top: '', options: [{ html: renderPic(pic), correct: true }, ...bad.map(b => ({ html: renderPic(b) }))], after: w.toLowerCase(), hint: 'Читай по буквам и слогам: ' + w }));
  return choiceTasks(stage, api, tasks);
};
/* ---- READ: first sound ---- */
RUN.first = (stage, L, api) => {
  const tasks = shuffle(L.items).map(([w, pic, l, bad]) => ({
    prompt: `С какой буквы начинается слово «${w.toLowerCase()}»?`,
    display: renderPic(pic),
    top: listenBtn('Слово'),
    listen: w.toLowerCase(),
    options: [{ html: l, correct: true }, ...bad.map(b => ({ html: b }))],
    after: `${w.toLowerCase()} начинается на ${l.toLowerCase()}`,
    onAnswer: ok => { if (window.KBReading) { KBReading.recordLetter(curProfile(), l, ok); saveProfiles(); } }
  }));
  return choiceTasks(stage, api, tasks);
};
/* ---- PUZZLE: pattern / shadow / odd ---- */
RUN.pattern = (stage, L, api) => {
  const seg = s => [...new Intl.Segmenter('ru', { granularity: 'grapheme' }).segment(s)].map(x => x.segment);
  const tasks = L.tasks.map(([seq, ans, bad]) => ({ prompt: 'Что будет дальше?', small: true, display: seg(seq).map(e => `<span>${renderPic(e)}</span>`).join('') + '<span class="q">?</span>', options: [{ html: renderPic(ans), correct: true }, ...bad.map(b => ({ html: renderPic(b) }))] }));
  return choiceTasks(stage, api, tasks);
};
RUN.shadow = (stage, L, api) => {
  const tasks = L.tasks.map(([a, bad]) => ({ prompt: 'Чья это тень?', display: `<span class="shadow-img">${renderPic(a)}</span>`, options: [{ html: renderPic(a), correct: true }, ...bad.map(b => ({ html: renderPic(b) }))] }));
  return choiceTasks(stage, api, tasks);
};
RUN.odd = (stage, L, api) => {
  const tasks = L.tasks.map(([group, odd, why]) => ({ prompt: 'Что здесь лишнее?', display: '', options: [...group.map(g => ({ html: renderPic(g) })), { html: renderPic(odd), correct: true }], praise: 'Верно!', after: why }));
  return choiceTasks(stage, api, tasks);
};

/* ---- NEURO: exercise ---- */
RUN.exercise = (stage, L, api) => {
  let k = 0, timer, anim, timerDone = false, skippedEarly = 0; const wrap = h('<div class="center"></div>'); stage.appendChild(wrap);
  function show() {
    clearInterval(timer); clearInterval(anim);
    timerDone = false;
    const ex = EXER[L.ex[k]]; let left = ex.d, f = 0; api.dots(L.ex.length, k);
    const C = 2 * Math.PI * 46;
    wrap.innerHTML = `<div class="ex-anim">${ex.f[0]}</div><h2 style="margin:0;font-size:26px">${ex.n}</h2><ol class="ex-steps">${ex.steps.map(s => `<li>${s}</li>`).join('')}</ol><div style="display:flex;gap:16px;align-items:center"><div class="ring"><svg viewBox="0 0 100 100"><circle cx="50" cy="50" r="46" stroke="#E2EAF8" stroke-width="8" fill="none"/><circle id="arc" cx="50" cy="50" r="46" stroke="${api.color}" stroke-width="8" fill="none" stroke-linecap="round" stroke-dasharray="${C}" stroke-dashoffset="0"/></svg><b id="sec">${left}</b></div><button class="big-btn" id="nx">${k < L.ex.length - 1 ? 'Дальше' : 'Готово!'}</button></div>`;
    api.say(ex.n + '. ' + ex.steps[0], { speak: ex.n + '. ' + ex.steps.join(' ') });
    const animEl = wrap.querySelector('.ex-anim'), arc = wrap.querySelector('#arc'), sec = wrap.querySelector('#sec');
    anim = setInterval(() => { f = (f + 1) % ex.f.length; animEl.textContent = ex.f[f]; animEl.style.animation = 'none'; void animEl.offsetWidth; animEl.style.animation = 'pop .4s'; }, 1100);
    timer = setInterval(() => { left--; sec.textContent = Math.max(0, left); arc.setAttribute('stroke-dashoffset', C * (1 - left / ex.d)); if (left <= 0) { clearInterval(timer); timerDone = true; sfx.ok(); sec.textContent = '✓'; api.say('Время вышло! Нажми «' + (k < L.ex.length - 1 ? 'Дальше' : 'Готово') + '».'); } }, 1000);
    wrap.querySelector('#nx').onclick = () => { sfx.tap(); if (!timerDone) skippedEarly++; k++; if (k < L.ex.length) show(); else { clearInterval(timer); clearInterval(anim); api.dots(L.ex.length, L.ex.length); api.good('Зарядка сделана! Ты силач!'); api.done(0, skippedEarly); } };
  }
  api.onHint(() => speak(EXER[L.ex[k]].steps.join(' '), RATE.hint));
  show();
  return () => { clearInterval(timer); clearInterval(anim); };
};
/* ---- NEURO: memory ---- */
RUN.memory = (stage, L, api) => {
  const icons = shuffle(L.set).slice(0, L.pairs); const cards = shuffle([...icons, ...icons]);
  const grid = h(`<div class="grid-cards"></div>`);
  stage.appendChild(h('<div style="flex:1;display:flex;align-items:center;min-height:0"></div>')).appendChild(grid);
  let open = [], found = 0, lock = false, alive = true;
  const timers = [];
  const later = (fn, ms) => { const id = setTimeout(() => { if (alive) fn(); }, ms); timers.push(id); return id; };
  function sizeGrid() {
    if (!alive) return;
    const rect = stage.getBoundingClientRect();
    if (!rect.width || !rect.height) return;
    const isWide = rect.width > rect.height * 1.25;
    const cols = isWide
      ? (cards.length <= 6 ? 3 : cards.length <= 8 ? 4 : 6)
      : (cards.length <= 6 ? 3 : 4);
    const rows = Math.ceil(cards.length / cols);
    const gap = isWide ? 8 : 12;
    const pad = isWide ? 14 : 24;
    const maxByH = Math.floor((rect.height - pad - (rows - 1) * gap) / rows) * cols + (cols - 1) * gap;
    const maxW = Math.max(180, Math.min(cols * 130, rect.width - 20, maxByH));
    grid.style.gridTemplateColumns = `repeat(${cols}, 1fr)`;
    grid.style.gap = gap + 'px';
    grid.style.padding = isWide ? '6px 10px' : '14px';
    grid.style.maxWidth = maxW + 'px';
  }
  api.dots(L.pairs, 0);
  cards.forEach((ic, i) => { const c = h(`<button class="mcard" aria-label="карточка"><div class="in"><div class="f"></div><div class="b">${renderPic(ic)}</div></div></button>`); c.onclick = () => flip(c, ic); grid.appendChild(c); });
  const ro = typeof ResizeObserver === 'function' ? new ResizeObserver(sizeGrid) : null;
  if (ro) ro.observe(stage);
  window.addEventListener('resize', sizeGrid);
  requestAnimationFrame(sizeGrid);
  // показываем все карточки на 2 секунды, чтобы запомнить
  lock = true; later(() => grid.querySelectorAll('.mcard').forEach(c => c.classList.add('open')), 300);
  later(() => { grid.querySelectorAll('.mcard').forEach(c => c.classList.remove('open')); lock = false; api.say('Запомнил? Теперь найди пары!'); }, L.peekMs || 2600);
  function flip(c, ic) {
    if (lock || !alive || c.classList.contains('open') || c.classList.contains('done')) return;
    if (open.length === 1 && open[0][0] === c) return;
    sfx.tap(); c.classList.add('open'); open.push([c, ic]);
    if (open.length === 2) {
      lock = true; const [[a, x], [b, y]] = open;
      if (x === y) { later(() => { a.classList.add('done'); b.classList.add('done'); found++; api.dots(L.pairs, found); api.good('Пара найдена!'); open = []; lock = false; if (found === L.pairs) api.done(Math.max(1, L.pairs - 2)); }, 400); }
      else { later(() => { a.classList.remove('open'); b.classList.remove('open'); open = []; lock = false; api.bad(); }, 900); }
    }
  }
  api.onHint(() => { if (lock || !alive) return; lock = true; open = []; const all = grid.querySelectorAll('.mcard:not(.done)'); all.forEach(c => c.classList.add('open')); later(() => { all.forEach(c => c.classList.remove('open')); lock = false; }, 1000); api.say('Подсмотри одну секундочку!', { rate: RATE.hint }); });
  return () => { alive = false; timers.forEach(clearTimeout); if (ro) ro.disconnect(); window.removeEventListener('resize', sizeGrid); };
};
/* ---- NEURO: simon ---- */
RUN.simon = (stage, L, api) => {
  const pads = [['#FF4D5E', '🍓'], ['#27AEFF', '🫐'], ['#22C55E', '🍏'], ['#FFC107', '🍋']];
  const box = h(`<div style="flex:1;display:flex;flex-direction:column;justify-content:center"><div class="score" id="sc"></div><div class="simon">${pads.map((p, i) => `<button class="pad" data-i="${i}" style="background:${p[0]}">${p[1]}</button>`).join('')}</div></div>`);
  stage.appendChild(box);
  const els = box.querySelectorAll('.pad'), sc = box.querySelector('#sc');
  let seq = [], input = [], len = 2, accept = false, alive = true;
  const total = L.max - 1;
  async function play() {
    accept = false; input = []; sc.textContent = `Запомни ${len} ${ruPlural(len, 'огонёк', 'огонька', 'огоньков')}`; api.dots(total, len - 2);
    await api.say('Смотри внимательно!');
    if (!alive) return;
    await sleep(settings.voice ? 250 : 900);
    if (!alive) return;
    for (const i of seq.slice(0, len)) { if (!alive) return; els[i].classList.add('lit'); sfx.pad(i); await sleep(550); els[i].classList.remove('lit'); await sleep(250); }
    accept = true; api.say('Теперь твоя очередь!');
  }
  function newSeq() { seq = Array.from({ length: L.max }, () => rnd(4)); for (let i = 1; i < seq.length; i++) if (seq[i] === seq[i - 1] && Math.random() < .6) seq[i] = (seq[i] + 1) % 4; }
  els.forEach(b => b.onpointerdown = async () => {
    if (!accept) return; const i = +b.dataset.i; b.classList.add('lit'); sfx.pad(i); setTimeout(() => b.classList.remove('lit'), 220);
    input.push(i);
    if (seq[input.length - 1] !== i) {
      accept = false;
      await api.bad('Ой, другой огонёк. Смотрим ещё раз!');
      if (!alive) return;
      await sleep(settings.voice ? 250 : 900);
      if (!alive) return;
      play();
      return;
    }
    if (input.length === len) {
      accept = false;
      await api.good('Верно!');
      if (!alive) return;
      await sleep(settings.voice ? 280 : 750);
      if (!alive) return;
      if (len >= L.max) { api.dots(total, total); api.done(0); }
      else { len++; play(); }
    }
  });
  api.onHint(() => { if (accept) { const i = seq[input.length]; els[i].classList.add('lit'); setTimeout(() => els[i].classList.remove('lit'), 500); api.say('Вот этот огонёк!', { silent: true }); } });
  newSeq(); const startT = setTimeout(() => { if (alive) play(); }, 1500);
  return () => { alive = false; clearTimeout(startT); };
};
/* ---- NEURO: go/no-go ---- */
RUN.whack = (stage, L, api) => {
  const box = h(`<div style="flex:1;display:flex;flex-direction:column;justify-content:center"><div class="score" id="sc">Поймано: 0 из ${L.goal}</div><div class="holes">${Array.from({ length: 9 }, (_, i) => `<button class="hole" data-i="${i}"></button>`).join('')}</div></div>`);
  stage.appendChild(box);
  const holes = box.querySelectorAll('.hole'), sc = box.querySelector('#sc');
  let caught = 0, t, alive = true, speed = L.speed;
  api.dots(L.goal, 0);
  function spawn() {
    if (!alive) return;
    holes.forEach(x => { x.innerHTML = ''; x.dataset.k = ''; });
    const n = 1 + (caught > 4 ? 1 : 0); const idx = shuffle([...Array(9).keys()]).slice(0, n);
    let hasTarget = false;
    idx.forEach((i, j) => { const tg = j === 0 ? Math.random() < .62 : !hasTarget; if (tg) hasTarget = true; const e = tg ? L.target : L.other[rnd(L.other.length)]; holes[i].innerHTML = `<span>${e}</span>`; holes[i].dataset.k = tg ? 't' : 'o'; });
    t = setTimeout(spawn, speed);
  }
  holes.forEach(b => b.onpointerdown = () => {
    if (!b.dataset.k) return;
    if (b.dataset.k === 't') { caught++; sfx.ok(); b.dataset.k = ''; b.innerHTML = '<span>✨</span>'; sc.textContent = `Поймано: ${caught} из ${L.goal}`; api.dots(L.goal, caught); speed = Math.max(900, speed - 40);
      if (caught >= L.goal) { alive = false; clearTimeout(t); const winTxt = L.target === '🍓' ? 'Все ягодки собраны!' : `Все ${L.label || 'картинки'} собраны!`; api.good(winTxt, L.target === '🍓' ? {} : { speak: 'Супер!' }); api.done(0); } }
    else { b.dataset.k = ''; b.innerHTML = '<span>😮</span>'; if (L.target === '🍓') api.bad('Ой! Это не ягодка. Будь внимателен!'); else api.bad(`Ой! Это не ${L.target}. Будь внимателен!`, { speak: L.hint || 'Почти! Попробуй ещё.' }); }
  });
  t = setTimeout(spawn, 1500);
  api.onHint(() => api.say('Жми только на ' + L.target + '. Если видишь ' + L.other.join(' или ') + ' — стоп, руки за спину!', { speak: L.target === '🍓' ? 'Жми только на ягодку. Пчёлку и грибок не трогай.' : (L.hint || 'Нажимай только на нужные картинки!'), rate: RATE.hint }));
  return () => { alive = false; clearTimeout(t); };
};
/* ---- NEURO: two hands ---- */
RUN.bihand = (stage, L, api) => {
  const bi = h('<div class="bi"><div></div><div></div></div>'); stage.appendChild(bi);
  const sides = bi.children; let round = 0, hits = [false, false], firstAt = 0, wait, tgs = [], alive = true;
  const pairs = [['🍎', '#FFE1D6'], ['⭐', '#FFF0C2'], ['🐟', '#D3F3EE'], ['🌸', '#FFE0EE'], ['🍄', '#E6E2FF']];
  api.dots(L.rounds, 0);
  function place() {
    hits = [false, false]; firstAt = 0; tgs = []; const [e, bg] = pairs[round % pairs.length]; const y = 25 + rnd(50);
    [0, 1].forEach(s => { sides[s].innerHTML = ''; const x = round < 4 ? 50 : 30 + rnd(40); const tg = h(`<button class="tgt" style="left:${x}%;top:${round < 4 ? y : 20 + rnd(60)}%;background:${bg}">${e}<span class="key-hint">${s === 0 ? 'A / ←' : 'L / →'}</span></button>`);
      tg.onpointerdown = ev => { ev.preventDefault(); hit(s, tg); }; sides[s].appendChild(tg); tgs[s] = tg; });
  }
  async function hit(s, tg) {
    if (hits[s] || !tg) return; hits[s] = true; tg.classList.add('hit'); sfx.tap();
    if (!firstAt) { firstAt = Date.now(); wait = setTimeout(() => { if (alive && !(hits[0] && hits[1])) { api.bad('Нужно нажать двумя руками сразу! Ещё раз.'); place(); } }, L.syncMs || 1300); }
    if (hits[0] && hits[1]) {
      clearTimeout(wait); round++; api.dots(L.rounds, round);
      await api.good(round < L.rounds ? 'Вместе! Отлично!' : 'Две ладошки — молодцы!');
      if (!alive) return;
      if (round >= L.rounds) api.done(0);
      else { await sleep(settings.voice ? 180 : 500); if (alive) place(); }
    }
  }
  const onKey = e => {
    if (e.repeat) return;
    if (['KeyA', 'KeyQ', 'KeyZ', 'ArrowLeft'].includes(e.code)) { e.preventDefault(); hit(0, tgs[0]); }
    else if (['KeyL', 'KeyP', 'KeyM', 'ArrowRight'].includes(e.code)) { e.preventDefault(); hit(1, tgs[1]); }
  };
  window.addEventListener('keydown', onKey);
  place();
  api.onHint(() => api.say('Левая рука — на левый кружок, правая — на правый. Жми в одну секунду!', { rate: RATE.hint }));
  return () => { alive = false; clearTimeout(wait); window.removeEventListener('keydown', onKey); };
};
/* ---- NEURO: mirror ---- */
RUN.mirror = (stage, L, api) => {
  const R = L.rows, Hf = L.half, C = Hf * 2; let round = 0, target, filled, alive = true, locked = false;
  const box = h('<div style="flex:1;display:flex;align-items:center"></div>'); stage.appendChild(box);
  function gen() { const cells = new Set(); const n = 3 + round * 2; while (cells.size < n) cells.add(rnd(R) * Hf + rnd(Hf)); return [...cells]; }
  function show() {
    locked = false;
    api.dots(L.rounds, round); const left = gen(); target = new Set(left.map(v => { const r = Math.floor(v / Hf), c = v % Hf; return r * C + (C - 1 - c); })); filled = new Set();
    const g = h(`<div class="mirror" style="grid-template-columns:repeat(${C},1fr)"></div>`);
    for (let r = 0; r < R; r++) for (let c = 0; c < C; c++) { const id = r * C + c; const isL = c < Hf; const on = isL && left.includes(r * Hf + c); const d = h(`<button class="mc ${isL ? 'l' : ''} ${on ? 'fill' : ''} ${c === Hf ? 'sep' : ''}"></button>`); if (!isL) d.onclick = () => tap(d, id); g.appendChild(d); }
    box.innerHTML = ''; box.appendChild(g);
  }
  async function tap(d, id) {
    if (locked || filled.has(id)) return;
    if (target.has(id)) {
      filled.add(id); d.classList.add('fill'); sfx.tap();
      if (filled.size === target.size) {
        locked = true; round++;
        await api.good('Точное отражение!');
        if (!alive) return;
        if (round >= L.rounds) { api.dots(L.rounds, round); api.done(0); }
        else { await sleep(settings.voice ? 250 : 750); if (alive) show(); }
      }
    } else { d.classList.add('err'); setTimeout(() => d.classList.remove('err'), 400); api.bad('В зеркале эта клеточка пустая. Посмотри на левую сторону.'); }
  }
  show();
  api.onHint(() => { const rest = [...target].filter(x => !filled.has(x)); if (!rest.length) return; const cells = box.querySelectorAll('.mc'); const d = cells[rest[0]]; d.style.outline = '4px solid ' + api.color; setTimeout(() => d.style.outline = '', 1200); api.say('Вот одна клеточка!', { silent: true }); });
  return () => { alive = false; };
};

/* ---- PUZZLE: jigsaw ---- */
RUN.jigsaw = (stage, L, api) => {
  const wrap = h('<div class="jig"></div>'); stage.appendChild(wrap);
  const bg = sceneURL(L.sc), R = L.r, Cc = L.c, N = R * Cc;
  let placed = 0, sel = null, ps, alive = true, hintT = null;
  function calcSizes() {
    const rect = stage.getBoundingClientRect();
    const isWide = rect.width > rect.height * 1.25;
    wrap.classList.toggle('wide', isWide);
    if (isWide) {
      const B = Math.max(100, Math.min(rect.height - 20, rect.width * 0.46));
      const pw = B / Cc, ph = B / R;
      const trayW = Math.max(100, rect.width - B - 44);
      const trayH = Math.max(80, rect.height - 20);
      const colsT = Math.max(1, Math.ceil(Math.sqrt(N * (trayW / trayH))));
      const rowsT = Math.max(1, Math.ceil(N / colsT));
      const tpw = Math.max(28, Math.min(pw * 0.85, (trayW - 8 * (colsT - 1)) / colsT, ((trayH - 8 * (rowsT - 1)) / rowsT) * (pw / ph)));
      const tph = tpw * (ph / pw);
      return { B, pw, ph, tpw, tph };
    }
    const trayRows = N <= 4 ? 1 : 2;
    const avH = Math.max(80, rect.height - 40), avW = Math.max(120, rect.width - 24);
    // доска квадратная, поднос под ней
    const B = Math.max(80, Math.min(avW, avH * .62));
    const pw = B / Cc, ph = B / R;
    // поднос должен помещаться и по высоте, иначе нижний ряд обрезается
    const trayH = Math.max(32, rect.height - B - 24 - 14 - 8 * (trayRows - 1) - 16);
    const tpw = Math.max(24, Math.min(pw * .8, (avW - 8 * 6) / Math.ceil(N / trayRows), trayH / trayRows * (pw / ph)));
    const tph = tpw * (ph / pw);
    return { B, pw, ph, tpw, tph };
  }
  function layout() {
    if (!alive) return;
    const board = wrap.querySelector('.board');
    if (!board) return;
    ps = calcSizes();
    board.style.width = ps.B + 'px';
    board.style.height = ps.B + 'px';
    wrap.querySelectorAll('.tray .piece:not(.placed)').forEach(p => {
      if (!p.classList.contains('drag')) {
        p.style.width = ps.tpw + 'px';
        p.style.height = ps.tph + 'px';
      }
    });
  }
  function build() {
    if (!alive) return;
    ps = calcSizes();
    wrap.innerHTML = `<div class="board" style="width:${ps.B}px;height:${ps.B}px;grid-template-columns:repeat(${Cc},1fr);grid-template-rows:repeat(${R},1fr)"><div class="ghost" style="background-image:${bg};opacity:${L.ghost}"></div>${Array.from({ length: N }, (_, i) => `<div class="jslot" data-i="${i}"></div>`).join('')}</div><div class="tray"></div>`;
    const tray = wrap.querySelector('.tray');
    shuffle([...Array(N).keys()]).forEach(i => {
      const r = Math.floor(i / Cc), c = i % Cc;
      const p = h(`<div class="piece" data-i="${i}" style="width:${ps.tpw}px;height:${ps.tph}px;background-image:${bg};background-size:${Cc * 100}% ${R * 100}%;background-position:${Cc > 1 ? c / (Cc - 1) * 100 : 0}% ${R > 1 ? r / (R - 1) * 100 : 0}%"></div>`);
      tray.appendChild(p); drag(p);
    });
    wrap.querySelectorAll('.jslot').forEach(s => s.onclick = () => { if (sel) tryPlace(sel, s); });
  }
  function tryPlace(p, slot) {
    if (slot.firstChild) return false;
    if (+slot.dataset.i === +p.dataset.i) {
      p.classList.remove('sel', 'drag'); p.classList.add('placed'); p.style.cssText += `;width:100%;height:100%;position:static;left:auto;top:auto`;
      slot.appendChild(p); sel = null; placed++; sfx.ok(); api.dots(N, placed);
      if (placed === N) { wrap.querySelector('.ghost').style.opacity = 0; api.good('Картинка собрана! Какая красота!'); api.done(0); }
      return true;
    } else { api.bad('Этот кусочек живёт в другом месте.'); return false; }
  }
  function drag(p) {
    let sx, sy, moved = false, ph0, dragId = null;
    p.addEventListener('pointerdown', e => {
      if (p.classList.contains('placed') || dragId !== null || (e.button && e.button !== 0)) return;
      e.preventDefault();
      dragId = e.pointerId;
      try { p.setPointerCapture(e.pointerId); } catch (err) {}
      sx = e.clientX; sy = e.clientY; moved = false;
      ph0 = h(`<div style="width:${p.style.width};height:${p.style.height}"></div>`);
    });
    p.addEventListener('pointermove', e => {
      if (sx == null || e.pointerId !== dragId) return;
      if (!moved && Math.hypot(e.clientX - sx, e.clientY - sy) > 8) { moved = true; p.parentNode.insertBefore(ph0, p); p.classList.add('drag'); p.style.width = ps.pw + 'px'; p.style.height = ps.ph + 'px'; }
      if (moved) { p.style.left = (e.clientX - ps.pw / 2) + 'px'; p.style.top = (e.clientY - ps.ph / 2) + 'px'; }
    });
    const end = e => {
      if (sx == null || e.pointerId !== dragId) return;
      const cancelled = e.type === 'pointercancel' || e.type === 'lostpointercapture';
      sx = null; dragId = null;
      if (!moved) {
        if (!cancelled) { wrap.querySelectorAll('.piece.sel').forEach(x => x.classList.remove('sel')); sel = p; p.classList.add('sel'); sfx.tap(); api.say('Теперь нажми на место, куда положить кусочек.', { silent: true }); }
        return;
      }
      const target = cancelled ? null : [...wrap.querySelectorAll('.jslot')].find(s => { const r = s.getBoundingClientRect(); return e.clientX > r.left && e.clientX < r.right && e.clientY > r.top && e.clientY < r.bottom; });
      const ok = target ? tryPlace(p, target) : false;
      if (!ok) { p.classList.remove('drag'); p.style.width = ps.tpw + 'px'; p.style.height = ps.tph + 'px'; p.style.left = p.style.top = ''; }
      if (ph0 && ph0.parentNode) ph0.parentNode.removeChild(ph0);
    };
    p.addEventListener('pointerup', end);
    p.addEventListener('pointercancel', end);
    p.addEventListener('lostpointercapture', end);
  }
  api.dots(N, 0);
  api.onHint(() => { const g = wrap.querySelector('.ghost'); if (g) { g.style.opacity = .6; if (hintT) clearTimeout(hintT); hintT = setTimeout(() => { if (alive) g.style.opacity = L.ghost; }, 1500); } api.say('Смотри, какая картинка должна получиться!', { silent: true }); });
  const ro = typeof ResizeObserver === 'function' ? new ResizeObserver(layout) : null;
  if (ro) ro.observe(stage);
  window.addEventListener('resize', layout);
  requestAnimationFrame(build);
  return () => { alive = false; if (hintT) clearTimeout(hintT); if (ro) ro.disconnect(); window.removeEventListener('resize', layout); };
};

/* ---- PUZZLE: maze ---- */
RUN.maze = (stage, L, api) => {
  const n = L.n; const walls = []; // walls[y][x] = {n,e,s,w}
  for (let y = 0; y < n; y++) { walls.push([]); for (let x = 0; x < n; x++) walls[y].push({ n: 1, e: 1, s: 1, w: 1 }); }
  const seen = new Set(['0,0']), st = [[0, 0]];
  const D = [[0, -1, 'n', 's'], [1, 0, 'e', 'w'], [0, 1, 's', 'n'], [-1, 0, 'w', 'e']];
  while (st.length) { const [x, y] = st[st.length - 1]; const nb = shuffle(D).filter(([dx, dy]) => { const a = x + dx, b = y + dy; return a >= 0 && b >= 0 && a < n && b < n && !seen.has(a + ',' + b); });
    if (!nb.length) { st.pop(); continue; } const [dx, dy, w1, w2] = nb[0]; walls[y][x][w1] = 0; walls[y + dy][x + dx][w2] = 0; seen.add((x + dx) + ',' + (y + dy)); st.push([x + dx, y + dy]); }
  const wrap = h(`<div class="maze-wrap"><canvas></canvas><div class="arrows"><span></span><button data-d="0">⬆️</button><span></span><button data-d="3">⬅️</button><button data-d="2">⬇️</button><button data-d="1">➡️</button></div></div>`);
  stage.appendChild(wrap);
  const cv = wrap.querySelector('canvas'), ctx = cv.getContext('2d');
  // BFS shortest path from (0,0) to (n-1,n-1)
  const shortestLen = (() => {
    const q = [[0, 0, 0]], vis = new Set(['0,0']);
    while (q.length) {
      const [cx, cy, dist] = q.shift();
      if (cx === n - 1 && cy === n - 1) return dist;
      for (const [dx, dy, w] of D) {
        if (walls[cy][cx][w]) continue;
        const nx = cx + dx, ny = cy + dy, k = nx + ',' + ny;
        if (nx >= 0 && ny >= 0 && nx < n && ny < n && !vis.has(k)) { vis.add(k); q.push([nx, ny, dist + 1]); }
      }
    }
    return n * 2;
  })();
  let pos = [0, 0], trail = [[0, 0]], steps = 0, S, cell, won = false;
  const imgs = {}; ['fox', 'kolobok'].forEach(k => { const im = new Image(); im.onload = draw; im.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(CH[k].svg); imgs[k] = im; });
  function size() {
    const r = stage.getBoundingClientRect();
    const isWide = r.width > r.height * 1.25;
    wrap.classList.toggle('wide', isWide);
    S = isWide
      ? Math.max(140, Math.min(460, Math.floor(Math.min(r.width - 190, r.height - 16))))
      : Math.max(160, Math.min(460, Math.floor(Math.min(r.width - 24, r.height - 200))));
    const dpr = window.devicePixelRatio || 1;
    cv.width = S * dpr; cv.height = S * dpr;
    cv.style.width = cv.style.height = S + 'px';
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    cell = S / n; draw();
  }
  function draw() {
    if (!cell) return; ctx.fillStyle = '#E9F7E4'; ctx.fillRect(0, 0, S, S);
    ctx.strokeStyle = 'rgba(242,169,0,.45)'; ctx.lineWidth = cell * .3; ctx.lineCap = 'round'; ctx.lineJoin = 'round'; ctx.beginPath(); trail.forEach(([x, y], i) => { const px = (x + .5) * cell, py = (y + .5) * cell; i ? ctx.lineTo(px, py) : ctx.moveTo(px, py); }); ctx.stroke();
    ctx.strokeStyle = '#5B8C3A'; ctx.lineWidth = Math.max(4, cell * .1);
    for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) { const w = walls[y][x], X0 = x * cell, Y0 = y * cell; ctx.beginPath();
      if (w.n) { ctx.moveTo(X0, Y0); ctx.lineTo(X0 + cell, Y0); } if (w.w) { ctx.moveTo(X0, Y0); ctx.lineTo(X0, Y0 + cell); }
      if (y === n - 1 && w.s) { ctx.moveTo(X0, Y0 + cell); ctx.lineTo(X0 + cell, Y0 + cell); } if (x === n - 1 && w.e) { ctx.moveTo(X0 + cell, Y0); ctx.lineTo(X0 + cell, Y0 + cell); } ctx.stroke(); }
    const pad = cell * .08;
    if (imgs.kolobok.complete) ctx.drawImage(imgs.kolobok, (n - 1) * cell + pad, (n - 1) * cell + pad, cell - 2 * pad, cell - 2 * pad);
    if (imgs.fox.complete) ctx.drawImage(imgs.fox, pos[0] * cell + pad, pos[1] * cell + pad, cell - 2 * pad, cell - 2 * pad);
  }
  function move(d) {
    if (won) return false; const [dx, dy, w] = D[d]; const [x, y] = pos;
    if (walls[y][x][w]) return false;
    pos = [x + dx, y + dy]; steps++;
    const prev = trail[trail.length - 2]; if (prev && prev[0] === pos[0] && prev[1] === pos[1]) trail.pop(); else trail.push(pos);
    sfx.tap(); draw();
    if (pos[0] === n - 1 && pos[1] === n - 1) { won = true; api.dots(1, 1); api.good('Лисичка нашла Колобка! Ура!'); api.done(0, Math.floor(Math.max(0, steps - shortestLen) / 3)); }
    return true;
  }
  wrap.querySelectorAll('.arrows button').forEach(b => b.onclick = () => move(+b.dataset.d));
  let dragId = null;
  cv.addEventListener('pointerdown', e => {
    if (dragId !== null || (e.button && e.button !== 0)) return;
    dragId = e.pointerId;
    try { cv.setPointerCapture(e.pointerId); } catch (err) {}
  });
  cv.addEventListener('pointermove', e => {
    if (e.pointerId !== dragId) return;
    const r = cv.getBoundingClientRect(); const cx = Math.floor((e.clientX - r.left) / cell), cy = Math.floor((e.clientY - r.top) / cell);
    const dx = cx - pos[0], dy = cy - pos[1];
    if (Math.abs(dx) + Math.abs(dy) === 1) { const d = D.findIndex(v => v[0] === dx && v[1] === dy); move(d); }
  });
  const endDrag = e => { if (e.pointerId === dragId) dragId = null; };
  cv.addEventListener('pointerup', endDrag);
  cv.addEventListener('pointercancel', endDrag);
  cv.addEventListener('lostpointercapture', endDrag);
  const key = e => { const m = { ArrowUp: 0, ArrowRight: 1, ArrowDown: 2, ArrowLeft: 3 }[e.key]; if (m != null) { e.preventDefault(); move(m); } };
  const ro = typeof ResizeObserver === 'function' ? new ResizeObserver(size) : null;
  if (ro) ro.observe(stage);
  window.addEventListener('keydown', key); window.addEventListener('resize', size);
  api.dots(1, 0); requestAnimationFrame(size);
  // подсказка: показываем правильный следующий шаг (BFS)
  api.onHint(() => {
    const prevMap = {}; const q = [pos]; const k = p => p.join(','); prevMap[k(pos)] = null;
    while (q.length) { const [x, y] = q.shift(); if (x === n - 1 && y === n - 1) break; D.forEach(([dx, dy, w]) => { if (!walls[y][x][w]) { const np = [x + dx, y + dy]; if (!(k(np) in prevMap)) { prevMap[k(np)] = [x, y]; q.push(np); } } }); }
    let c = [n - 1, n - 1], path = []; while (c && k(c) !== k(pos)) { path.unshift(c); c = prevMap[k(c)]; }
    draw(); ctx.fillStyle = 'rgba(122,108,240,.5)'; path.slice(0, 3).forEach(([x, y]) => { ctx.beginPath(); ctx.arc((x + .5) * cell, (y + .5) * cell, cell * .16, 0, 7); ctx.fill(); });
    api.say('Фиолетовые точки показывают дорогу!', { silent: true });
  });
  return () => { if (ro) ro.disconnect(); window.removeEventListener('keydown', key); window.removeEventListener('resize', size); };
};

/* ---- MATH runners (Ёжик) ---- */
const MATH_EMOJI = ['🍎', '🍄', '🌰', '🌼', '⭐', '🐝', '🍐', '🍓'];
const NUM_TALE = {
  1: 'Один — как стройная ёлочка или карандашик.',
  2: 'Два — как красивый лебедь на воде.',
  3: 'Три — как два горбика у верблюда.',
  4: 'Четыре — как перевёрнутый стульчик.',
  5: 'Пять — как весёлая ладошка: пять пальчиков!',
  6: 'Шесть — как замочек с круглым пузиком внизу.',
  7: 'Семь — как флажок на палочке или кочерга.',
  8: 'Восемь — как два бублика, один на другом.',
  9: 'Девять — как шарик на ниточке.',
  10: 'Десять — единичка и круглый нолик, две ладошки!'
};
function mathChoices(ans, min, max) {
  const set = new Set([ans]);
  const deltas = shuffle([-2, -1, 1, 2, -3, 3]);
  for (const d of deltas) {
    if (set.size >= 3) break;
    const v = ans + d;
    if (v >= min && v <= max) set.add(v);
  }
  let f = min;
  while (set.size < 3) { if (!set.has(f)) set.add(f); f++; }
  return [...set];
}
RUN.numintro = (stage, L, api) => {
  const em = MATH_EMOJI[rnd(MATH_EMOJI.length)];
  return introCards(stage, api, L.nums, n => {
    const items = Array.from({ length: n }, () => `<span>${em}</span>`).join('');
    const box = n > 5 ? `<div class="ten-frame">${Array.from({ length: 10 }, (_, i) => `<div class="tf-cell ${i < n ? 'filled' : ''}">${i < n ? em : ''}</div>`).join('')}</div>` : `<div class="math-group">${items}</div>`;
    return `<div class="letter-big">${n}</div>${box}`;
  }, n => ({ text: NUM_TALE[n] || `Это цифра ${n}`, speak: `${n}. ${NUM_TALE[n] || ''}` }), () => {
    const order = shuffle(L.nums);
    const tasks = order.map(n => {
      const opts = mathChoices(n, Math.min(...L.nums), Math.max(...L.nums));
      return { prompt: `Найди цифру ${n}`, speak: `Найди цифру ${n}`, top: listenBtn(), listen: `${n}`, options: opts.map(v => ({ html: v, txt: 1, correct: v === n })) };
    });
    return choiceTasks(stage, api, tasks);
  });
};
RUN.count = (stage, L, api) => {
  const pool = shuffle(Array.from({ length: L.max - L.min + 1 }, (_, i) => L.min + i));
  const counts = [];
  for (let i = 0; i < L.rounds; i++) counts.push(pool[i % pool.length]);
  const tasks = counts.map((n, ri) => {
    const em = MATH_EMOJI[(ri + rnd(3)) % MATH_EMOJI.length];
    const items = L.max > 5
      ? `<div class="ten-frame">${Array.from({ length: 10 }, (_, i) => `<div class="tf-cell ${i < n ? 'filled math-item' : ''}">${i < n ? em : ''}</div>`).join('')}</div>`
      : `<div class="math-group">${Array.from({ length: n }, () => `<span class="math-item">${em}</span>`).join('')}</div>`;
    const opts = mathChoices(n, 1, L.max);
    return {
      prompt: 'Сколько здесь картинок? Посчитай!',
      speak: 'Посчитай, сколько здесь картинок, и нажми нужную цифру.',
      small: true,
      display: items,
      options: opts.map(v => ({ html: v, txt: 1, correct: v === n })),
      praise: `Верно! Здесь ${n}!`,
      hint: `Давай посчитаем вместе: их ${n}!`
    };
  });
  let countTimers = [];
  const clearCount = () => { countTimers.forEach(clearTimeout); countTimers = []; };
  const stopChoice = choiceTasks(stage, api, tasks, { onStep: clearCount });
  const origHint = api.onHint;
  // Переопределяем подсказку только если пользователь жмёт лампочку: нумеруем элементы по порядку
  const prevOnHint = () => {
    clearCount();
    const els = stage.querySelectorAll('.math-item');
    els.forEach(el => { el.classList.remove('hi'); const b = el.querySelector('.math-num'); if (b) b.remove(); });
    els.forEach((el, i) => {
      const t = setTimeout(() => {
        el.classList.add('hi');
        const num = h(`<span class="math-num">${i + 1}</span>`);
        el.appendChild(num);
        sfx.tap();
      }, i * 280);
      countTimers.push(t);
    });
    const right = stage.querySelector('.opt[data-ok="1"]');
    if (right) { right.classList.remove('pulse'); void right.offsetWidth; right.classList.add('pulse'); }
    if (els.length) api.say(`Считаем вместе! Всего ${els.length}.`, { rate: RATE.hint });
  };
  origHint(prevOnHint);
  return () => { clearCount(); if (stopChoice) stopChoice(); };
};
RUN.compare = (stage, L, api) => {
  const kinds = shuffle(['>', '<', '=', '>', '<', '=']).slice(0, L.rounds);
  const lo = Math.max(1, L.min || 1);
  const hi = Math.max(lo + 1, L.max || 5);
  const isNum = !!L.numeric;
  const tasks = kinds.map((sign, ri) => {
    const em = MATH_EMOJI[ri % MATH_EMOJI.length];
    let a, b;
    if (sign === '=') { a = lo + rnd(hi - lo + 1); b = a; }
    else if (sign === '>') { a = (lo + 1) + rnd(Math.max(1, hi - lo)); b = lo + rnd(Math.max(1, a - lo)); }
    else { b = (lo + 1) + rnd(Math.max(1, hi - lo)); a = lo + rnd(Math.max(1, b - lo)); }
    const boxHtml = n => isNum
      ? `<div class="math-num-box">${n}</div>`
      : `<div class="cmp-box">${Array.from({ length: n }, () => `<span>${em}</span>`).join('')}</div>`;
    return {
      prompt: 'Поставь знак: больше, меньше или равно?',
      speak: isNum ? 'Сравни два числа: слева больше, меньше или равно?' : 'Сравни две кучки: слева больше, меньше или поровну?',
      small: true,
      display: `<div class="cmp-row">${boxHtml(a)}<div class="cmp-mid">?</div>${boxHtml(b)}</div>`,
      options: [
        { html: '<span>&gt;</span><small>больше</small>', txt: 1, cls: 'cmp-opt', correct: sign === '>' },
        { html: '<span>=</span><small>равно</small>', txt: 1, cls: 'cmp-opt', correct: sign === '=' },
        { html: '<span>&lt;</span><small>меньше</small>', txt: 1, cls: 'cmp-opt', correct: sign === '<' }
      ],
      praise: sign === '=' ? `Верно! ${a} равно ${b}!` : `Верно! ${a} ${sign === '>' ? 'больше' : 'меньше'} ${b}!`,
      hint: isNum ? `Подумай, какое число больше: ${a} или ${b}. Клювик знака смотрит туда, где меньше!` : `Слева ${a}, а справа ${b}. Клювик знака смотрит туда, где меньше!`
    };
  });
  return choiceTasks(stage, api, tasks);
};
RUN.neighbors = (stage, L, api) => {
  const lo = Math.max(1, L.min || 1);
  const hi = Math.max(lo + 3, L.max || 10);
  const tasks = Array.from({ length: L.rounds }, () => {
    const start = lo + rnd(Math.max(1, hi - lo - 2));
    const seq = [start, start + 1, start + 2, start + 3];
    const missIdx = rnd(4);
    const ans = seq[missIdx];
    const opts = mathChoices(ans, lo, hi);
    return {
      prompt: 'Какая цифра спряталась?',
      speak: 'Посчитай по порядку и найди, какая цифра спряталась.',
      small: true,
      display: `<div class="num-row">${seq.map((v, i) => `<div class="num-tile ${i === missIdx ? 'q' : ''}">${i === missIdx ? '?' : v}</div>`).join('')}</div>`,
      options: opts.map(v => ({ html: v, txt: 1, correct: v === ans })),
      praise: `Точно! Это ${ans}!`,
      hint: `Назови числа по порядку: ${seq.map((v, i) => i === missIdx ? 'сколько' : v).join(', ')}?`
    };
  });
  return choiceTasks(stage, api, tasks);
};
RUN.mathops = (stage, L, api) => {
  const tasks = Array.from({ length: L.rounds }, (_, ri) => {
    const em = MATH_EMOJI[ri % MATH_EMOJI.length];
    const op = L.op === 'mix' ? (ri % 2 === 0 ? '+' : '-') : L.op;
    if (op === '+') {
      const loS = Math.max(2, L.minSum || 2);
      const hiS = Math.max(loS, L.maxSum || 5);
      const sum = loS + rnd(hiS - loS + 1);
      const a = sum > 10 ? 2 + rnd(sum - 3) : 1 + rnd(sum - 1);
      const b = sum - a;
      const g = n => `<div class="math-group">${Array.from({ length: n }, () => `<span>${em}</span>`).join('')}</div>`;
      const visual = sum > 10
        ? `<div class="math-ops-row"><div class="math-num-box">${a}</div><span class="math-plus">+</span><div class="math-num-box">${b}</div><span class="math-plus">=</span><div class="math-num-box q">?</div></div>`
        : `<div style="display:flex;flex-direction:column;align-items:center;gap:12px"><div class="math-ops-row">${g(a)}<span class="math-plus">+</span>${g(b)}</div><div class="math-eq">${a} + ${b} = <span class="q">?</span></div></div>`;
      const opts = mathChoices(sum, Math.max(1, loS - 2), hiS);
      return {
        prompt: `Сколько будет ${a} + ${b}?`,
        speak: `Сколько будет ${a} плюс ${b}?`,
        small: true,
        display: visual,
        options: opts.map(v => ({ html: v, txt: 1, correct: v === sum })),
        praise: `Верно! ${a} плюс ${b} равно ${sum}!`,
        hint: sum > 10 ? `Прибавь к ${Math.max(a, b)} ещё ${Math.min(a, b)}: получится ${sum}!` : `Посчитай все картинки вместе: их ${sum}!`
      };
    }
    const loN = Math.max(2, L.minNum || 2);
    const hiN = Math.max(loN, L.maxNum || 5);
    const a = loN + rnd(hiN - loN + 1);
    const b = a > 10 ? 2 + rnd(a - 3) : 1 + rnd(a - 1);
    const ans = a - b;
    const visual = a > 10
      ? `<div class="math-ops-row"><div class="math-num-box">${a}</div><span class="math-plus">−</span><div class="math-num-box">${b}</div><span class="math-plus">=</span><div class="math-num-box q">?</div></div>`
      : `<div style="display:flex;flex-direction:column;align-items:center;gap:12px"><div class="math-group">${Array.from({ length: a }, (_, i) => `<span class="math-item ${i >= ans ? 'crossed' : ''}">${em}</span>`).join('')}</div><div class="math-eq">${a} − ${b} = <span class="q">?</span></div></div>`;
    const opts = mathChoices(ans, 0, hiN);
    return {
      prompt: `Сколько останется: ${a} − ${b}?`,
      speak: `Было ${a}, убрали ${b}. Сколько осталось?`,
      small: true,
      display: visual,
      options: opts.map(v => ({ html: v, txt: 1, correct: v === ans })),
      praise: `Правильно! Осталось ${ans}!`,
      hint: a > 10 ? `Отсчитай от ${a} назад ${b} ${ruPlural(b, 'раз', 'раза', 'раз')}: получится ${ans}.` : `Посчитай только те картинки, которые НЕ зачёркнуты: их ${ans}.`
    };
  });
  return choiceTasks(stage, api, tasks);
};
RUN.compose = (stage, L, api) => {
  let k = 0, busy = false, alive = true;
  const wrap = h('<div class="center"></div>'); stage.appendChild(wrap);
  function show() {
    busy = false;
    const target = L.targets[k];
    const noFrame = !!(L.noFrame || target > 10);
    const have = target >= 5 ? 2 + rnd(target - 3) : 1 + rnd(target - 1);
    const need = target - have;
    const em = MATH_EMOJI[k % MATH_EMOJI.length];
    const opts = shuffle(mathChoices(need, 1, Math.min(target - 1, Math.max(need + 3, target))));
    api.dots(L.targets.length, k);
    if (noFrame) {
      wrap.innerHTML = `<div class="math-ops-row"><div class="math-num-box">${have}</div><span class="math-plus">+</span><div class="math-num-box q" id="cq">?</div><span class="math-plus">=</span><div class="math-num-box">${target}</div></div><div class="options">${opts.map(v => `<button class="opt txt" data-v="${v}" data-ok="${v === need ? 1 : 0}">${v}</button>`).join('')}</div>`;
    } else {
      wrap.innerHTML = `<div class="ten-frame" style="grid-template-columns:repeat(${Math.min(5, target)},minmax(42px,54px))">${Array.from({ length: target }, (_, i) => `<div class="tf-cell ${i < have ? 'filled' : ''}">${i < have ? em : ''}</div>`).join('')}</div><div class="math-eq">${have} + <span class="q" id="cq">?</span> = ${target}</div><div class="options">${opts.map(v => `<button class="opt txt" data-v="${v}" data-ok="${v === need ? 1 : 0}">${v}</button>`).join('')}</div>`;
    }
    api.say(`Сколько не хватает до ${target}?`, { speak: `У нас есть ${have}. Сколько не хватает, чтобы стало ${target}?` });
    wrap.querySelectorAll('.opt').forEach(b => b.onclick = async () => {
      if (busy) return;
      const v = +b.dataset.v;
      if (v === need) {
        busy = true;
        b.classList.add('right');
        const q = $('#cq', wrap); if (q) { q.textContent = need; q.style.borderStyle = 'solid'; }
        if (!noFrame) wrap.querySelectorAll('.tf-cell:not(.filled)').forEach(cell => { cell.classList.add('added'); cell.textContent = em; });
        await api.good(`Умница! ${have} и ${need} — это ${target}!`);
        if (!alive) return;
        await sleep(settings.voice ? 320 : 800);
        if (!alive) return;
        k++;
        if (k < L.targets.length) show();
        else { api.dots(L.targets.length, L.targets.length); api.done(0); }
      } else {
        b.classList.remove('wrong'); void b.offsetWidth; b.classList.add('wrong');
        api.bad(noFrame ? `Отсчитай от ${have} до ${target} — сколько шагов получилось?` : 'Посчитай пустые клеточки — их как раз столько, сколько нужно!');
      }
    });
  }
  api.onHint(() => {
    const right = wrap.querySelector('.opt[data-ok="1"]');
    if (right) { right.classList.remove('pulse'); void right.offsetWidth; right.classList.add('pulse'); }
    const target = L.targets[k];
    const noFrame = !!(L.noFrame || target > 10);
    if (noFrame) {
      const needVal = +(right && right.dataset.v) || 0;
      api.say(`Подсказка: прибавь ${needVal}, чтобы получилось ${target}.`, { rate: RATE.hint });
    } else {
      const empty = wrap.querySelectorAll('.tf-cell:not(.filled)').length;
      api.say(`Посчитай пустые клеточки: их ${empty}.`, { rate: RATE.hint });
    }
  });
  show();
  return () => { alive = false; };
};
if (window.KBReading && typeof KBReading.registerRunners === 'function') {
  KBReading.registerRunners(RUN, { h, $, shuffle, rnd, sleep, speak, sfx, RATE, settings, curProfile, saveProfiles, choiceTasks, listenBtn, sylSpeak, renderPic });
}

/* ---------- PARENTS ---------- */
function parents() {
  const p = curProfile();
  if (!p) return go(profileEditorScreen, { firstRun: true });
  setHero('kolobok');
  const secs = activeSections();
  const totalLessons = SECTIONS.reduce((sum, s) => sum + LESSONS[s.id].length, 0);
  const per = secs.map(s => `<div><b>${doneCount(s.id, 'autogen', p)}/${TRAIL_LEN}</b>${s.name.split(' ')[0]}</div>`).join('');
  const est = KBEngine.estimateAge(p);
  const confText = { none: 'Нет данных', low: 'Предварительно', medium: 'Средняя точность', high: 'Высокая точность' }[est.confidence] || '';
  const profRows = profiles.map(pr => {
    const isAct = pr.id === p.id;
    return `<div class="p-prof-row ${isAct ? 'on' : ''}">
      <button type="button" class="p-prof-main" data-sw="${esc(pr.id)}">
        ${chEl(pr.avatar, 'p-prof-av', pr.outfit)}
        <span><b>${esc(pr.name)}${isAct ? ' · активен' : ''}</b><small>★ ${totalStars(pr)} · ${pr.stats.lessons || 0} зан.</small></span>
      </button>
      <div class="p-prof-acts">
        <button type="button" class="icon-btn sm" data-ed="${esc(pr.id)}" aria-label="Изменить">✎</button>
        <button type="button" class="icon-btn sm del" data-del="${esc(pr.id)}" aria-label="Удалить">✕</button>
      </div>
    </div>`;
  }).join('');
  const pluralGames = n => {
    const m10 = n % 10, m100 = n % 100;
    if (m10 === 1 && m100 !== 11) return `${n} игра`;
    if (m10 >= 2 && m10 <= 4 && (m100 < 10 || m100 >= 20)) return `${n} игры`;
    return `${n} игр`;
  };
  const skillBars = secs.map(s => {
    const sc = est.sections[s.id] || { pct: 35, level: KBEngine.levelOf(KBEngine.DEFAULT_START_SKILL), group: '5-6', count: 0 };
    const gShort = (KBEngine.AGE_GROUPS[sc.group] && KBEngine.AGE_GROUPS[sc.group].short) || sc.group;
    return `<div class="skill-row">
      <div class="skill-head"><span>${s.name}</span><b>Ур. ${sc.level} · ~${gShort} лет · ${pluralGames(sc.count)}</b></div>
      <div class="skill-bar"><i style="width:${Math.max(8, sc.pct)}%;background:${s.hex}"></i></div>
    </div>`;
  }).join('');
  const estMainText = est.years != null ? `~${est.years.toFixed(1).replace('.', ',')} года` : '—';
  const estSubText = est.ready
    ? `${KBEngine.AGE_GROUPS[est.group].label} · ${confText} (${est.count} зан.)`
    : (est.count > 0 ? `Сыграйте ещё ${est.needed} зан. для точного прогноза` : 'Пройдите 3 занятия для расчёта');
  const sessLabelHtml = () => `В этом сеансе: <b>${fmtSess(sessionTimer.sec)}</b>${settings.limit ? ' / ' + fmtSess(settings.limit * 60) : ' (без лимита)'}`;
  const radarCardHtml = (settings.featOutfits && window.KBModules)
    ? `<div class="p-card"><h3>Карта навыков и перенос профилей</h3>${KBModules.renderSkillRadarSvg(p)}${KBModules.renderTransferHtml()}</div>`
    : '';

  const el = h(`<div class="screen"><div class="top"><button class="icon-btn" id="bk" aria-label="Назад">${IC.back}</button><h1>Для взрослых<small>Профили, аналитика и настройки</small></h1></div><div class="scroll">
  <div class="p-card">
    <h3>Профили детей</h3>
    <div class="p-prof-list">${profRows}</div>
    <button type="button" class="big-btn ghost" id="addChild" style="width:100%;margin-top:10px;font-size:15px;padding:10px 14px">＋ Добавить ребёнка</button>
  </div>
  <div class="p-card">
    <h3>Прогнозируемый возраст · ${esc(p.name)}</h3>
    <div class="age-compare">
      <div><small>Текущий уровень</small><b>Ур. ${est.avgLevel} из 6</b></div>
      <div class="pred ${est.ready ? 'ready' : ''}"><small>Прогноз возраста</small><b>${estMainText}</b><span>${estSubText}</span></div>
    </div>
    <div class="skill-bars">${skillBars}</div>
    <p style="margin:8px 0 0;font-size:12.5px;color:var(--ink2)">Сложность «Умной лестницы» подстраивается автоматически после каждого занятия — выбирать возраст вручную больше не нужно.</p>
  </div>
  ${radarCardHtml}
  <div class="p-card"><h3>Прогресс · ${esc(p.name)}</h3><div class="stats">${per}</div><p style="margin-top:10px">Всего звёзд: <b>${totalStars(p)}</b> · занятий: <b>${p.stats.lessons || 0}</b> · тренировок: <b>${p.stats.endless || 0}</b> · минут: <b>${p.stats.minutes || 0}</b></p></div>
  <div class="p-card"><h3>Новые модули (по желанию)</h3>
    <p style="margin:0 0 8px;font-size:13px;color:var(--ink2)">Новые режимы выключены по умолчанию — включайте те, что хотите попробовать на главном экране.</p>
    <div class="setting"><span>🚀 Космодром с ракетой<br><small style="color:var(--ink2);font-weight:600">Звёзды наполняют топливный бак</small></span><button class="toggle ${settings.featRocket ? 'on' : ''}" data-k="featRocket" aria-label="Космодром с ракетой"></button></div>
    <div class="setting"><span>🗺️ Приключение дня<br><small style="color:var(--ink2);font-weight:600">Миссия из 3 заданий + бонус топлива</small></span><button class="toggle ${settings.featDaily ? 'on' : ''}" data-k="featDaily" aria-label="Приключение дня"></button></div>
    <div class="setting"><span>✨ Альбом наклеек<br><small style="color:var(--ink2);font-weight:600">Поляна и космос с перетаскиванием</small></span><button class="toggle ${settings.featStickers ? 'on' : ''}" data-k="featStickers" aria-label="Альбом наклеек"></button></div>
    <div class="setting"><span>🎵🌍 Музыка и окружающий мир<br><small style="color:var(--ink2);font-weight:600">+2 новых раздела на главном экране</small></span><button class="toggle ${settings.featExtraSections ? 'on' : ''}" data-k="featExtraSections" aria-label="Дополнительные разделы"></button></div>
    <div class="setting"><span>🎩 Наряды и карта навыков<br><small style="color:var(--ink2);font-weight:600">Гардероб + радар + перенос профилей</small></span><button class="toggle ${settings.featOutfits ? 'on' : ''}" data-k="featOutfits" aria-label="Наряды и карта навыков"></button></div>
  </div>
  <div class="p-card" id="vcard"><h3>Голос</h3><p id="vdesc" style="margin:0 0 10px">Встроенные голоса работают сразу и без интернета. Нажми на любой — услышишь пример и он станет основным.</p><div class="setting" style="margin-bottom:8px">Громкость<div class="seg" id="voiceVolSeg">${[[0.4, 'Тихо'], [0.7, 'Средне'], [1.0, 'Громко']].map(([v, lbl]) => `<button data-vv="${v}" class="${Math.abs((settings.voiceVol ?? 1.0) - v) < 0.12 ? 'on' : ''}">${lbl}</button>`).join('')}</div></div><div class="vlist" id="vlist"></div><p id="vhint" style="margin:10px 0 0;font-size:12.5px;color:var(--ink2);display:none">Голос устройства (TTS) используется как запасной — например, чтобы прочитать необычное имя ребёнка.</p></div>
  <div class="p-card" id="mcard"><h3>Фоновая музыка (классика)</h3>
    <p style="margin:0 0 8px">Мягкая музыкальная шкатулка, встроенная прямо в приложение (работает офлайн). Во время речи героев музыка сама становится тише.</p>
    <div class="setting">Фоновая музыка<button class="toggle ${settings.music ? 'on' : ''}" data-k="music" aria-label="Фоновая музыка"></button></div>
    <div class="setting">Громкость<div class="seg" id="volSeg">${[[0.12, 'Тихо'], [0.22, 'Средне'], [0.34, 'Ярко']].map(([v, lbl]) => `<button data-v="${v}" class="${Math.abs((settings.musicVol || 0.22) - v) < 0.05 ? 'on' : ''}">${lbl}</button>`).join('')}</div></div>
    <div class="vlist" id="mlist" style="margin-top:8px">
      <button type="button" class="vrow music-row ${settings.musicTrack === 'auto' ? 'on' : ''}" data-tr="auto"><b>Все по очереди</b><small>Моцарт, Чайковский, Бах</small></button>
      ${(window.KBMusic ? KBMusic.TRACKS : []).map(tr => `<button type="button" class="vrow music-row ${settings.musicTrack === tr.id ? 'on' : ''}" data-tr="${esc(tr.id)}"><b>${esc(tr.composer)} — ${esc(tr.title)}</b><small>${esc(tr.mood)}</small></button>`).join('')}
    </div>
  </div>
  <div class="p-card"><h3>Настройки</h3>
    <div class="setting">Голос персонажей<button class="toggle ${settings.voice ? 'on' : ''}" data-k="voice" aria-label="Голос"></button></div>
    <div class="setting">Звуки<button class="toggle ${settings.sound ? 'on' : ''}" data-k="sound" aria-label="Звуки"></button></div>
    <div class="setting">Лимит за сеанс<div class="seg" id="limSeg">${[5, 10, 15, 20, 0].map(v => `<button data-l="${v}" class="${settings.limit === v ? 'on' : ''}">${v ? v + ' мин' : 'нет'}</button>`).join('')}</div></div>
    <div class="setting">Перерыв (автосброс)<div class="seg" id="brkSeg">${[10, 15, 20, 30].map(v => `<button data-b="${v}" class="${(settings.breakMin || 15) === v ? 'on' : ''}">${v} мин</button>`).join('')}</div></div>
    <div class="setting">Подсветка слогов<div class="seg" id="sylSeg">${[['auto', 'Авто'], ['on', 'Вкл'], ['off', 'Выкл']].map(([v, lbl]) => `<button data-sy="${v}" class="${(settings.readSyllables || 'auto') === v ? 'on' : ''}">${lbl}</button>`).join('')}</div></div>
    <div class="setting"><span id="sessInfo">${sessLabelHtml()}</span><button type="button" class="big-btn ghost" id="rsTimer" style="font-size:13px;padding:6px 12px">Сбросить таймер</button></div>
    <div class="setting">Сбросить прогресс (${esc(p.name)})<button class="big-btn ghost" id="rs" style="font-size:14px;padding:8px 14px">Сбросить</button></div>
  </div>
  <div class="p-card"><h3>Как устроено приложение</h3><p>Пять разделов и адаптивная авто-тропинка из 8 свежих сгенерированных заданий на каждый раздел (с опорой на банк из ${totalLessons}+ шаблонов). Сложность автоматически подстраивается под возраст и успехи ребёнка, а заработанные звёзды сохраняются при обновлении маршрута. Персонажи (Колобок, Зайка, Мишутка, Совушка, Лисичка, Ёжик) озвучивают задания встроенными HD-голосами, хвалят и подсказывают.</p>
  <ul><li><b>Ловкие пальчики</b> — обводка дорожек, букв и цифр: подготовка руки к письму.</li>
  <li><b>Умная зарядка</b> — нейрогимнастика вместе со взрослым и экранные игры на память, внимание и координацию двух рук (на ПК в «Две ладошки» работают клавиши A/← и L/→).</li>
  <li><b>Читаем по слогам</b> — по логике слогового метода Н. С. Жуковой: гласные → слияние → слоги → слова → фразы и новые согласные.</li>
  <li><b>Пазлы и логика</b> — пазлы от 4 до 12 частей, закономерности, силуэты, классификация и лабиринты.</li>
  <li><b>Счёт и математика</b> — знакомство с цифрами, счёт до 10, сравнение, соседи числа, состав числа, сложение и вычитание с Ёжиком (в сложном режиме — до 20).</li></ul></div>
  <div class="p-card"><h3>На чём основано</h3><ul>
  <li>Принципы «четырёх столпов» из науки об обучении: ребёнок активно думает, не отвлекается на лишнее, учится осмысленно и в общении со взрослым (<a href="https://pubmed.ncbi.nlm.nih.gov/25985468/" target="_blank" rel="noopener">Hirsh-Pasek и др., 2015</a>). Поэтому здесь нет рекламы, покупок и мигающих отвлечений.</li>
  <li>Слоговой принцип обучения чтению Н. С. Жуковой (<a href="https://logopedportal.ru/blog/tpost/f2l859tfh1-osnovnie-metodi-obucheniya-detei-chteniy" target="_blank" rel="noopener">описание метода</a>).</li>
  <li>Нейрогимнастические упражнения для межполушарного взаимодействия у дошкольников 5–7 лет (<a href="https://infourok.ru/user/listratova-natalya-petrovna1/blog/nejrogimnastika-kak-sredstvo-razvitiya-mezhpolusharnogo-vzaimodejstviya-u-detej-doshkolnogo-vozrasta-367227.html" target="_blank" rel="noopener">комплекс упражнений</a>).</li>
  <li>В исследовании детей 2–3,5 лет опыт работы с планшетом был связан с чуть лучшей мелкой моторикой; это связь, а не доказанный эффект (<a href="https://research.rug.nl/en/publications/tablet-use-in-young-children-is-associated-with-advanced-fine-mot/" target="_blank" rel="noopener">Souto и др.</a>). Рисовать карандашом всё равно нужно.</li></ul></div>
  <div class="p-card"><h3>Советы</h3><ul>
  <li>10–15 минут в день лучше, чем час раз в неделю. Встроенный лимит предложит отдых.</li>
  <li>Занимайтесь рядом: проговаривайте, хвалите усилие, а не результат («ты старался!»).</li>
  <li>После «Ловких пальчиков» повторите ту же дорожку карандашом на бумаге.</li>
  <li>В «Умной зарядке» делайте упражнения вместе — ребёнку важен пример взрослого.</li>
  <li>Если занятие трудное — вернитесь к предыдущему. Повторение — нормальная часть обучения.</li>
  ${window.AndroidApp ? '<li>Если персонажи молчат, установите русский голос: Настройки телефона → Синтез речи.</li>' : '<li>Добавьте приложение на главный экран (меню браузера → «На экран Домой»), чтобы оно открывалось как обычное и работало офлайн.</li>'}</ul></div>
  <p style="text-align:center;color:var(--ink2);font-size:12px">Персонажи нарисованы специально для приложения по мотивам русских народных сказок. Все профили хранятся только на этом устройстве.</p>
  ${verFoot()}
  </div></div>`);
  app.appendChild(el);
  $('#bk', el).onclick = () => go(home);
  $('#addChild', el).onclick = () => { sfx.tap(); go(profileEditorScreen, { onDone: () => go(parents) }); };
  el.querySelectorAll('[data-sw]').forEach(b => b.onclick = () => {
    activeProfileId = b.dataset.sw;
    saveProfiles();
    sfx.tap();
    go(parents);
  });
  el.querySelectorAll('[data-ed]').forEach(b => b.onclick = () => {
    const target = profiles.find(pr => pr.id === b.dataset.ed);
    if (target) { sfx.tap(); go(profileEditorScreen, { profile: target, onDone: () => go(parents) }); }
  });
  el.querySelectorAll('[data-del]').forEach(b => {
    let armedDel = false;
    b.onclick = () => {
      if (!armedDel) { armedDel = true; b.textContent = '?'; b.classList.add('armed'); return; }
      const hasMore = deleteProfileById(b.dataset.del);
      sfx.tap();
      if (hasMore) go(parents);
      else go(profileEditorScreen, { firstRun: true });
    };
  });

  const vcard = $('#vcard', el), vlist = $('#vlist', el), vhint = $('#vhint', el);
  const renderVoices = () => {
    vcard.style.display = '';
    const builtIn = (window.KBVoices ? KBVoices.VOICES : []);
    const activePack = settings.voicePack || 'xenia';
    let html = '';

    if (builtIn.length) {
      html += '<div class="vsub">Встроенные голоса (офлайн, HD)</div>';
      html += builtIn.map(v => `<button type="button" class="vrow voice-row ${activePack === v.id ? 'on' : ''}" data-pack="${esc(v.id)}"><b>${esc(v.name)} <span class="vbadge">HD · офлайн</span></b><small>${esc(v.desc)}</small></button>`).join('');
    }

    if (window.AndroidApp && typeof window.AndroidApp.voices === 'function') {
      vhint.style.display = '';
      let vs = [];
      try { vs = JSON.parse(window.AndroidApp.voices() || '[]'); } catch (e) {}
      if (vs.length) {
        vs.sort((a, b) => (b.inst - a.inst) || (a.net - b.net) || (b.q - a.q));
        html += '<div class="vsub">Голос устройства (системный TTS)</div>';
        html += vs.map(v => `<button type="button" class="vrow ${activePack === 'tts' && v.cur ? 'on' : ''}" data-n="${esc(v.n)}"><b>${esc(v.n)}</b><small>${[v.inst ? 'установлен' : 'не скачан', v.net ? 'нужна сеть' : 'офлайн', 'качество ' + v.q].join(' · ')}</small></button>`).join('');
      }
    } else if ('speechSynthesis' in window) {
      const ruVs = speechSynthesis.getVoices().filter(v => /ru/i.test(v.lang));
      vhint.style.display = ruVs.length ? '' : 'none';
      if (ruVs.length) {
        const curName = (ruVoice && ruVoice.name) || settings.webVoiceName || '';
        html += '<div class="vsub">Голос браузера (системный TTS)</div>';
        html += ruVs.map(v => `<button type="button" class="vrow voice-row ${activePack === 'tts' && v.name === curName ? 'on' : ''}" data-n="${esc(v.name)}"><b>${esc(v.name)}</b><small>${[v.lang, v.localService ? 'локальный' : 'сетевой'].join(' · ')}</small></button>`).join('');
      }
    } else {
      vhint.style.display = 'none';
    }

    vlist.innerHTML = html;
    vlist.querySelectorAll('[data-pack]').forEach(b => b.onclick = () => {
      const pid = b.dataset.pack;
      settings.voicePack = pid;
      saveSettings();
      if (window.KBVoices) { KBVoices.unlock(); KBVoices.warmup(pid); }
      vlist.querySelectorAll('.vrow').forEach(x => x.classList.toggle('on', x === b));
      speak('Привет! Это Колобок. Давай играть.');
    });
    vlist.querySelectorAll('[data-n]').forEach(b => b.onclick = () => {
      if (window.AndroidApp && typeof window.AndroidApp.setVoice === 'function') {
        let ok = false;
        try { ok = window.AndroidApp.setVoice(b.dataset.n); } catch (e) {}
        if (ok) { settings.voiceName = b.dataset.n; settings.voicePack = 'tts'; saveSettings(); }
        vlist.querySelectorAll('.vrow').forEach(x => x.classList.toggle('on', ok && x === b));
      } else if ('speechSynthesis' in window) {
        const ruVs = speechSynthesis.getVoices().filter(v => /ru/i.test(v.lang));
        const picked = ruVs.find(v => v.name === b.dataset.n);
        if (picked) { ruVoice = picked; settings.webVoiceName = picked.name; settings.voicePack = 'tts'; saveSettings(); }
        vlist.querySelectorAll('.vrow').forEach(x => x.classList.toggle('on', x === b));
      }
      speak('Привет! Это Колобок. Давай играть.');
    });
  };
  renderVoices();
  const sessTick = setInterval(() => {
    const si = $('#sessInfo', el);
    if (si && document.body.contains(el)) si.innerHTML = sessLabelHtml();
  }, 1000);
  let voicesCleanup = null;
  if (!window.AndroidApp && 'speechSynthesis' in window) {
    const prevChanged = speechSynthesis.onvoiceschanged;
    speechSynthesis.onvoiceschanged = () => {
      if (typeof prevChanged === 'function') prevChanged();
      pickVoice();
      if (document.body.contains(vcard)) renderVoices();
    };
    voicesCleanup = () => { speechSynthesis.onvoiceschanged = pickVoice; };
  }
  cleanup = () => {
    clearInterval(sessTick);
    if (voicesCleanup) voicesCleanup();
  };
  if (settings.featOutfits && window.KBModules) {
    KBModules.bindTransferHandlers(el, () => go(parents));
  }
  el.querySelectorAll('.toggle').forEach(t => t.onclick = () => {
    const k = t.dataset.k;
    settings[k] = !settings[k];
    t.classList.toggle('on');
    saveSettings();
    if (k === 'music' && window.KBMusic) { KBMusic.unlock(); KBMusic.setEnabled(settings.music); }
    if (k === 'featOutfits' || k === 'featExtraSections') go(parents);
  });
  el.querySelectorAll('#voiceVolSeg button').forEach(b => b.onclick = () => {
    settings.voiceVol = +b.dataset.vv;
    saveSettings();
    applyVoiceVolume();
    el.querySelectorAll('#voiceVolSeg button').forEach(x => x.classList.toggle('on', x === b));
    speak('Привет! Это Колобок. Давай играть.');
  });
  el.querySelectorAll('#volSeg button').forEach(b => b.onclick = () => {
    settings.musicVol = +b.dataset.v;
    saveSettings();
    el.querySelectorAll('#volSeg button').forEach(x => x.classList.toggle('on', x === b));
    if (window.KBMusic) { KBMusic.unlock(); KBMusic.setVolume(settings.musicVol); }
  });
  el.querySelectorAll('#mlist .vrow').forEach(b => b.onclick = () => {
    settings.musicTrack = b.dataset.tr;
    if (!settings.music) {
      settings.music = true;
      const mt = el.querySelector('.toggle[data-k="music"]');
      if (mt) mt.classList.add('on');
    }
    saveSettings();
    el.querySelectorAll('#mlist .vrow').forEach(x => x.classList.toggle('on', x === b));
    if (window.KBMusic) {
      KBMusic.unlock();
      KBMusic.setEnabled(true);
      KBMusic.setTrack(settings.musicTrack);
    }
  });
  el.querySelectorAll('#limSeg button').forEach(b => b.onclick = () => {
    settings.limit = +b.dataset.l;
    saveSettings();
    sessionTimer.unlockedUntil = 0;
    saveSessionTimer();
    el.querySelectorAll('#limSeg button').forEach(x => x.classList.toggle('on', x === b));
    const si = $('#sessInfo', el);
    if (si) si.innerHTML = sessLabelHtml();
  });
  el.querySelectorAll('#brkSeg button').forEach(b => b.onclick = () => {
    settings.breakMin = +b.dataset.b;
    saveSettings();
    el.querySelectorAll('#brkSeg button').forEach(x => x.classList.toggle('on', x === b));
    sfx.tap();
  });
  el.querySelectorAll('#sylSeg button').forEach(b => b.onclick = () => {
    settings.readSyllables = b.dataset.sy;
    saveSettings();
    sfx.tap();
    el.querySelectorAll('#sylSeg button').forEach(x => x.classList.toggle('on', x === b));
  });
  if ($('#rsTimer', el)) $('#rsTimer', el).onclick = () => {
    resetSessionTimer();
    sfx.tap();
    const si = $('#sessInfo', el);
    if (si) si.innerHTML = sessLabelHtml();
  };
  let armed = false;
  $('#rs', el).onclick = e => {
    if (!armed) { armed = true; e.target.textContent = 'Точно сбросить?'; return; }
    p.progress = {};
    p.genProgress = {};
    p.genTrailSkill = {};
    p.genSteps = {};
    p.bankedStars = 0;
    p.genSeed = { motor: 1, neuro: 1, read: 1, puzzle: 1, math: 1, musiclab: 1, world: 1 };
    p.history = [];
    p.skill = KBEngine.defaultSkill();
    p.stats = { minutes: 0, sessions: 1, lessons: 0, endless: 0 };
    delete p.rocket;
    delete p.daily;
    delete p.stickers;
    p.outfit = 'none';
    saveProfiles();
    go(parents);
  };
}

/* кнопка «Назад» на Android */
window.appBack = () => {
  if ($('#restScreen')) return true;
  const b = $('#bk');
  if (b) { b.click(); return true; }
  if (profiles.length && !$('#par')) { go(home); return true; }
  return false;
};

/* start */
document.addEventListener('gesturestart', e => e.preventDefault());
ensureProfiles();
if (window.KBModules && typeof KBModules.init === 'function') {
  KBModules.init({
    go, home, parents, lesson, curProfile, saveProfiles, totalStars, settings, saveSettings,
    sfx, speak, chEl, renderPic, CH, IC, esc, h, rnd, shuffle, verFoot, SECTIONS, ALL_SECTIONS,
    activeSections, secById, choiceTasks, RATE, sleep, KBEngine, RUN,
    getProfiles: () => profiles,
    replaceProfiles: arr => {
      profiles = arr;
      if (!profiles.some(pr => pr.id === activeProfileId)) activeProfileId = profiles[0].id;
      saveProfiles();
    }
  });
}
if (curProfile()) { curProfile().stats.sessions = (curProfile().stats.sessions || 0) + 1; saveProfiles(); }
if (window.KBMusic) {
  KBMusic.init({ enabled: settings.music, volume: settings.musicVol, track: settings.musicTrack });
  const unlockOnce = () => { KBMusic.unlock(); document.removeEventListener('pointerdown', unlockOnce); document.removeEventListener('keydown', unlockOnce); };
  document.addEventListener('pointerdown', unlockOnce, { passive: true });
  document.addEventListener('keydown', unlockOnce, { passive: true });
}
applyVoiceVolume();
if (window.KBVoices && settings.voice && settings.voicePack !== 'tts') {
  KBVoices.warmup(settings.voicePack || 'xenia');
  if ((settings.voicePack || 'xenia') === 'cast') {
    setTimeout(() => KBVoices.warmup('xenia'), 1500);
  }
}
if (window.AndroidApp && window.AndroidApp.setVoice && settings.voiceName) { try { window.AndroidApp.setVoice(settings.voiceName); } catch (e) {} }
if (!window.AndroidApp && location.protocol === 'https:') {
  const gc = document.createElement('script');
  gc.async = true;
  gc.setAttribute('data-goatcounter', 'https://kolobok.goatcounter.com/count');
  gc.src = 'https://gc.zgo.at/count.js';
  document.head.appendChild(gc);
  window.addEventListener('appinstalled', () => trackEvent('pwa-install', 'Установка PWA'));
}
if (!window.AndroidApp && 'serviceWorker' in navigator && (location.protocol === 'https:' || location.hostname === 'localhost' || location.hostname === '127.0.0.1')) {
  window.addEventListener('load', () => {
    const hadCtrl = !!navigator.serviceWorker.controller;
    let reloaded = false;
    navigator.serviceWorker.addEventListener('controllerchange', () => {
      if (hadCtrl && !reloaded) {
        reloaded = true;
        location.reload();
      }
    });
    navigator.serviceWorker.register('./sw.js', { updateViaCache: 'none' })
      .then(reg => { reg.update().catch(() => {}); })
      .catch(() => {});
  });
}
window.addEventListener('orientationchange', () => {
  setTimeout(() => window.dispatchEvent(new Event('resize')), 120);
  setTimeout(() => window.dispatchEvent(new Event('resize')), 320);
});
if (!profiles.length) go(profileEditorScreen, { firstRun: true });
else if (needRest()) go(restScreen, () => go(home));
else go(home);

