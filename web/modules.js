'use strict';
/* ===================== Новые модули «Школы Колобка» v1.9.0 =====================
 * Классический скрипт (без ES-модулей) для совместимости с Android WebView file://.
 * Все 5 модулей выключены по умолчанию и включаются в меню «Для взрослых».
 * Экспортирует window.KBModules.
 */
(function (global) {
  let C = null; // runtime context from app.js

  /* ---------- утилиты ---------- */
  function todayKey() {
    const d = new Date();
    const y = d.getFullYear();
    const m = String(d.getMonth() + 1).padStart(2, '0');
    const day = String(d.getDate()).padStart(2, '0');
    return `${y}-${m}-${day}`;
  }
  function dateSeed(str) {
    let h = 2166136261 >>> 0;
    for (let i = 0; i < str.length; i++) {
      h ^= str.charCodeAt(i);
      h = Math.imul(h, 16777619) >>> 0;
    }
    return h || 1;
  }
  function fmtAlt(m) {
    const n = Math.max(0, Math.round(Number(m) || 0));
    if (n >= 1000000) return `${(n / 1000000).toFixed(1).replace('.', ',')} тыс. км`;
    if (n >= 1000) return `${Math.round(n / 1000)} км`;
    return `${n} м`;
  }
  function fmtRuPlural(n, one, few, many) {
    const m10 = n % 10, m100 = n % 100;
    if (m10 === 1 && m100 !== 11) return one;
    if (m10 >= 2 && m10 <= 4 && (m100 < 10 || m100 >= 20)) return few;
    return many;
  }

  /* ---------- каталоги ---------- */
  const ROCKET_LAYERS = [
    { id: 'houses',  name: 'Домики и лес',     emoji: '🏡', minFuel: 1,  altM: 120,       sky0: '#64B5F6', sky1: '#C8E6FF' },
    { id: 'clouds',  name: 'Облака и радуга',  emoji: '🌈', minFuel: 3,  altM: 850,       sky0: '#42A5F5', sky1: '#9ED8FF' },
    { id: 'planes',  name: 'Высота самолётов', emoji: '✈️', minFuel: 6,  altM: 10000,     sky0: '#1E88E5', sky1: '#64B5F6' },
    { id: 'strato',  name: 'Стратосфера',      emoji: '🌌', minFuel: 10, altM: 45000,     sky0: '#1A237E', sky1: '#283593' },
    { id: 'orbit',   name: 'Орбита Земли',     emoji: '🛰️', minFuel: 15, altM: 400000,    sky0: '#0B102E', sky1: '#16204A' },
    { id: 'moon',    name: 'Луна',             emoji: '🌕', minFuel: 22, altM: 384000000, sky0: '#06081A', sky1: '#0D1333' },
    { id: 'mars',    name: 'Марс',             emoji: '🔴', minFuel: 30, altM: 780000000, sky0: '#050512', sky1: '#1C0D12' },
    { id: 'saturn',  name: 'Сатурн',           emoji: '🪐', minFuel: 40, altM: 1200000000, sky0: '#04030E', sky1: '#151226' },
    { id: 'galaxy',  name: 'Дальний космос',   emoji: '✨', minFuel: 52, altM: 2500000000, sky0: '#020209', sky1: '#160B29' }
  ];

  const ROCKET_BODIES = [
    { id: 'red',    name: 'Огненная',  main: '#FF5A5F', dark: '#C82D32', stripe: '#FFF3E0', minAlt: 0 },
    { id: 'blue',   name: 'Небесная',  main: '#2596FF', dark: '#1462B8', stripe: '#E3F2FD', minAlt: 0 },
    { id: 'mint',   name: 'Изумруд',   main: '#14C49B', dark: '#0B8A6B', stripe: '#E0F7F2', minAlt: 850 },
    { id: 'violet', name: 'Звёздная',  main: '#7D52FF', dark: '#4B24B8', stripe: '#EDE7FF', minAlt: 10000 },
    { id: 'gold',   name: 'Солнечная', main: '#FFB800', dark: '#CC8A00', stripe: '#FFF8E1', minAlt: 400000 }
  ];
  const ROCKET_WINGS = [
    { id: 'classic', name: 'Классика', minAlt: 0 },
    { id: 'delta',   name: 'Стрела',   minAlt: 0 },
    { id: 'star',    name: 'Крылья',   minAlt: 45000 }
  ];
  const ROCKET_TRAILS = [
    { id: 'fire',    name: 'Огонь',          emoji: '🔥', minAlt: 0 },
    { id: 'rainbow', name: 'Радуга',         emoji: '🌈', minAlt: 850 },
    { id: 'stars',   name: 'Звёздная пыль',  emoji: '✨', minAlt: 45000 }
  ];

  function altForFuel(fuel) {
    const f = Math.max(0, Number(fuel) || 0);
    if (f <= 0) return { altM: 0, layerIdx: -1, layer: null };
    let layerIdx = 0;
    for (let i = 0; i < ROCKET_LAYERS.length; i++) {
      if (f >= ROCKET_LAYERS[i].minFuel) layerIdx = i;
    }
    const cur = ROCKET_LAYERS[layerIdx];
    const next = ROCKET_LAYERS[layerIdx + 1];
    if (!next) {
      return { altM: cur.altM + (f - cur.minFuel) * 50000000, layerIdx, layer: cur };
    }
    const frac = Math.max(0, Math.min(0.96, (f - cur.minFuel) / Math.max(1, next.minFuel - cur.minFuel)));
    const altM = Math.round(cur.altM + (next.altM - cur.altM) * frac * 0.65);
    return { altM, layerIdx, layer: cur };
  }

  const STICKERS = [
    // Лесные друзья
    { id: 'st_kolobok', e: '{kolobok}', name: 'Колобок', grp: 'friends' },
    { id: 'st_cat',    e: '🐱', name: 'Котик',     grp: 'friends' },
    { id: 'st_bear',   e: '🐻', name: 'Мишка',     grp: 'friends' },
    { id: 'st_bunny',  e: '🐰', name: 'Зайка',     grp: 'friends' },
    { id: 'st_fox',    e: '🦊', name: 'Лисичка',   grp: 'friends' },
    { id: 'st_owl',    e: '🦉', name: 'Совушка',   grp: 'friends' },
    { id: 'st_hedge',  e: '🦔', name: 'Ёжик',      grp: 'friends' },
    // Космос
    { id: 'st_rocket', e: '🚀', name: 'Ракета',    grp: 'space' },
    { id: 'st_moon',   e: '🌙', name: 'Луна',      grp: 'space' },
    { id: 'st_star',   e: '⭐', name: 'Звезда',    grp: 'space' },
    { id: 'st_planet', e: '🪐', name: 'Сатурн',    grp: 'space' },
    { id: 'st_comet',  e: '☄️', name: 'Комета',    grp: 'space' },
    { id: 'st_astro',  e: '🧑‍🚀', name: 'Космонавт', grp: 'space' },
    // Природа
    { id: 'st_sun',    e: '☀️', name: 'Солнце',    grp: 'nature' },
    { id: 'st_flower', e: '🌸', name: 'Цветок',    grp: 'nature' },
    { id: 'st_rainb',  e: '🌈', name: 'Радуга',    grp: 'nature' },
    { id: 'st_butter', e: '🦋', name: 'Бабочка',   grp: 'nature' },
    { id: 'st_mush',   e: '🍄', name: 'Грибок',    grp: 'nature' },
    { id: 'st_berry',  e: '🍓', name: 'Ягодка',    grp: 'nature' },
    // Транспорт и сказка
    { id: 'st_ball',   e: '🎈', name: 'Шарик',     grp: 'fun' },
    { id: 'st_train',  e: '🚂', name: 'Паровоз',   grp: 'fun' },
    { id: 'st_ship',   e: '⛵', name: 'Кораблик',  grp: 'fun' },
    { id: 'st_dino',   e: '🦕', name: 'Динозавр',  grp: 'fun' },
    { id: 'st_crown',  e: '👑', name: 'Корона',    grp: 'fun' },
    { id: 'st_gift',   e: '🎁', name: 'Подарок',   grp: 'fun' }
  ];

  const OUTFITS = [
    { id: 'none',       name: 'Без наряда',  minStars: 0,  emoji: '🙂' },
    { id: 'space',      name: 'Скафандр',    minStars: 0,  emoji: '🧑‍🚀' },
    { id: 'crown',      name: 'Корона',      minStars: 0,  emoji: '👑' },
    { id: 'glasses',    name: 'Звездочёт',   minStars: 0,  emoji: '👓' },
    { id: 'bow',        name: 'Бантик',      minStars: 5,  emoji: '🎀' },
    { id: 'cap',        name: 'Кепка',       minStars: 12, emoji: '🧢' },
    { id: 'wreath',     name: 'Венок',       minStars: 20, emoji: '🌸' },
    { id: 'wizard',     name: 'Волшебник',   minStars: 30, emoji: '🧙' }
  ];

  function getOutfitSvg(outfitId) {
    switch (outfitId) {
      case 'space':
        return `<g pointer-events="none">
          <circle cx="60" cy="60" r="49" fill="#BFE8FF" fill-opacity=".18" stroke="#FFFFFF" stroke-width="5"/>
          <circle cx="60" cy="60" r="52" fill="none" stroke="#80BFFF" stroke-width="2" opacity=".7"/>
          <path d="M27 37 Q38 22 57 20" stroke="#fff" stroke-width="5" stroke-linecap="round" fill="none" opacity=".65"/>
          <rect x="26" y="99" width="68" height="12" rx="6" fill="#E3EEF9" stroke="#7A94B5" stroke-width="2.5"/>
          <circle cx="44" cy="105" r="2.8" fill="#FF5A5F"/>
          <circle cx="60" cy="105" r="2.8" fill="#14C49B"/>
          <circle cx="76" cy="105" r="2.8" fill="#FFC107"/>
        </g>`;
      case 'crown':
        return `<g pointer-events="none">
          <path d="M35 28 L38 9 L50 21 L60 5 L70 21 L82 9 L85 28 Z" fill="#FFD447" stroke="#A86F00" stroke-width="2.5" stroke-linejoin="round"/>
          <rect x="34" y="25" width="52" height="7" rx="3" fill="#FFBB00" stroke="#A86F00" stroke-width="2"/>
          <circle cx="60" cy="17" r="3" fill="#FF4D5E"/>
          <circle cx="44" cy="21" r="2.2" fill="#2596FF"/>
          <circle cx="76" cy="21" r="2.2" fill="#14C49B"/>
        </g>`;
      case 'glasses':
        return `<g pointer-events="none">
          <circle cx="45" cy="57" r="12" fill="#C9EEFF" fill-opacity=".28" stroke="#1E293B" stroke-width="3.2"/>
          <circle cx="75" cy="57" r="12" fill="#C9EEFF" fill-opacity=".28" stroke="#1E293B" stroke-width="3.2"/>
          <path d="M57 57 h6" stroke="#1E293B" stroke-width="3.2" stroke-linecap="round"/>
          <path d="M39 52 L44 49" stroke="#fff" stroke-width="2.4" stroke-linecap="round" opacity=".8"/>
          <path d="M69 52 L74 49" stroke="#fff" stroke-width="2.4" stroke-linecap="round" opacity=".8"/>
          <path d="M33 56 L22 52 M87 56 L98 52" stroke="#1E293B" stroke-width="2.5" stroke-linecap="round"/>
        </g>`;
      case 'bow':
        return `<g pointer-events="none" transform="translate(60 22) rotate(-8)">
          <path d="M0 0 C-14 -14 -26 -8 -22 6 C-18 14 -6 10 0 2 Z" fill="#FF5E9C" stroke="#A62156" stroke-width="2.2"/>
          <path d="M0 0 C14 -14 26 -8 22 6 C18 14 6 10 0 2 Z" fill="#FF5E9C" stroke="#A62156" stroke-width="2.2"/>
          <circle cx="0" cy="2" r="5.5" fill="#FF94BE" stroke="#A62156" stroke-width="2"/>
        </g>`;
      case 'cap':
        return `<g pointer-events="none">
          <path d="M26 36 C28 14 92 14 94 36 Z" fill="#2596FF" stroke="#10539C" stroke-width="2.5"/>
          <path d="M24 35 Q60 28 96 35 Q108 38 99 42 Q66 37 24 38 Z" fill="#1878DB" stroke="#10539C" stroke-width="2.2"/>
          <circle cx="60" cy="18" r="4" fill="#FFD447"/>
        </g>`;
      case 'wreath':
        return `<g pointer-events="none">
          <path d="M27 32 Q60 17 93 32" stroke="#3FA65A" stroke-width="5" fill="none" stroke-linecap="round"/>
          ${[[32,30,'#FF6B8A'],[46,23,'#FFD447'],[60,20,'#FFFFFF'],[74,23,'#B07CFF'],[88,30,'#FF9A3D']].map(([x,y,c]) =>
            `<circle cx="${x}" cy="${y}" r="6.5" fill="${c}" stroke="#2E6B3E" stroke-width="1.4"/><circle cx="${x}" cy="${y}" r="2.4" fill="#F2A900"/>`
          ).join('')}
        </g>`;
      case 'wizard':
        return `<g pointer-events="none">
          <ellipse cx="60" cy="30" rx="40" ry="8" fill="#5A35C9" stroke="#2D1573" stroke-width="2.5"/>
          <path d="M35 30 L60 2 L85 30 Z" fill="#6F45E6" stroke="#2D1573" stroke-width="2.5" stroke-linejoin="round"/>
          <path d="M40 24 Q60 29 80 24" stroke="#FFD447" stroke-width="4" fill="none"/>
          <circle cx="60" cy="14" r="3" fill="#FFD447"/>
          <circle cx="51" cy="21" r="2" fill="#FFF3B0"/>
        </g>`;
      default:
        return '';
    }
  }

  /* ---------- состояние профиля ---------- */
  function ensureProfileModules(p) {
    if (!p) return null;
    if (!p.rocket || typeof p.rocket !== 'object') {
      p.rocket = {
        fuel: Math.min(C ? C.totalStars(p) : 0, 10),
        maxAltM: 0,
        flights: 0,
        planets: [],
        body: 'red',
        wings: 'classic',
        trail: 'fire',
        inited: true
      };
    }
    if (!Array.isArray(p.rocket.planets)) p.rocket.planets = [];
    if (!p.daily || typeof p.daily !== 'object') {
      p.daily = { dates: [], today: '', doneSteps: [] };
    }
    if (!Array.isArray(p.daily.dates)) p.daily.dates = [];
    if (!Array.isArray(p.daily.doneSteps)) p.daily.doneSteps = [];
    if (!p.stickers || typeof p.stickers !== 'object') {
      p.stickers = {
        unlocked: ['st_kolobok', 'st_cat', 'st_sun', 'st_rocket', 'st_flower'],
        placed: { meadow: [], space: [] }
      };
    }
    if (!Array.isArray(p.stickers.unlocked)) p.stickers.unlocked = ['st_kolobok', 'st_cat', 'st_sun', 'st_rocket', 'st_flower'];
    else if (!p.stickers.unlocked.includes('st_kolobok')) p.stickers.unlocked.unshift('st_kolobok');
    if (!p.stickers.placed || typeof p.stickers.placed !== 'object') p.stickers.placed = { meadow: [], space: [] };
    if (!Array.isArray(p.stickers.placed.meadow)) p.stickers.placed.meadow = [];
    if (!Array.isArray(p.stickers.placed.space)) p.stickers.placed.space = [];
    if (!p.outfit) p.outfit = 'none';
    return p;
  }

  function unlockNextSticker(p) {
    ensureProfileModules(p);
    const have = new Set(p.stickers.unlocked);
    const next = STICKERS.find(s => !have.has(s.id));
    if (next) {
      p.stickers.unlocked.push(next.id);
      return next;
    }
    return null;
  }

  function onLessonDone(p, info) {
    if (!p || !info) return;
    ensureProfileModules(p);
    const st = Math.max(1, Math.min(3, Number(info.stars) || 1));
    // Всегда наполняем топливный бак (Вариант А) и открываем наклейки
    p.rocket.fuel = Math.min(120, (Number(p.rocket.fuel) || 0) + st);
    unlockNextSticker(p);

    if (info.mode === 'daily' && info.dailyStep != null) {
      const tk = todayKey();
      if (p.daily.today !== tk) {
        p.daily.today = tk;
        p.daily.doneSteps = [];
      }
      if (!p.daily.doneSteps.includes(info.dailyStep)) {
        p.daily.doneSteps.push(info.dailyStep);
      }
      if (p.daily.doneSteps.length >= 3 && !p.daily.dates.includes(tk)) {
        p.daily.dates.push(tk);
        if (p.daily.dates.length > 60) p.daily.dates = p.daily.dates.slice(-60);
        p.rocket.fuel = Math.min(120, (Number(p.rocket.fuel) || 0) + 5);
        p.bankedStars = (Number(p.bankedStars) || 0) + 3;
        unlockNextSticker(p);
      }
    }
  }

  /* ---------- Web Audio синтезатор (ксилофон, барабан, ракета) ---------- */
  let modCtx = null;
  function getAudioCtx() {
    if (!modCtx) {
      const AC = global.AudioContext || global.webkitAudioContext;
      if (!AC) return null;
      try { modCtx = new AC(); } catch (e) { return null; }
    }
    if (modCtx.state === 'suspended') {
      try { modCtx.resume(); } catch (e) {}
    }
    return modCtx;
  }
  function playNote(freq, dur = 0.32, type = 'triangle', vol = 0.62, delay = 0) {
    if (C && !C.settings.sound) return;
    const ctx = getAudioCtx();
    if (!ctx) return;
    if (ctx.state === 'suspended') { try { ctx.resume().catch(() => {}); } catch (e) {} }
    const v = Math.min(0.76, Math.max(0.1, vol));
    const t0 = ctx.currentTime + delay;
    const sustainEnd = t0 + Math.max(0.04, dur * 0.62);
    const osc = ctx.createOscillator();
    const osc2 = ctx.createOscillator();
    const g2 = ctx.createGain();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t0);
    osc2.type = 'sine';
    osc2.frequency.setValueAtTime(freq * 2, t0);
    g2.gain.setValueAtTime(0.28, t0);
    gain.gain.setValueAtTime(0.0001, t0);
    gain.gain.linearRampToValueAtTime(v, t0 + 0.015);
    gain.gain.setValueAtTime(v, sustainEnd);
    gain.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    osc.connect(gain);
    osc2.connect(g2);
    g2.connect(gain);
    gain.connect(ctx.destination);
    osc.start(t0);
    osc2.start(t0);
    osc.stop(t0 + dur + 0.04);
    osc2.stop(t0 + dur + 0.04);
  }
  function playDrum(dur = 0.18, delay = 0) {
    if (C && !C.settings.sound) return;
    const ctx = getAudioCtx();
    if (!ctx) return;
    if (ctx.state === 'suspended') { try { ctx.resume().catch(() => {}); } catch (e) {} }
    const t0 = ctx.currentTime + delay;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(210, t0);
    osc.frequency.exponentialRampToValueAtTime(78, t0 + dur);
    gain.gain.setValueAtTime(0.001, t0);
    gain.gain.linearRampToValueAtTime(0.78, t0 + 0.008);
    gain.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(t0);
    osc.stop(t0 + dur + 0.03);
    // Чёткий деревянный щелчок атаки для маленьких динамиков
    const clk = ctx.createOscillator();
    const cg = ctx.createGain();
    clk.type = 'triangle';
    clk.frequency.setValueAtTime(920, t0);
    clk.frequency.exponentialRampToValueAtTime(320, t0 + 0.04);
    cg.gain.setValueAtTime(0.001, t0);
    cg.gain.linearRampToValueAtTime(0.42, t0 + 0.004);
    cg.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.04);
    clk.connect(cg);
    cg.connect(ctx.destination);
    clk.start(t0);
    clk.stop(t0 + 0.05);
  }

  function startRocketAudio() {
    if (C && !C.settings.sound) return { stop: () => {}, chime: () => {} };
    const ctx = getAudioCtx();
    if (!ctx) return { stop: () => {}, chime: () => {} };
    let stopped = false;
    let src = null, osc = null, gNoise = null, gOsc = null;
    try {
      const len = ctx.sampleRate * 2;
      const buf = ctx.createBuffer(1, len, ctx.sampleRate);
      const data = buf.getChannelData(0);
      for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
      src = ctx.createBufferSource();
      src.buffer = buf;
      src.loop = true;
      const flt = ctx.createBiquadFilter();
      flt.type = 'lowpass';
      flt.frequency.setValueAtTime(220, ctx.currentTime);
      flt.frequency.exponentialRampToValueAtTime(680, ctx.currentTime + 2.5);
      gNoise = ctx.createGain();
      gNoise.gain.setValueAtTime(0.001, ctx.currentTime);
      gNoise.gain.linearRampToValueAtTime(0.11, ctx.currentTime + 0.5);
      src.connect(flt); flt.connect(gNoise); gNoise.connect(ctx.destination);
      src.start();

      osc = ctx.createOscillator();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(52, ctx.currentTime);
      osc.frequency.exponentialRampToValueAtTime(92, ctx.currentTime + 3.5);
      gOsc = ctx.createGain();
      gOsc.gain.setValueAtTime(0.001, ctx.currentTime);
      gOsc.gain.linearRampToValueAtTime(0.035, ctx.currentTime + 0.6);
      osc.connect(gOsc); gOsc.connect(ctx.destination);
      osc.start();
    } catch (e) {}

    return {
      chime(idx) {
        if (stopped) return;
        const notes = [523.25, 587.33, 659.25, 783.99, 880, 1046.5, 1174.66, 1318.5, 1567.98];
        playNote(notes[idx % notes.length], 0.35, 'triangle', 0.16, 0);
      },
      stop() {
        if (stopped) return;
        stopped = true;
        try {
          if (gNoise && ctx) gNoise.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + 0.25);
          if (gOsc && ctx) gOsc.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + 0.25);
          setTimeout(() => {
            try { if (src) src.stop(); } catch (e) {}
            try { if (osc) osc.stop(); } catch (e) {}
          }, 300);
        } catch (e) {}
      }
    };
  }

  /* ---------- МОДУЛЬ 1: КОСМОДРОМ С РАКЕТОЙ ---------- */
  function openRocketScreen() {
    const p = ensureProfileModules(C.curProfile());
    if (!p) return C.go(C.home);
    let tab = 'launch';
    let rafId = null;
    let rAudio = null;
    let phase = 'idle'; // idle | countdown | flying | done
    let startTs = 0;
    let resultTimer = null;
    let countHideTimer = null;
    let curAlt = 0;
    let targetInfo = altForFuel(p.rocket.fuel);
    let fuelUsed = 0;
    let reachedLayer = -1;
    let isRecord = false;
    let countVal = 3;
    let countTimer = null;
    let launchResizeFn = null;

    const clamp01 = v => (v < 0 ? 0 : v > 1 ? 1 : v);
    const smoothstep = (a, b, x) => {
      const t = clamp01((x - a) / (b - a));
      return t * t * (3 - 2 * t);
    };
    const easeInOutCubic = u => (u < 0.5 ? 4 * u * u * u : 1 - Math.pow(-2 * u + 2, 3) / 2);
    const bandAlpha = (v, s, pA, pB, e) => smoothstep(s, pA, v) * (1 - smoothstep(pB, e, v));

    function lerpHex(a, b, t) {
      const pa = [parseInt(a.slice(1, 3), 16), parseInt(a.slice(3, 5), 16), parseInt(a.slice(5, 7), 16)];
      const pb = [parseInt(b.slice(1, 3), 16), parseInt(b.slice(3, 5), 16), parseInt(b.slice(5, 7), 16)];
      return `rgb(${Math.round(pa[0] + (pb[0] - pa[0]) * t)},${Math.round(pa[1] + (pb[1] - pa[1]) * t)},${Math.round(pa[2] + (pb[2] - pa[2]) * t)})`;
    }
    function drawStar4(ctx, x, y, r, color, rot) {
      ctx.save();
      ctx.translate(x, y);
      if (rot) ctx.rotate(rot);
      ctx.fillStyle = color;
      ctx.beginPath();
      const ir = r * 0.34;
      for (let i = 0; i < 8; i++) {
        const rad = i % 2 === 0 ? r : ir;
        const a = (i * Math.PI) / 4;
        if (i === 0) ctx.moveTo(Math.cos(a) * rad, Math.sin(a) * rad);
        else ctx.lineTo(Math.cos(a) * rad, Math.sin(a) * rad);
      }
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    }

    const starsBg = Array.from({ length: 105 }, (_, i) => ({
      x: Math.random(),
      y: Math.random(),
      r: 0.6 + Math.random() * 2.0,
      tw: Math.random() * 6.28,
      depth: 0.45 + (i % 3) * 0.35,
      tint: i % 7 === 0 ? '#FFE8A3' : i % 9 === 0 ? '#BFE6FF' : '#FFFFFF'
    }));
    const cloudsSeed = [
      { cx: 0.14, oy: 0.18, s: 1.05, d: 0.72 },
      { cx: 0.78, oy: 0.34, s: 1.18, d: 1.00 },
      { cx: 0.32, oy: 0.56, s: 0.85, d: 0.55 },
      { cx: 0.86, oy: 0.76, s: 0.92, d: 0.68 },
      { cx: 0.22, oy: 0.86, s: 1.24, d: 1.10 }
    ];

    const heroImg = new Image();
    const rawSvg = (C.CH[p.avatar] ? C.CH[p.avatar].svg : C.CH.kolobok.svg);
    const outfitAdd = (C.settings.featOutfits && p.outfit && p.outfit !== 'none') ? getOutfitSvg(p.outfit) : '';
    const fullSvg = outfitAdd ? rawSvg.replace('</svg>', outfitAdd + '</svg>') : rawSvg;
    heroImg.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(fullSvg);

    const el = C.h(`<div class="screen rocket-screen">
      <div class="top">
        <button class="icon-btn" id="bk" aria-label="Назад">${C.IC.back}</button>
        <h1>Космодром<small>Звёзды с уроков — топливо для ракеты!</small></h1>
        <div class="pill"><span class="st">★</span>${C.totalStars(p)}</div>
      </div>
      <div class="rocket-tabs">
        <button type="button" class="r-tab on" data-tab="launch">🚀 Запуск</button>
        <button type="button" class="r-tab" data-tab="shop">🔧 Мастерская</button>
      </div>
      <div class="scroll rocket-scroll" id="rBody"></div>
    </div>`);
    global.document.getElementById('app').appendChild(el);
    const body = el.querySelector('#rBody');

    function stopAnim() {
      if (rafId) { cancelAnimationFrame(rafId); rafId = null; }
      if (countTimer) { clearInterval(countTimer); countTimer = null; }
      if (resultTimer) { clearTimeout(resultTimer); resultTimer = null; }
      if (countHideTimer) { clearTimeout(countHideTimer); countHideTimer = null; }
      if (rAudio) { rAudio.stop(); rAudio = null; }
      if (launchResizeFn) { global.removeEventListener('resize', launchResizeFn); launchResizeFn = null; }
    }

    function drawRocket(ctx, cx, cy, scale, t, flying, thrust) {
      const b = ROCKET_BODIES.find(x => x.id === p.rocket.body) || ROCKET_BODIES[0];
      const wStyle = p.rocket.wings || 'classic';
      const tr = p.rocket.trail || 'fire';
      const th = flying ? (thrust == null ? 1 : Math.max(0.25, thrust)) : Math.max(0, thrust || 0);
      ctx.save();
      ctx.translate(cx, cy);
      ctx.scale(scale, scale);

      // Soft engine glow halo + animated trail
      if (th > 0.05) {
        const flick = 0.88 + Math.sin(t * 28) * 0.1 + Math.sin(t * 63) * 0.06;
        const glowColor = tr === 'rainbow' ? 'rgba(167,139,250,0.45)' : tr === 'stars' ? 'rgba(125,211,252,0.52)' : 'rgba(255,148,40,0.52)';
        const haloR = (48 + 34 * th) * flick;
        const halo = ctx.createRadialGradient(0, 56, 4, 0, 74, haloR);
        halo.addColorStop(0, glowColor);
        halo.addColorStop(1, 'rgba(0,0,0,0)');
        ctx.fillStyle = halo;
        ctx.beginPath();
        ctx.arc(0, 70, haloR, 0, 6.28);
        ctx.fill();

        const len = (52 + 64 * th) * flick;
        if (tr === 'rainbow') {
          const cols = ['#FF4D5E', '#FF9F1C', '#FFD447', '#14C49B', '#2596FF', '#8B5CF6'];
          cols.forEach((c, i) => {
            const ox = (i - 2.5) * 5.2;
            const wave = Math.sin(t * 14 + i * 0.9) * 3.5;
            const h = len * (0.78 + (i === 2 || i === 3 ? 0.22 : (i % 2) * 0.1));
            const rg = ctx.createLinearGradient(ox, 44, ox + wave, 44 + h);
            rg.addColorStop(0, c);
            rg.addColorStop(0.65, c);
            rg.addColorStop(1, 'rgba(255,255,255,0)');
            ctx.fillStyle = rg;
            ctx.beginPath();
            ctx.moveTo(ox - 3.6, 44);
            ctx.quadraticCurveTo(ox + wave * 0.8, 44 + h * 0.55, ox + wave, 44 + h);
            ctx.quadraticCurveTo(ox + wave * 0.4 + 3, 44 + h * 0.55, ox + 3.6, 44);
            ctx.closePath();
            ctx.fill();
          });
        } else if (tr === 'stars') {
          const sg = ctx.createLinearGradient(0, 44, 0, 44 + len * 1.15);
          sg.addColorStop(0, '#FFFFFF');
          sg.addColorStop(0.28, '#B8F2FF');
          sg.addColorStop(0.62, 'rgba(167,139,250,0.85)');
          sg.addColorStop(1, 'rgba(125,82,255,0)');
          ctx.fillStyle = sg;
          ctx.beginPath();
          ctx.moveTo(-16, 44);
          ctx.bezierCurveTo(-18, 44 + len * 0.45, Math.sin(t * 16) * 5, 44 + len, 0, 44 + len * 1.15);
          ctx.bezierCurveTo(Math.cos(t * 14) * 5, 44 + len, 18, 44 + len * 0.45, 16, 44);
          ctx.closePath();
          ctx.fill();
          for (let i = 0; i < 6; i++) {
            const prog = (t * 2.1 + i * 0.17) % 1;
            const sy = 50 + prog * len * 1.05;
            const sx = Math.sin(t * 8 + i * 2.3) * (6 + prog * 18);
            ctx.globalAlpha = 1 - prog;
            drawStar4(ctx, sx, sy, 5.2 * (1 - prog * 0.4), i % 2 ? '#FFF4A3' : '#7DD3FC', t * 3 + i);
          }
          ctx.globalAlpha = 1;
        } else {
          const sway = Math.sin(t * 21) * 4;
          const outer = ctx.createLinearGradient(0, 44, sway, 44 + len * 1.08);
          outer.addColorStop(0, '#FF6D00');
          outer.addColorStop(0.55, '#FF3D00');
          outer.addColorStop(1, 'rgba(255,61,0,0)');
          ctx.fillStyle = outer;
          ctx.beginPath();
          ctx.moveTo(-16, 44);
          ctx.quadraticCurveTo(-14, 44 + len * 0.55, sway, 44 + len * 1.08);
          ctx.quadraticCurveTo(14, 44 + len * 0.55, 16, 44);
          ctx.closePath();
          ctx.fill();

          const mid = ctx.createLinearGradient(0, 44, sway * 0.5, 44 + len * 0.78);
          mid.addColorStop(0, '#FFF176');
          mid.addColorStop(0.7, '#FFB300');
          mid.addColorStop(1, 'rgba(255,179,0,0)');
          ctx.fillStyle = mid;
          ctx.beginPath();
          ctx.moveTo(-10, 44);
          ctx.quadraticCurveTo(-8, 44 + len * 0.45, sway * 0.5, 44 + len * 0.78);
          ctx.quadraticCurveTo(8, 44 + len * 0.45, 10, 44);
          ctx.closePath();
          ctx.fill();

          ctx.fillStyle = 'rgba(255,253,235,0.95)';
          ctx.beginPath();
          ctx.moveTo(-5.5, 44);
          ctx.quadraticCurveTo(0, 44 + len * 0.42, 5.5, 44);
          ctx.closePath();
          ctx.fill();
        }
      }

      // Shaded fins
      const finGradL = ctx.createLinearGradient(-46, 16, -20, 50);
      finGradL.addColorStop(0, b.main);
      finGradL.addColorStop(1, b.dark);
      const finGradR = ctx.createLinearGradient(20, 16, 46, 50);
      finGradR.addColorStop(0, b.dark);
      finGradR.addColorStop(1, '#1E293B');

      if (wStyle === 'delta') {
        ctx.fillStyle = finGradL;
        ctx.beginPath(); ctx.moveTo(-21, 12); ctx.lineTo(-47, 52); ctx.lineTo(-19, 42); ctx.closePath(); ctx.fill();
        ctx.fillStyle = finGradR;
        ctx.beginPath(); ctx.moveTo(21, 12); ctx.lineTo(47, 52); ctx.lineTo(19, 42); ctx.closePath(); ctx.fill();
        ctx.strokeStyle = 'rgba(255,255,255,0.35)'; ctx.lineWidth = 1.6;
        ctx.beginPath(); ctx.moveTo(-22, 16); ctx.lineTo(-43, 47); ctx.stroke();
      } else if (wStyle === 'star') {
        ctx.fillStyle = finGradL;
        ctx.beginPath(); ctx.moveTo(-19, 4); ctx.bezierCurveTo(-48, 12, -55, 36, -44, 56); ctx.lineTo(-18, 41); ctx.closePath(); ctx.fill();
        ctx.fillStyle = finGradR;
        ctx.beginPath(); ctx.moveTo(19, 4); ctx.bezierCurveTo(48, 12, 55, 36, 44, 56); ctx.lineTo(18, 41); ctx.closePath(); ctx.fill();
        ctx.strokeStyle = 'rgba(255,255,255,0.38)'; ctx.lineWidth = 1.8;
        ctx.beginPath(); ctx.moveTo(-21, 9); ctx.quadraticCurveTo(-44, 20, -41, 47); ctx.stroke();
      } else {
        ctx.fillStyle = finGradL;
        ctx.beginPath(); ctx.moveTo(-21, 18); ctx.quadraticCurveTo(-39, 26, -40, 48); ctx.lineTo(-20, 41); ctx.closePath(); ctx.fill();
        ctx.fillStyle = finGradR;
        ctx.beginPath(); ctx.moveTo(21, 18); ctx.quadraticCurveTo(39, 26, 40, 48); ctx.lineTo(20, 41); ctx.closePath(); ctx.fill();
        ctx.strokeStyle = 'rgba(255,255,255,0.32)'; ctx.lineWidth = 1.5;
        ctx.beginPath(); ctx.moveTo(-22, 21); ctx.quadraticCurveTo(-35, 29, -37, 43); ctx.stroke();
      }

      // Metallic nozzle bell with glowing throat
      const nozG = ctx.createLinearGradient(-16, 38, 16, 48);
      nozG.addColorStop(0, '#94A3B8');
      nozG.addColorStop(0.42, '#475569');
      nozG.addColorStop(1, '#1E293B');
      ctx.fillStyle = nozG;
      ctx.beginPath();
      ctx.moveTo(-13, 37); ctx.lineTo(13, 37); ctx.lineTo(18, 48); ctx.lineTo(-18, 48);
      ctx.closePath();
      ctx.fill();
      if (th > 0.05) {
        ctx.fillStyle = tr === 'stars' ? '#E0F2FE' : '#FFF3A8';
        ctx.beginPath(); ctx.ellipse(0, 47.5, 13, 3.2, 0, 0, 6.28); ctx.fill();
      }

      // 3D cylindrical rocket body (clipped for stripe, nose, and specular highlight)
      ctx.save();
      ctx.beginPath();
      ctx.moveTo(0, -58);
      ctx.bezierCurveTo(28, -30, 29, 10, 22, 41);
      ctx.lineTo(-22, 41);
      ctx.bezierCurveTo(-29, 10, -28, -30, 0, -58);
      ctx.closePath();
      const bodyG = ctx.createLinearGradient(-26, 0, 26, 0);
      bodyG.addColorStop(0, b.stripe);
      bodyG.addColorStop(0.24, b.main);
      bodyG.addColorStop(0.76, b.main);
      bodyG.addColorStop(1, b.dark);
      ctx.fillStyle = bodyG;
      ctx.fill();
      ctx.clip();

      // Curved stripe
      ctx.fillStyle = b.stripe;
      ctx.globalAlpha = 0.92;
      ctx.beginPath();
      ctx.moveTo(-28, 17); ctx.quadraticCurveTo(0, 24, 28, 17);
      ctx.lineTo(28, 27); ctx.quadraticCurveTo(0, 34, -28, 27);
      ctx.closePath();
      ctx.fill();
      ctx.globalAlpha = 1;

      // Shaded nose cone
      const noseG = ctx.createLinearGradient(-20, -45, 20, -25);
      noseG.addColorStop(0, b.main);
      noseG.addColorStop(0.55, b.dark);
      noseG.addColorStop(1, '#1E1B4B');
      ctx.fillStyle = noseG;
      ctx.beginPath();
      ctx.moveTo(-24, -27); ctx.quadraticCurveTo(0, -20, 24, -27);
      ctx.lineTo(24, -62); ctx.lineTo(-24, -62);
      ctx.closePath();
      ctx.fill();

      // Specular vertical highlight streak
      ctx.fillStyle = 'rgba(255,255,255,0.28)';
      ctx.beginPath();
      ctx.moveTo(-13, -44); ctx.quadraticCurveTo(-20, -10, -14, 38);
      ctx.lineTo(-7, 38); ctx.quadraticCurveTo(-13, -10, -7, -47);
      ctx.closePath();
      ctx.fill();
      ctx.restore();

      // Subtle body rim stroke
      ctx.strokeStyle = 'rgba(15,23,42,0.22)';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(0, -58);
      ctx.bezierCurveTo(28, -30, 29, 10, 22, 41);
      ctx.lineTo(-22, 41);
      ctx.bezierCurveTo(-29, 10, -28, -30, 0, -58);
      ctx.closePath();
      ctx.stroke();

      // Center tail fin finlet
      ctx.fillStyle = b.dark;
      ctx.beginPath();
      ctx.moveTo(-3.5, 28); ctx.lineTo(0, 18); ctx.lineTo(3.5, 28);
      ctx.lineTo(3.5, 44); ctx.lineTo(-3.5, 44);
      ctx.closePath();
      ctx.fill();

      // Double-beveled glass porthole with hero inside
      ctx.fillStyle = '#94A3B8';
      ctx.beginPath(); ctx.arc(0, -2, 18.5, 0, 6.28); ctx.fill();
      ctx.save();
      ctx.beginPath(); ctx.arc(0, -2, 15, 0, 6.28);
      const portG = ctx.createRadialGradient(-4, -7, 2, 0, -2, 17);
      portG.addColorStop(0, '#FFFFFF');
      portG.addColorStop(1, '#BDE9FF');
      ctx.fillStyle = portG;
      ctx.fill();
      ctx.clip();
      if (heroImg.complete && heroImg.naturalWidth > 0) {
        ctx.drawImage(heroImg, -15, -17, 30, 30);
      }
      // Curved glass sheen
      ctx.strokeStyle = 'rgba(255,255,255,0.68)';
      ctx.lineWidth = 3;
      ctx.lineCap = 'round';
      ctx.beginPath(); ctx.arc(0, -2, 11.5, Math.PI * 1.15, Math.PI * 1.58); ctx.stroke();
      ctx.restore();
      ctx.lineWidth = 2.6;
      ctx.strokeStyle = '#F1F5F9';
      ctx.beginPath(); ctx.arc(0, -2, 15.5, 0, 6.28); ctx.stroke();

      ctx.restore();
    }

    function drawPuffyCloud(ctx, x, y, s, alpha) {
      ctx.save();
      ctx.translate(x, y);
      ctx.scale(s, s);
      ctx.globalAlpha = alpha;
      // Shadow underside
      ctx.fillStyle = '#D7ECFF';
      ctx.beginPath();
      ctx.arc(-18, 8, 15, 0, 6.28);
      ctx.arc(0, 8, 18, 0, 6.28);
      ctx.arc(19, 8, 14, 0, 6.28);
      ctx.fill();
      // Crisp bright top
      ctx.fillStyle = '#FFFFFF';
      ctx.beginPath();
      ctx.arc(-18, 4, 15, 0, 6.28);
      ctx.arc(-4, -5, 19, 0, 6.28);
      ctx.arc(14, -2, 16, 0, 6.28);
      ctx.arc(24, 5, 12, 0, 6.28);
      ctx.fill();
      ctx.restore();
    }

    function drawVectorPlane(ctx, x, y, scale, alpha) {
      ctx.save();
      ctx.translate(x, y);
      ctx.scale(scale, scale);
      ctx.globalAlpha = alpha;
      // Twin contrails
      const cg = ctx.createLinearGradient(-115, 0, -20, 0);
      cg.addColorStop(0, 'rgba(255,255,255,0)');
      cg.addColorStop(1, 'rgba(255,255,255,0.72)');
      ctx.strokeStyle = cg;
      ctx.lineWidth = 3.2;
      ctx.lineCap = 'round';
      ctx.beginPath(); ctx.moveTo(-110, -4); ctx.lineTo(-18, -2); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(-98, 5); ctx.lineTo(-18, 4); ctx.stroke();
      // Tail fin
      ctx.fillStyle = '#FF5A5F';
      ctx.beginPath(); ctx.moveTo(-22, 0); ctx.lineTo(-29, -12); ctx.lineTo(-15, -4); ctx.closePath(); ctx.fill();
      // Fuselage
      ctx.fillStyle = '#FFFFFF';
      ctx.beginPath(); ctx.ellipse(0, 0, 24, 7.5, 0, 0, 6.28); ctx.fill();
      ctx.fillStyle = '#38BDF8';
      ctx.beginPath(); ctx.ellipse(15, -2, 6, 3.2, 0.25, 0, 6.28); ctx.fill();
      // Wing
      ctx.fillStyle = '#E2E8F0';
      ctx.beginPath(); ctx.moveTo(-4, 2); ctx.lineTo(-14, 15); ctx.lineTo(-2, 15); ctx.lineTo(8, 2); ctx.closePath(); ctx.fill();
      ctx.fillStyle = '#FF5A5F';
      ctx.fillRect(-16, -1.5, 22, 2.8);
      ctx.restore();
    }

    function drawVectorSatellite(ctx, x, y, t, alpha) {
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(Math.sin(t * 0.7) * 0.14 - 0.22);
      ctx.globalAlpha = alpha;
      // Solar wings
      const wingG = ctx.createLinearGradient(-34, -8, -10, 8);
      wingG.addColorStop(0, '#1D4ED8');
      wingG.addColorStop(1, '#38BDF8');
      ctx.fillStyle = wingG;
      ctx.fillRect(-35, -7, 22, 14);
      ctx.fillRect(13, -7, 22, 14);
      ctx.strokeStyle = '#FCD34D';
      ctx.lineWidth = 1.1;
      ctx.strokeRect(-35, -7, 22, 14);
      ctx.strokeRect(13, -7, 22, 14);
      ctx.beginPath();
      ctx.moveTo(-24, -7); ctx.lineTo(-24, 7); ctx.moveTo(-35, 0); ctx.lineTo(-13, 0);
      ctx.moveTo(24, -7); ctx.lineTo(24, 7); ctx.moveTo(13, 0); ctx.lineTo(35, 0);
      ctx.stroke();
      // Connector rods & body
      ctx.strokeStyle = '#CBD5E1'; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.moveTo(-13, 0); ctx.lineTo(13, 0); ctx.stroke();
      ctx.fillStyle = '#E2E8F0';
      ctx.fillRect(-8, -10, 16, 20);
      ctx.fillStyle = '#94A3B8';
      ctx.fillRect(2, -10, 6, 20);
      // Dish & blinking beacon
      ctx.strokeStyle = '#F8FAFC'; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.arc(0, 13, 6, Math.PI * 1.1, Math.PI * 1.9); ctx.stroke();
      ctx.fillStyle = Math.sin(t * 5) > 0 ? '#FF4D5E' : '#7F1D1D';
      ctx.beginPath(); ctx.arc(0, -13, 2.5, 0, 6.28); ctx.fill();
      ctx.restore();
    }

    function drawVectorComet(ctx, x, y, alpha) {
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(-0.22);
      ctx.globalAlpha = alpha;
      const tailG = ctx.createLinearGradient(0, 0, 96, 0);
      tailG.addColorStop(0, 'rgba(255,255,255,0.92)');
      tailG.addColorStop(0.28, 'rgba(125,211,252,0.72)');
      tailG.addColorStop(1, 'rgba(167,139,250,0)');
      ctx.fillStyle = tailG;
      ctx.beginPath();
      ctx.moveTo(0, -6); ctx.quadraticCurveTo(42, -10, 96, -1); ctx.quadraticCurveTo(42, 10, 0, 6);
      ctx.closePath(); ctx.fill();
      const headG = ctx.createRadialGradient(-2, 0, 1, 0, 0, 12);
      headG.addColorStop(0, '#FFFFFF');
      headG.addColorStop(0.5, '#7DD3FC');
      headG.addColorStop(1, 'rgba(125,211,252,0)');
      ctx.fillStyle = headG;
      ctx.beginPath(); ctx.arc(0, 0, 12, 0, 6.28); ctx.fill();
      ctx.restore();
    }

    function renderLaunchView() {
      const fuel = Math.max(0, Number(p.rocket.fuel) || 0);
      const preview = altForFuel(fuel);
      const pct = Math.min(100, Math.round((fuel / 52) * 100));
      const planetChips = ROCKET_LAYERS.map(l => {
        const got = (p.rocket.maxAltM || 0) >= l.altM;
        return `<span class="r-chip ${got ? 'on' : ''}">${l.emoji} ${l.name}</span>`;
      }).join('');

      body.innerHTML = `
        <div class="rocket-hud">
          <div class="r-fuel">
            <div><small>Топливный бак</small><b>⚡ ${fuel} ${fmtRuPlural(fuel, 'звезда', 'звезды', 'звёзд')}</b></div>
            <div class="r-rec"><small>Рекорд</small><b>${p.rocket.maxAltM ? fmtAlt(p.rocket.maxAltM) : '—'}</b></div>
          </div>
          <div class="bar r-bar"><i style="width:${pct}%"></i></div>
          <p class="r-hint">${fuel > 0 ? `С этим топливом ракета долетит до слоя «${preview.layer.emoji} ${preview.layer.name}» (~${fmtAlt(preview.altM)})!` : 'Бак пуст — пройди занятие, чтобы заправить ракету звёздами!'}</p>
        </div>
        <div class="rocket-stage">
          <canvas id="rCanvas"></canvas>
          <div class="r-alt" id="rAlt">0 м</div>
          <div class="r-layer" id="rLayer">Стартовая площадка</div>
          <div class="r-count" id="rCount" style="display:none">3</div>
          <div class="r-result" id="rResult" style="display:none"></div>
        </div>
        <div class="rocket-actions">
          ${fuel > 0
            ? `<button type="button" class="big-btn r-launch-btn" id="btnLaunch" style="--c:#FF6B35;--cd:#D94A17;--fg:#fff;width:100%">🚀 ЗАПУСТИТЬ РАКЕТУ! (⚡ ${fuel})</button>`
            : `<button type="button" class="big-btn" id="btnGoLearn" style="--c:#14C49B;--cd:#0E9B79;--fg:#fff;width:100%">📚 К занятиям за топливом</button>`}
        </div>
        <div class="r-chips">${planetChips}</div>
        <p class="r-note">При запуске сжигается только топливо из бака — общие звёзды профиля навсегда остаются с тобой!</p>
      `;

      const cv = body.querySelector('#rCanvas');
      const ctx = cv.getContext('2d');
      const altEl = body.querySelector('#rAlt');
      const layEl = body.querySelector('#rLayer');
      const cntEl = body.querySelector('#rCount');
      const resEl = body.querySelector('#rResult');

      let W = 320, H = 320;
      let animTime = 0, lastNow = performance.now();
      let starScroll = 0, cloudScroll = 0;
      let lastProg = 0, flightU = 0, curSpeed = 0, curThrust = 0;
      let particles = [];
      let burstDone = false;

      function spawnParticle(pt) {
        if (particles.length >= 110) particles.shift();
        particles.push(pt);
      }

      function size() {
        if (!cv.isConnected || !cv.parentElement) return;
        const rect = cv.parentElement.getBoundingClientRect();
        W = Math.max(240, Math.round(rect.width));
        H = Math.max(180, Math.min(390, Math.round(rect.height || 260)));
        const dpr = Math.min(2, global.devicePixelRatio || 1);
        cv.width = W * dpr; cv.height = H * dpr;
        cv.style.width = W + 'px'; cv.style.height = H + 'px';
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
        drawScene(lastProg, animTime);
      }

      function updateParticles(dt, rocketX, rocketY, rScale) {
        const nozY = rocketY + 46 * rScale;
        const tr = p.rocket.trail || 'fire';

        // Billowing launchpad smoke during countdown & early liftoff
        if (phase === 'countdown' || (phase === 'flying' && flightU < 0.24)) {
          const gy = H - 46 + lastProg * H * 0.92;
          const cnt = phase === 'countdown' ? 1 : 2;
          for (let i = 0; i < cnt; i++) {
            const side = Math.random() < 0.5 ? -1 : 1;
            spawnParticle({
              kind: 'smoke',
              x: W / 2 + side * (10 + Math.random() * 18),
              y: Math.min(H - 12, gy - 4),
              vx: side * (36 + Math.random() * 58),
              vy: -(8 + Math.random() * 24),
              r: 10 + Math.random() * 12,
              life: 0, maxLife: 0.9 + Math.random() * 0.7,
              col: '#F8FAFC'
            });
          }
        }

        // Exhaust sparks / rainbow dots / stars during flight
        if (phase === 'flying' && curThrust > 0.1) {
          const rainbowCols = ['#FF4D5E', '#FF9F1C', '#FFD447', '#14C49B', '#2596FF', '#A78BFA'];
          for (let i = 0; i < 2; i++) {
            const col = tr === 'rainbow'
              ? rainbowCols[Math.floor(Math.random() * rainbowCols.length)]
              : tr === 'stars'
                ? (Math.random() < 0.5 ? '#FFF3A8' : '#7DD3FC')
                : (Math.random() < 0.5 ? '#FFD447' : '#FF7A2F');
            spawnParticle({
              kind: tr === 'stars' ? 'star' : 'spark',
              x: rocketX + (Math.random() - 0.5) * 18 * rScale,
              y: nozY + Math.random() * 8,
              vx: (Math.random() - 0.5) * 28,
              vy: 110 + curSpeed * 180 + Math.random() * 60,
              r: tr === 'stars' ? 4 + Math.random() * 3.5 : 2.2 + Math.random() * 2.8,
              life: 0, maxLife: 0.42 + Math.random() * 0.34,
              col
            });
          }
        }

        // Subtle high-speed warp streaks
        if (phase === 'flying' && curSpeed > 0.55 && Math.random() < 0.75) {
          spawnParticle({
            kind: 'streak',
            x: Math.random() * W,
            y: -25,
            vx: 0,
            vy: 340 + curSpeed * 280,
            r: 18 + Math.random() * 24,
            life: 0, maxLife: 0.85,
            col: 'rgba(255,255,255,0.28)'
          });
        }

        // Celebratory sparkles on arrival
        if (phase === 'done') {
          if (!burstDone) {
            burstDone = true;
            const ccols = ['#FFD447', '#FF6B8A', '#7DD3FC', '#A78BFA', '#34D399'];
            for (let i = 0; i < 26; i++) {
              const a = (i / 26) * 6.28 + Math.random() * 0.2;
              const sp = 50 + Math.random() * 110;
              spawnParticle({
                kind: 'star',
                x: rocketX, y: rocketY - 12,
                vx: Math.cos(a) * sp, vy: Math.sin(a) * sp,
                r: 4 + Math.random() * 4.5,
                life: 0, maxLife: 1.0 + Math.random() * 0.65,
                col: ccols[i % ccols.length]
              });
            }
          } else if (Math.random() < 0.12) {
            spawnParticle({
              kind: 'star',
              x: Math.random() * W, y: Math.random() * H * 0.8,
              vx: 0, vy: -12,
              r: 3.5 + Math.random() * 3,
              life: 0, maxLife: 0.9,
              col: Math.random() < 0.5 ? '#FFF3A8' : '#C4B5FD'
            });
          }
        }

        for (let i = particles.length - 1; i >= 0; i--) {
          const pt = particles[i];
          pt.life += dt;
          if (pt.life >= pt.maxLife) { particles.splice(i, 1); continue; }
          pt.x += pt.vx * dt;
          pt.y += pt.vy * dt;
          if (pt.kind === 'smoke') {
            pt.r += 26 * dt;
            pt.vx *= 0.97;
          }
        }
      }

      function drawParticles() {
        for (let i = 0; i < particles.length; i++) {
          const pt = particles[i];
          const k = pt.life / pt.maxLife;
          const a = 1 - k;
          if (pt.kind === 'smoke') {
            ctx.globalAlpha = a * 0.62;
            ctx.fillStyle = pt.col;
            ctx.beginPath(); ctx.arc(pt.x, pt.y, pt.r, 0, 6.28); ctx.fill();
          } else if (pt.kind === 'streak') {
            ctx.globalAlpha = a;
            ctx.strokeStyle = pt.col;
            ctx.lineWidth = 1.6;
            ctx.beginPath(); ctx.moveTo(pt.x, pt.y); ctx.lineTo(pt.x, pt.y + pt.r); ctx.stroke();
          } else if (pt.kind === 'star') {
            ctx.globalAlpha = a;
            drawStar4(ctx, pt.x, pt.y, pt.r * (1 - k * 0.3), pt.col, pt.life * 3);
          } else {
            ctx.globalAlpha = a;
            ctx.fillStyle = pt.col;
            ctx.beginPath(); ctx.arc(pt.x, pt.y, pt.r * (1 - k * 0.45), 0, 6.28); ctx.fill();
          }
        }
        ctx.globalAlpha = 1;
      }

      function drawScene(prog, elapsed) {
        const lFloat = Math.max(0, Math.min(ROCKET_LAYERS.length - 1, prog));
        const li = Math.floor(lFloat);
        const lf = lFloat - li;
        const lA = ROCKET_LAYERS[li];
        const lB = ROCKET_LAYERS[Math.min(ROCKET_LAYERS.length - 1, li + 1)];
        const sky = ctx.createLinearGradient(0, 0, 0, H);
        sky.addColorStop(0, lerpHex(lA.sky0, lB.sky0, lf));
        sky.addColorStop(1, lerpHex(lA.sky1, lB.sky1, lf));
        ctx.fillStyle = sky;
        ctx.fillRect(0, 0, W, H);

        // Multi-depth twinkling stars fading in smoothly
        const starAlpha = smoothstep(1.9, 3.3, lFloat);
        if (starAlpha > 0.01) {
          for (let i = 0; i < starsBg.length; i++) {
            const s = starsBg[i];
            const tw = 0.55 + 0.45 * Math.sin(elapsed * 3.1 + s.tw);
            ctx.globalAlpha = starAlpha * tw;
            ctx.fillStyle = s.tint;
            const sy = ((s.y * H + starScroll * s.depth) % H + H) % H;
            ctx.beginPath(); ctx.arc(s.x * W, sy, s.r, 0, 6.28); ctx.fill();
          }
          ctx.globalAlpha = 1;
        }

        // Rotating spiral galaxy (7.0+)
        const galAlpha = smoothstep(7.0, 7.9, lFloat);
        if (galAlpha > 0.01) {
          ctx.save();
          ctx.translate(W * 0.5, H * 0.25);
          ctx.globalAlpha = galAlpha;
          const neb = ctx.createRadialGradient(0, 0, 4, 0, 0, 125);
          neb.addColorStop(0, 'rgba(255,255,255,0.85)');
          neb.addColorStop(0.28, 'rgba(196,181,253,0.55)');
          neb.addColorStop(0.62, 'rgba(236,72,153,0.22)');
          neb.addColorStop(1, 'rgba(15,23,42,0)');
          ctx.fillStyle = neb;
          ctx.beginPath(); ctx.arc(0, 0, 125, 0, 6.28); ctx.fill();
          ctx.rotate(elapsed * 0.22);
          ctx.strokeStyle = 'rgba(196,181,253,0.38)';
          ctx.lineWidth = 8;
          ctx.lineCap = 'round';
          for (let arm = 0; arm < 3; arm++) {
            ctx.save();
            ctx.rotate((arm * Math.PI * 2) / 3);
            ctx.beginPath();
            for (let a = 0; a < 2.2; a += 0.14) {
              const rad = a * 34;
              const px = Math.cos(a) * rad, py = Math.sin(a) * rad * 0.58;
              a === 0 ? ctx.moveTo(px, py) : ctx.lineTo(px, py);
            }
            ctx.stroke();
            ctx.restore();
          }
          ctx.restore();
        }

        // Multi-ribbon aurora (2.1..4.7)
        const aurAlpha = bandAlpha(lFloat, 2.0, 2.9, 3.6, 4.7);
        if (aurAlpha > 0.01) {
          ctx.save();
          for (let r = 0; r < 2; r++) {
            ctx.globalAlpha = aurAlpha * (r === 0 ? 0.36 : 0.22);
            const g = ctx.createLinearGradient(0, 0, W, 0);
            g.addColorStop(0, 'rgba(20,196,155,0)');
            g.addColorStop(0.28, r === 0 ? '#14C49B' : '#38BDF8');
            g.addColorStop(0.65, '#8B5CF6');
            g.addColorStop(1, 'rgba(139,92,246,0)');
            ctx.strokeStyle = g;
            ctx.lineWidth = r === 0 ? 32 : 20;
            ctx.lineCap = 'round';
            ctx.beginPath();
            for (let x = -20; x <= W + 20; x += 20) {
              const y = H * (0.28 + r * 0.12) + Math.sin(x * 0.013 + elapsed * (1.2 + r * 0.5)) * 22;
              x === -20 ? ctx.moveTo(x, y) : ctx.lineTo(x, y);
            }
            ctx.stroke();
          }
          ctx.restore();
        }

        // Ground, sun, rolling hills, houses, trees, launchpad & gantry tower (0..1.5)
        const groundAlpha = 1 - smoothstep(1.05, 1.55, lFloat);
        if (groundAlpha > 0.01) {
          const drop = lFloat * H * 0.92;
          const gy = H - 48 + drop;
          ctx.save();
          ctx.globalAlpha = groundAlpha;

          // Warm glowing sun
          const sunX = W * 0.17, sunY = H * 0.22 + drop * 0.24;
          const sunHalo = ctx.createRadialGradient(sunX, sunY, 8, sunX, sunY, 64);
          sunHalo.addColorStop(0, 'rgba(255,243,168,0.92)');
          sunHalo.addColorStop(0.45, 'rgba(255,212,71,0.34)');
          sunHalo.addColorStop(1, 'rgba(255,212,71,0)');
          ctx.fillStyle = sunHalo;
          ctx.beginPath(); ctx.arc(sunX, sunY, 64, 0, 6.28); ctx.fill();
          ctx.fillStyle = '#FFE066';
          ctx.beginPath(); ctx.arc(sunX, sunY, 22, 0, 6.28); ctx.fill();

          // Back rolling hill
          ctx.fillStyle = '#43A047';
          ctx.beginPath();
          ctx.moveTo(0, gy + 12);
          ctx.quadraticCurveTo(W * 0.28, gy - 54, W * 0.62, gy - 12);
          ctx.quadraticCurveTo(W * 0.85, gy - 44, W, gy - 4);
          ctx.lineTo(W, H + 40); ctx.lineTo(0, H + 40);
          ctx.closePath(); ctx.fill();

          // Front meadow
          const mg = ctx.createLinearGradient(0, gy - 8, 0, gy + 60);
          mg.addColorStop(0, '#66BB6A');
          mg.addColorStop(1, '#388E3C');
          ctx.fillStyle = mg;
          ctx.fillRect(0, gy, W, H + 50);

          // Pine trees
          const drawTree = (tx, ts) => {
            ctx.fillStyle = '#6D4C41';
            ctx.fillRect(tx - 3 * ts, gy - 8 * ts, 6 * ts, 10 * ts);
            ctx.fillStyle = '#2E7D32';
            ctx.beginPath(); ctx.moveTo(tx - 14 * ts, gy - 8 * ts); ctx.lineTo(tx, gy - 32 * ts); ctx.lineTo(tx + 14 * ts, gy - 8 * ts); ctx.closePath(); ctx.fill();
            ctx.fillStyle = '#43A047';
            ctx.beginPath(); ctx.moveTo(tx - 11 * ts, gy - 20 * ts); ctx.lineTo(tx, gy - 40 * ts); ctx.lineTo(tx + 11 * ts, gy - 20 * ts); ctx.closePath(); ctx.fill();
          };
          drawTree(Math.max(76, W * 0.24), 0.9);
          drawTree(Math.min(W - 84, W * 0.77), 1.0);

          // Cozy houses with glowing windows
          [[20, '#FFE0B2', '#E53935'], [W - 68, '#FFF59D', '#5E35B1']].forEach(([hx, wc, rc]) => {
            ctx.fillStyle = wc;
            ctx.fillRect(hx, gy - 30, 44, 30);
            ctx.fillStyle = rc;
            ctx.beginPath(); ctx.moveTo(hx - 6, gy - 30); ctx.lineTo(hx + 22, gy - 54); ctx.lineTo(hx + 50, gy - 30); ctx.closePath(); ctx.fill();
            ctx.fillStyle = '#FFF9C4';
            ctx.fillRect(hx + 9, gy - 21, 11, 10);
            ctx.fillRect(hx + 25, gy - 21, 11, 10);
            ctx.strokeStyle = '#8D6E63'; ctx.lineWidth = 1.5;
            ctx.strokeRect(hx + 9, gy - 21, 11, 10);
            ctx.strokeRect(hx + 25, gy - 21, 11, 10);
            // Chimney smoke puff
            const chY = gy - 52 - ((elapsed * 14) % 18);
            ctx.fillStyle = `rgba(255,255,255,${(0.55 * (1 - ((elapsed * 14) % 18) / 18)).toFixed(2)})`;
            ctx.beginPath(); ctx.arc(hx + 34, chY, 4.5, 0, 6.28); ctx.fill();
          });

          // Launchpad concrete + steel gantry tower + blinking red beacon
          ctx.fillStyle = '#94A3B8';
          ctx.beginPath(); ctx.roundRect(W / 2 - 52, gy - 8, 104, 14, 6); ctx.fill();
          ctx.fillStyle = '#64748B';
          ctx.fillRect(W / 2 - 40, gy - 2, 80, 5);
          const tx = W / 2 + 34;
          ctx.strokeStyle = '#CBD5E1'; ctx.lineWidth = 2.5;
          ctx.strokeRect(tx, gy - 88, 12, 80);
          ctx.beginPath();
          for (let y = 0; y < 76; y += 16) {
            ctx.moveTo(tx, gy - 8 - y); ctx.lineTo(tx + 12, gy - 24 - y);
          }
          ctx.stroke();
          ctx.fillStyle = Math.sin(elapsed * 5) > 0 ? '#FF4D5E' : '#7F1D1D';
          ctx.beginPath(); ctx.arc(tx + 6, gy - 92, 3.6, 0, 6.28); ctx.fill();
          ctx.restore();
        }

        // Soft curved Earth horizon in stratosphere/orbit (2.0..5.5)
        const earthAlpha = bandAlpha(lFloat, 2.0, 2.8, 4.5, 5.5);
        if (earthAlpha > 0.01) {
          ctx.save();
          ctx.globalAlpha = earthAlpha;
          const R = Math.max(260, W * 0.72);
          const ey = H + R * 0.68 + (lFloat - 2.9) * H * 0.42;
          const rim = ctx.createRadialGradient(W / 2, ey, R - 4, W / 2, ey, R + 28);
          rim.addColorStop(0, 'rgba(96,165,250,0.75)');
          rim.addColorStop(1, 'rgba(96,165,250,0)');
          ctx.fillStyle = rim;
          ctx.beginPath(); ctx.arc(W / 2, ey, R + 28, 0, 6.28); ctx.fill();
          const eg = ctx.createRadialGradient(W * 0.45, ey - R * 0.45, 20, W / 2, ey, R);
          eg.addColorStop(0, '#38BDF8');
          eg.addColorStop(0.55, '#1D4ED8');
          eg.addColorStop(1, '#1E3A8A');
          ctx.fillStyle = eg;
          ctx.beginPath(); ctx.arc(W / 2, ey, R, 0, 6.28); ctx.fill();
          ctx.clip();
          ctx.fillStyle = 'rgba(74,222,128,0.52)';
          ctx.beginPath(); ctx.ellipse(W * 0.36, ey - R * 0.86, 68, 22, -0.15, 0, 6.28); ctx.fill();
          ctx.beginPath(); ctx.ellipse(W * 0.68, ey - R * 0.82, 54, 18, 0.22, 0, 6.28); ctx.fill();
          ctx.fillStyle = 'rgba(255,255,255,0.34)';
          ctx.beginPath(); ctx.ellipse(W * 0.5 + Math.sin(elapsed * 0.3) * 20, ey - R * 0.90, 92, 10, 0.08, 0, 6.28); ctx.fill();
          ctx.restore();
        }

        // Clouds & translucent rainbow (0.0..2.8)
        const cloudAlpha = bandAlpha(lFloat, -0.2, 0.35, 1.85, 2.75);
        if (cloudAlpha > 0.01) {
          const rbAlpha = bandAlpha(lFloat, 0.2, 0.7, 1.45, 2.1);
          if (rbAlpha > 0.01) {
            ctx.save();
            ctx.globalAlpha = rbAlpha * 0.58;
            const rbCols = ['#FF4D5E', '#FF9A3D', '#FFD447', '#14C49B', '#2596FF', '#8B5CF6'];
            rbCols.forEach((c, i) => {
              ctx.strokeStyle = c; ctx.lineWidth = 6;
              ctx.beginPath(); ctx.arc(W * 0.82, H * 0.74 + (lFloat - 0.8) * 90, 98 - i * 6, Math.PI, Math.PI * 1.72); ctx.stroke();
            });
            ctx.restore();
          }
          cloudsSeed.forEach(cl => {
            const y = ((cl.oy * H + cloudScroll * cl.d) % (H + 90) + (H + 90)) % (H + 90) - 45;
            const x = cl.cx * W + Math.sin(elapsed * 0.4 + cl.oy * 8) * 10;
            drawPuffyCloud(ctx, x, y, cl.s, cloudAlpha * (0.62 + 0.28 * cl.d));
          });
        }

        // Vector cartoon airplane (1.3..3.1)
        const planeAlpha = bandAlpha(lFloat, 1.3, 1.75, 2.45, 3.05);
        if (planeAlpha > 0.01) {
          const px = ((elapsed * 95) % (W + 170)) - 85;
          const py = H * 0.30 + Math.sin(elapsed * 1.4) * 8;
          drawVectorPlane(ctx, px, py, 0.95, planeAlpha);
        }

        // Vector satellite & comet (3.3..5.8)
        const orbAlpha = bandAlpha(lFloat, 3.3, 3.85, 4.9, 5.7);
        if (orbAlpha > 0.01) {
          drawVectorSatellite(ctx, W * 0.19 + Math.sin(elapsed * 0.8) * 18, H * 0.24 + Math.cos(elapsed * 0.6) * 8, elapsed, orbAlpha);
          const cxCom = W + 60 - ((elapsed * 125) % (W + 190));
          drawVectorComet(ctx, cxCom, H * 0.17 + Math.sin(elapsed * 0.9) * 12, orbAlpha);
        }

        // 3D-shaded Moon with waving flag (4.2..6.5)
        const moonAlpha = bandAlpha(lFloat, 4.2, 4.75, 5.65, 6.45);
        if (moonAlpha > 0.01) {
          const mx = W * 0.76, my = H * 0.25 + (lFloat - 5.0) * 48;
          ctx.save();
          ctx.globalAlpha = moonAlpha;
          const mHalo = ctx.createRadialGradient(mx, my, 24, mx, my, 68);
          mHalo.addColorStop(0, 'rgba(226,232,240,0.42)');
          mHalo.addColorStop(1, 'rgba(226,232,240,0)');
          ctx.fillStyle = mHalo;
          ctx.beginPath(); ctx.arc(mx, my, 68, 0, 6.28); ctx.fill();
          const mGrad = ctx.createRadialGradient(mx - 14, my - 14, 6, mx, my, 42);
          mGrad.addColorStop(0, '#F8FAFC');
          mGrad.addColorStop(0.65, '#CBD5E1');
          mGrad.addColorStop(1, '#64748B');
          ctx.fillStyle = mGrad;
          ctx.beginPath(); ctx.arc(mx, my, 42, 0, 6.28); ctx.fill();
          ctx.fillStyle = 'rgba(100,116,139,0.42)';
          [[mx - 10, my - 10, 9], [mx + 12, my + 10, 11], [mx - 16, my + 14, 6], [mx + 14, my - 14, 5]].forEach(([x, y, r]) => {
            ctx.beginPath(); ctx.arc(x, y, r, 0, 6.28); ctx.fill();
          });
          if (phase === 'done' && reachedLayer >= 5) {
            ctx.fillStyle = '#E2E8F0';
            ctx.fillRect(mx - 1, my - 68, 3, 28);
            const wave = Math.sin(elapsed * 6) * 2.5;
            ctx.fillStyle = '#FF4D5E';
            ctx.beginPath();
            ctx.moveTo(mx + 2, my - 68);
            ctx.quadraticCurveTo(mx + 17, my - 70 + wave, mx + 34, my - 67);
            ctx.lineTo(mx + 34, my - 51);
            ctx.quadraticCurveTo(mx + 17, my - 54 + wave, mx + 2, my - 52);
            ctx.closePath();
            ctx.fill();
            ctx.fillStyle = '#FFFFFF';
            ctx.font = 'bold 8.5px sans-serif';
            ctx.fillText(String(p.name || '').slice(0, 6), mx + 5, my - 57 + wave * 0.4);
          }
          ctx.restore();
        }

        // 3D-shaded Mars with polar cap (5.3..7.4)
        const marsAlpha = bandAlpha(lFloat, 5.3, 5.85, 6.7, 7.4);
        if (marsAlpha > 0.01) {
          const rx = W * 0.22, ry = H * 0.27 + (lFloat - 6.0) * 44;
          ctx.save();
          ctx.globalAlpha = marsAlpha;
          const mHalo = ctx.createRadialGradient(rx, ry, 20, rx, ry, 58);
          mHalo.addColorStop(0, 'rgba(249,115,22,0.42)');
          mHalo.addColorStop(1, 'rgba(249,115,22,0)');
          ctx.fillStyle = mHalo;
          ctx.beginPath(); ctx.arc(rx, ry, 58, 0, 6.28); ctx.fill();
          const rg = ctx.createRadialGradient(rx - 12, ry - 12, 4, rx, ry, 34);
          rg.addColorStop(0, '#FB923C');
          rg.addColorStop(0.6, '#DC2626');
          rg.addColorStop(1, '#7C2D12');
          ctx.save();
          ctx.beginPath(); ctx.arc(rx, ry, 34, 0, 6.28);
          ctx.fillStyle = rg;
          ctx.fill();
          ctx.clip();
          ctx.fillStyle = 'rgba(124,45,18,0.34)';
          ctx.fillRect(rx - 38, ry - 4, 76, 9);
          ctx.fillRect(rx - 38, ry + 11, 76, 7);
          const capG = ctx.createRadialGradient(rx - 2, ry - 32, 2, rx, ry - 30, 18);
          capG.addColorStop(0, 'rgba(255,251,245,0.92)');
          capG.addColorStop(1, 'rgba(255,237,213,0.0)');
          ctx.fillStyle = capG;
          ctx.beginPath(); ctx.ellipse(rx, ry - 28, 22, 12, 0, 0, 6.28); ctx.fill();
          ctx.restore();
          ctx.restore();
        }

        // Split-ring Saturn: back ring -> planet -> front ring (6.2..8.5)
        const satAlpha = smoothstep(6.2, 6.8, lFloat);
        if (satAlpha > 0.01) {
          const sx = W * 0.76, sy = H * 0.25 + (lFloat - 7.0) * 32;
          ctx.save();
          ctx.translate(sx, sy);
          ctx.rotate(-0.26);
          ctx.globalAlpha = satAlpha;
          // Back ring half
          ctx.strokeStyle = 'rgba(246,211,101,0.72)'; ctx.lineWidth = 8;
          ctx.beginPath(); ctx.ellipse(0, 0, 52, 14, 0, Math.PI, Math.PI * 2); ctx.stroke();
          ctx.strokeStyle = 'rgba(254,240,138,0.5)'; ctx.lineWidth = 3;
          ctx.beginPath(); ctx.ellipse(0, 0, 44, 11.5, 0, Math.PI, Math.PI * 2); ctx.stroke();
          // Planet sphere
          ctx.save();
          const sg = ctx.createRadialGradient(-9, -9, 3, 0, 0, 26);
          sg.addColorStop(0, '#FEF3C7');
          sg.addColorStop(0.55, '#F59E0B');
          sg.addColorStop(1, '#92400E');
          ctx.fillStyle = sg;
          ctx.beginPath(); ctx.arc(0, 0, 26, 0, 6.28); ctx.fill();
          ctx.clip();
          ctx.fillStyle = 'rgba(180,83,9,0.28)';
          ctx.fillRect(-28, -9, 56, 6);
          ctx.fillRect(-28, 5, 56, 7);
          ctx.restore();
          // Front ring half
          ctx.strokeStyle = 'rgba(253,224,71,0.92)'; ctx.lineWidth = 8;
          ctx.beginPath(); ctx.ellipse(0, 0, 52, 14, 0, 0, Math.PI); ctx.stroke();
          ctx.strokeStyle = 'rgba(255,251,235,0.65)'; ctx.lineWidth = 3;
          ctx.beginPath(); ctx.ellipse(0, 0, 44, 11.5, 0, 0, Math.PI); ctx.stroke();
          ctx.restore();
        }

        // Smooth rocket position, organic bob, tilt, and shake
        const padY = H - 88;
        const cruiseY = H * 0.55;
        let rx = W / 2;
        let ry = padY;
        let tilt = 0;
        const rScale = H < 230 ? 0.76 : 0.90;

        if (phase === 'idle') {
          ry = padY + Math.sin(elapsed * 2.2) * 1.6;
        } else if (phase === 'countdown') {
          rx = W / 2 + Math.sin(elapsed * 52) * 1.8;
          ry = padY + Math.sin(elapsed * 42) * 0.7;
        } else if (phase === 'flying') {
          const liftoff = smoothstep(0, 0.22, flightU);
          ry = padY + (cruiseY - padY) * liftoff + Math.sin(elapsed * 3.0) * 3.5 * liftoff;
          const shakeFade = 1 - smoothstep(0, 0.28, flightU);
          rx = W / 2 + Math.sin(elapsed * 58) * 2.6 * shakeFade;
          tilt = Math.sin(elapsed * 2.0) * 0.032 * liftoff;
        } else {
          ry = cruiseY + Math.sin(elapsed * 2.4) * 5;
          tilt = Math.sin(elapsed * 1.5) * 0.035;
        }

        drawParticles();

        ctx.save();
        ctx.translate(rx, ry);
        ctx.rotate(tilt);
        drawRocket(ctx, 0, 0, rScale, elapsed, phase === 'flying', curThrust);
        ctx.restore();

        // Sleek vertical altitude progress rail on the right
        const railX = W - 12;
        const railTop = 52;
        const railBot = H - 18;
        const railH = Math.max(60, railBot - railTop);
        ctx.save();
        ctx.strokeStyle = 'rgba(255,255,255,0.22)';
        ctx.lineWidth = 3;
        ctx.lineCap = 'round';
        ctx.beginPath(); ctx.moveTo(railX, railTop); ctx.lineTo(railX, railBot); ctx.stroke();
        const maxIdx = ROCKET_LAYERS.length - 1;
        const fracP = Math.max(0, Math.min(1, lFloat / maxIdx));
        const curRailY = railBot - fracP * railH;
        const rg = ctx.createLinearGradient(0, railBot, 0, curRailY);
        rg.addColorStop(0, '#FF9F1C'); rg.addColorStop(1, '#38BDF8');
        ctx.strokeStyle = rg;
        ctx.lineWidth = 3;
        ctx.beginPath(); ctx.moveTo(railX, railBot); ctx.lineTo(railX, curRailY); ctx.stroke();
        for (let i = 0; i <= maxIdx; i++) {
          const dy = railBot - (i / maxIdx) * railH;
          ctx.fillStyle = lFloat >= i - 0.05 ? '#FFFFFF' : 'rgba(255,255,255,0.32)';
          ctx.beginPath(); ctx.arc(railX, dy, i === reachedLayer ? 3.2 : 2, 0, 6.28); ctx.fill();
        }
        ctx.fillStyle = '#FFE066';
        ctx.beginPath(); ctx.arc(railX, curRailY, 4.5, 0, 6.28); ctx.fill();
        ctx.restore();

        return { rx, ry, rScale };
      }

      const btnLaunch = body.querySelector('#btnLaunch');
      const btnGoLearn = body.querySelector('#btnGoLearn');
      if (btnGoLearn) btnGoLearn.onclick = () => C.go(C.home);

      let durMs = 6000;
      function loop(now) {
        if (!cv.isConnected || tab !== 'launch') return;
        const dt = Math.min(0.05, Math.max(0.001, (now - lastNow) / 1000));
        lastNow = now;
        animTime += dt;

        if (phase === 'flying') {
          flightU = Math.min(1, (now - startTs) / durMs);
          const ease = easeInOutCubic(flightU);
          curSpeed = Math.sin(flightU * Math.PI);
          curThrust = 0.45 + 0.55 * (1 - smoothstep(0.76, 1.0, flightU));
          lastProg = ease * targetInfo.layerIdx;
          curAlt = Math.round(ease * targetInfo.altM);
          altEl.textContent = fmtAlt(curAlt);

          const curL = Math.floor(lastProg + 0.08);
          if (curL > reachedLayer && curL < ROCKET_LAYERS.length) {
            reachedLayer = curL;
            layEl.textContent = `${ROCKET_LAYERS[curL].emoji} ${ROCKET_LAYERS[curL].name}`;
            if (rAudio) rAudio.chime(curL);
          }

          if (flightU >= 1) {
            phase = 'done';
            curSpeed = 0;
            curThrust = 0;
            if (rAudio) { rAudio.stop(); rAudio = null; }
            C.sfx.win();
            const lay = targetInfo.layer;
            resultTimer = setTimeout(() => {
              if (!cv.isConnected || phase !== 'done') return;
              resEl.style.display = 'flex';
              resEl.innerHTML = `
                <div class="r-res-card">
                  <div class="r-res-em">${lay.emoji}</div>
                  <h3>${isRecord ? '🏆 Новый рекорд!' : 'Полёт завершён!'}</h3>
                  <p>Высота: <b>${fmtAlt(targetInfo.altM)}</b><br>Слой: <b>${lay.name}</b></p>
                  <button type="button" class="big-btn" id="rAgain" style="--c:#14C49B;--cd:#0E9B79;--fg:#fff;padding:10px 18px;font-size:15px">Отлично!</button>
                </div>`;
              resEl.querySelector('#rAgain').onclick = () => {
                stopAnim();
                phase = 'idle';
                renderLaunchView();
              };
            }, 420);
            C.speak(isRecord ? 'Ура! Новый рекорд!' : 'Здорово! Отличный полёт!');
          }
        } else if (phase === 'countdown') {
          curSpeed = 0;
          curThrust = 0.25 + 0.1 * Math.sin(animTime * 24);
        } else {
          curSpeed = 0;
          curThrust = 0;
        }

        starScroll += (12 + curSpeed * 260) * dt;
        cloudScroll += (8 + curSpeed * 210) * dt;

        const pos = drawScene(lastProg, animTime);
        updateParticles(dt, pos.rx, pos.ry, pos.rScale);
        rafId = requestAnimationFrame(loop);
      }

      if (btnLaunch) {
        btnLaunch.onclick = () => {
          if (phase !== 'idle') return;
          fuelUsed = p.rocket.fuel;
          if (fuelUsed < 1) return;
          targetInfo = altForFuel(fuelUsed);
          isRecord = targetInfo.altM > (p.rocket.maxAltM || 0);
          p.rocket.fuel = 0; // Вариант А: сжигается только бак, общие звёзды профиля НЕ уменьшаются!
          p.rocket.flights = (p.rocket.flights || 0) + 1;
          if (isRecord) p.rocket.maxAltM = targetInfo.altM;
          for (let i = 0; i <= targetInfo.layerIdx; i++) {
            const lid = ROCKET_LAYERS[i].id;
            if (!p.rocket.planets.includes(lid)) p.rocket.planets.push(lid);
          }
          C.saveProfiles();

          btnLaunch.disabled = true;
          btnLaunch.textContent = 'Обратный отсчёт…';
          phase = 'countdown';
          burstDone = false;
          particles = [];
          countVal = 3;
          cntEl.style.display = 'flex';
          cntEl.innerHTML = '<span>3</span>';
          playNote(440, 0.16, 'sine', 0.2);
          C.speak('Три!');

          countTimer = setInterval(() => {
            countVal--;
            if (countVal > 0) {
              cntEl.innerHTML = `<span>${countVal}</span>`;
              playNote(440 + (3 - countVal) * 110, 0.16, 'sine', 0.2);
              C.speak(countVal === 2 ? 'Два!' : 'Один!');
            } else {
              clearInterval(countTimer); countTimer = null;
              cntEl.innerHTML = '<span>ПУСК!</span>';
              C.speak('Пуск!');
              playNote(880, 0.35, 'triangle', 0.26);
              countHideTimer = setTimeout(() => { cntEl.style.display = 'none'; }, 520);
              phase = 'flying';
              flightU = 0;
              startTs = performance.now();
              reachedLayer = -1;
              durMs = Math.max(5800, 4600 + targetInfo.layerIdx * 1050);
              rAudio = startRocketAudio();
            }
          }, 900);
        };
      }

      if (launchResizeFn) global.removeEventListener('resize', launchResizeFn);
      launchResizeFn = () => { if (cv.isConnected && tab === 'launch') size(); };
      global.addEventListener('resize', launchResizeFn);
      size();
      lastNow = performance.now();
      rafId = requestAnimationFrame(loop);
    }

    function renderShopView() {
      stopAnim();
      const maxAlt = p.rocket.maxAltM || 0;
      const bodyCards = ROCKET_BODIES.map(b => {
        const locked = maxAlt < b.minAlt;
        const on = p.rocket.body === b.id;
        return `<button type="button" class="ws-item ${on ? 'on' : ''} ${locked ? 'locked' : ''}" data-body="${b.id}" ${locked ? 'disabled' : ''}>
          <span class="ws-dot" style="background:${b.main};border-color:${b.dark}"></span>
          <b>${b.name}</b><small>${locked ? 'с ' + fmtAlt(b.minAlt) : on ? 'выбрано' : 'открыто'}</small>
        </button>`;
      }).join('');
      const wingCards = ROCKET_WINGS.map(w => {
        const locked = maxAlt < w.minAlt;
        const on = p.rocket.wings === w.id;
        return `<button type="button" class="ws-item ${on ? 'on' : ''} ${locked ? 'locked' : ''}" data-wing="${w.id}" ${locked ? 'disabled' : ''}>
          <b>${w.name}</b><small>${locked ? 'с ' + fmtAlt(w.minAlt) : on ? 'выбрано' : 'открыто'}</small>
        </button>`;
      }).join('');
      const trailCards = ROCKET_TRAILS.map(tr => {
        const locked = maxAlt < tr.minAlt;
        const on = p.rocket.trail === tr.id;
        return `<button type="button" class="ws-item ${on ? 'on' : ''} ${locked ? 'locked' : ''}" data-trail="${tr.id}" ${locked ? 'disabled' : ''}>
          <span style="font-size:22px">${tr.emoji}</span>
          <b>${tr.name}</b><small>${locked ? 'с ' + fmtAlt(tr.minAlt) : on ? 'выбрано' : 'открыто'}</small>
        </button>`;
      }).join('');

      body.innerHTML = `
        <div class="p-card"><h3>Цвет корпуса</h3><div class="workshop-grid">${bodyCards}</div></div>
        <div class="p-card"><h3>Форма крыльев</h3><div class="workshop-grid">${wingCards}</div></div>
        <div class="p-card"><h3>Звёздный след</h3><div class="workshop-grid">${trailCards}</div></div>
        <div class="p-card" style="text-align:center"><canvas id="wsPrev" class="ws-prev-cv" style="width:180px;height:200px;border-radius:18px"></canvas></div>
      `;
      const pcv = body.querySelector('#wsPrev');
      const pctx = pcv.getContext('2d');
      const dpr = Math.min(2, global.devicePixelRatio || 1);
      const PW = 180, PH = 200;
      pcv.width = PW * dpr; pcv.height = PH * dpr;
      pctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      const t0 = performance.now();
      function paintPrev(now) {
        if (!pcv.isConnected || tab !== 'shop') return;
        const t = ((now || performance.now()) - t0) / 1000;
        const bg = pctx.createLinearGradient(0, 0, 0, PH);
        bg.addColorStop(0, '#070B22'); bg.addColorStop(1, '#1A1344');
        pctx.fillStyle = bg;
        pctx.fillRect(0, 0, PW, PH);
        for (let i = 0; i < 24; i++) {
          const s = starsBg[i];
          const tw = 0.45 + 0.55 * Math.sin(t * 3 + s.tw);
          pctx.globalAlpha = tw;
          pctx.fillStyle = s.tint;
          const sy = ((s.y * PH + t * 28 * s.depth) % PH);
          pctx.beginPath(); pctx.arc(s.x * PW, sy, s.r, 0, 6.28); pctx.fill();
        }
        pctx.globalAlpha = 1;
        pctx.save();
        pctx.translate(PW / 2, 86 + Math.sin(t * 2.8) * 4);
        pctx.rotate(Math.sin(t * 1.9) * 0.03);
        drawRocket(pctx, 0, 0, 0.88, t, true, 0.8);
        pctx.restore();
        rafId = requestAnimationFrame(paintPrev);
      }
      rafId = requestAnimationFrame(paintPrev);

      body.querySelectorAll('[data-body]').forEach(btn => btn.onclick = () => {
        p.rocket.body = btn.dataset.body; C.saveProfiles(); C.sfx.tap(); renderShopView();
      });
      body.querySelectorAll('[data-wing]').forEach(btn => btn.onclick = () => {
        p.rocket.wings = btn.dataset.wing; C.saveProfiles(); C.sfx.tap(); renderShopView();
      });
      body.querySelectorAll('[data-trail]').forEach(btn => btn.onclick = () => {
        p.rocket.trail = btn.dataset.trail; C.saveProfiles(); C.sfx.tap(); renderShopView();
      });
    }

    el.querySelectorAll('.r-tab').forEach(btn => btn.onclick = () => {
      stopAnim();
      phase = 'idle';
      tab = btn.dataset.tab;
      el.querySelectorAll('.r-tab').forEach(x => x.classList.toggle('on', x === btn));
      if (tab === 'launch') renderLaunchView();
      else renderShopView();
    });
    el.querySelector('#bk').onclick = () => { stopAnim(); C.go(C.home); };
    renderLaunchView();
    return stopAnim;
  }

  /* ---------- МОДУЛЬ 2: ПРИКЛЮЧЕНИЕ ДНЯ ---------- */
  function getDailyPlan(p) {
    ensureProfileModules(p);
    const tk = todayKey();
    if (p.daily.today !== tk) {
      p.daily.today = tk;
      p.daily.doneSteps = [];
    }
    const pool = C.activeSections().map(s => s.id);
    const seed = dateSeed(tk + ':' + p.id);
    // Deterministic pick of 3 distinct sections
    const chosen = [];
    let s = seed;
    const avail = pool.slice();
    while (chosen.length < 3 && avail.length) {
      s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
      const idx = s % avail.length;
      chosen.push(avail.splice(idx, 1)[0]);
    }
    return { today: tk, steps: chosen, doneSteps: p.daily.doneSteps, completedToday: p.daily.dates.includes(tk) };
  }

  function openDailyScreen() {
    const p = ensureProfileModules(C.curProfile());
    if (!p) return C.go(C.home);
    const plan = getDailyPlan(p);
    const dayLabels = ['Пн', 'Вт', 'Ср', 'Чт', 'Пт', 'Сб', 'Вс'];
    const now = new Date();
    const dow = (now.getDay() + 6) % 7; // Mon=0..Sun=6
    const calHtml = dayLabels.map((lbl, i) => {
      const d = new Date(now);
      d.setDate(now.getDate() - (dow - i));
      const dk = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
      const ok = p.daily.dates.includes(dk);
      const isToday = i === dow;
      return `<div class="d-day ${ok ? 'ok' : ''} ${isToday ? 'today' : ''}"><span>${lbl}</span><b>${ok ? '★' : d.getDate()}</b></div>`;
    }).join('');

    const stepsHtml = plan.steps.map((sid, i) => {
      const sec = C.secById(sid);
      const done = plan.doneSteps.includes(i);
      return `<button type="button" class="d-step ${done ? 'done' : ''}" data-i="${i}" style="--c:${sec.color};--cd:${sec.dark}">
        ${C.chEl(sec.guide, 'd-av')}
        <div class="d-txt"><b>Шаг ${i + 1}: ${C.esc(sec.name)}</b><small>${done ? 'Выполнено!' : '3–4 минуты · нажми, чтобы начать'}</small></div>
        <span class="d-mark">${done ? '✅' : '▶'}</span>
      </button>`;
    }).join('');

    const el = C.h(`<div class="screen">
      <div class="top">
        <button class="icon-btn" id="bk" aria-label="Назад">${C.IC.back}</button>
        <h1>Приключение дня<small>3 коротких задания из разных разделов</small></h1>
      </div>
      <div class="scroll">
        <div class="p-card">
          <h3>Календарь недели</h3>
          <div class="daily-cal">${calHtml}</div>
          <p style="margin:10px 0 0;font-size:13px;color:var(--ink2)">
            ${plan.completedToday ? '🎉 Миссия дня выполнена! Награда получена: +5 топлива в ракету и +3 звезды!' : 'Выполни все 3 шага и получи супер-награду: <b>+5 ⚡ топлива в ракету</b> и новую наклейку!'}
          </p>
        </div>
        <div class="daily-steps">${stepsHtml}</div>
        ${plan.completedToday
          ? `<button type="button" class="big-btn" id="goRocket" style="width:100%;margin-top:12px;--c:#FF6B35;--cd:#D94A17;--fg:#fff">🚀 К запуску ракеты!</button>`
          : `<button type="button" class="big-btn" id="startNext" style="width:100%;margin-top:12px;--c:#14C49B;--cd:#0E9B79;--fg:#fff">▶ Продолжить приключение</button>`}
      </div>
    </div>`);
    global.document.getElementById('app').appendChild(el);

    function startStep(i) {
      const sid = plan.steps[i];
      C.sfx.tap();
      C.go(C.lesson, sid, -1, {
        mode: 'daily',
        dailyStep: i,
        onDailyDone: () => C.go(openDailyScreen)
      });
    }
    el.querySelectorAll('.d-step').forEach(b => b.onclick = () => startStep(+b.dataset.i));
    const nxt = el.querySelector('#startNext');
    if (nxt) nxt.onclick = () => {
      const idx = plan.steps.findIndex((_, i) => !plan.doneSteps.includes(i));
      startStep(idx >= 0 ? idx : 0);
    };
    const gr = el.querySelector('#goRocket');
    if (gr) gr.onclick = () => C.go(openRocketScreen);
    el.querySelector('#bk').onclick = () => C.go(C.home);
  }

  /* ---------- МОДУЛЬ 3: ЖИВОЙ АЛЬБОМ НАКЛЕЕК ---------- */
  function sceneBgSvg(kind) {
    if (kind === 'space') {
      return `<svg viewBox="0 0 600 400" xmlns="http://www.w3.org/2000/svg" preserveAspectRatio="xMidYMid slice">
        <defs><linearGradient id="spg" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#0A1033"/><stop offset="1" stop-color="#221754"/></linearGradient></defs>
        <rect width="600" height="400" fill="url(#spg)"/>
        <circle cx="90" cy="80" r="34" fill="#FDE68A"/><circle cx="104" cy="70" r="28" fill="#0A1033"/>
        <circle cx="490" cy="110" r="46" fill="#3B82F6"/><path d="M465 95 q25 18 45 -5 q-5 35 -35 30 z" fill="#22C55E" opacity=".7"/>
        ${[[40,180],[180,60],[260,120],[340,55],[420,160],[540,220],[130,260],[310,210],[220,300],[460,290]].map(([x,y],i)=>`<circle cx="${x}" cy="${y}" r="${i%3===0?3:1.8}" fill="#fff" opacity=".85"/>`).join('')}
        <ellipse cx="300" cy="400" rx="340" ry="70" fill="#475569"/>
        <ellipse cx="300" cy="395" rx="280" ry="45" fill="#64748B"/>
      </svg>`;
    }
    return `<svg viewBox="0 0 600 400" xmlns="http://www.w3.org/2000/svg" preserveAspectRatio="xMidYMid slice">
      <defs><linearGradient id="mdg" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#8FD4FF"/><stop offset="1" stop-color="#E7F7FF"/></linearGradient></defs>
      <rect width="600" height="400" fill="url(#mdg)"/>
      <circle cx="510" cy="70" r="42" fill="#FFD447"/>
      <ellipse cx="140" cy="80" rx="52" ry="18" fill="#fff" opacity=".88"/><ellipse cx="170" cy="74" rx="32" ry="16" fill="#fff" opacity=".88"/>
      <ellipse cx="360" cy="60" rx="44" ry="14" fill="#fff" opacity=".78"/>
      <path d="M0 250 Q160 190 320 250 T600 230 V400 H0 Z" fill="#7BD389"/>
      <path d="M0 300 Q200 250 380 305 T600 285 V400 H0 Z" fill="#5CC273"/>
      <rect x="64" y="190" width="16" height="58" fill="#8B5A2B"/><circle cx="72" cy="175" r="36" fill="#3FA65A"/>
      <rect x="498" y="210" width="14" height="48" fill="#8B5A2B"/><path d="M505 130 L542 220 H468 Z" fill="#2E8F4A"/>
    </svg>`;
  }

  function openStickerScreen() {
    const p = ensureProfileModules(C.curProfile());
    if (!p) return C.go(C.home);
    let scene = 'meadow';
    let selUid = null;
    let uidSeq = Date.now();

    const el = C.h(`<div class="screen">
      <div class="top">
        <button class="icon-btn" id="bk" aria-label="Назад">${C.IC.back}</button>
        <h1>Альбом наклеек<small>Открыто: ${p.stickers.unlocked.length} из ${STICKERS.length}</small></h1>
        <button type="button" class="icon-btn sm-bar" id="stClear" title="Очистить сцену" aria-label="Очистить">🗑</button>
      </div>
      <div class="rocket-tabs">
        <button type="button" class="r-tab on" data-sc="meadow">🌿 Поляна</button>
        <button type="button" class="r-tab" data-sc="space">🌌 Космос</button>
      </div>
      <div class="sticker-wrap">
        <div class="sticker-stage" id="stStage"></div>
        <div class="sticker-ctrl" id="stCtrl" style="display:none">
          <button type="button" class="sc-btn" id="scMinus">➖</button>
          <button type="button" class="sc-btn" id="scPlus">➕</button>
          <button type="button" class="sc-btn del" id="scDel">🗑</button>
        </div>
        <div class="sticker-tray" id="stTray"></div>
      </div>
    </div>`);
    global.document.getElementById('app').appendChild(el);
    const stage = el.querySelector('#stStage');
    const ctrl = el.querySelector('#stCtrl');
    const tray = el.querySelector('#stTray');

    function renderStage() {
      const placed = p.stickers.placed[scene] || [];
      stage.innerHTML = `<div class="st-bg">${sceneBgSvg(scene)}</div>` +
        placed.map(it => {
          const st = STICKERS.find(s => s.id === it.id);
          if (!st) return '';
          const sz = it.s || 1.0;
          const pic = (C && C.renderPic) ? C.renderPic(st.e) : st.e;
          return `<div class="st-item ${selUid === it.u ? 'sel' : ''}" data-u="${it.u}" style="left:${it.x}%;top:${it.y}%;font-size:${Math.round(42 * sz)}px">${pic}</div>`;
        }).join('');
      ctrl.style.display = selUid ? 'flex' : 'none';

      stage.querySelectorAll('.st-item').forEach(node => {
        const u = +node.dataset.u;
        let dragId = null;
        node.addEventListener('pointerdown', ev => {
          ev.stopPropagation();
          selUid = u;
          dragId = ev.pointerId;
          try { node.setPointerCapture(ev.pointerId); } catch (e) {}
          stage.querySelectorAll('.st-item').forEach(x => x.classList.toggle('sel', x === node));
          ctrl.style.display = 'flex';
        });
        node.addEventListener('pointermove', ev => {
          if (ev.pointerId !== dragId) return;
          const r = stage.getBoundingClientRect();
          const x = Math.max(6, Math.min(94, ((ev.clientX - r.left) / r.width) * 100));
          const y = Math.max(10, Math.min(90, ((ev.clientY - r.top) / r.height) * 100));
          node.style.left = x + '%';
          node.style.top = y + '%';
          const item = (p.stickers.placed[scene] || []).find(it => it.u === u);
          if (item) { item.x = Math.round(x * 10) / 10; item.y = Math.round(y * 10) / 10; }
        });
        const end = ev => {
          if (ev.pointerId !== dragId) return;
          dragId = null;
          C.saveProfiles();
        };
        node.addEventListener('pointerup', end);
        node.addEventListener('pointercancel', end);
      });
    }

    function renderTray() {
      const unlocked = new Set(p.stickers.unlocked);
      tray.innerHTML = STICKERS.map(st => {
        const ok = unlocked.has(st.id);
        const pic = (C && C.renderPic) ? C.renderPic(st.e) : st.e;
        return `<button type="button" class="st-pick ${ok ? '' : 'locked'}" data-sid="${st.id}" ${ok ? '' : 'disabled'} title="${C.esc(st.name)}">
          <span>${ok ? pic : '🔒'}</span>
        </button>`;
      }).join('');
      tray.querySelectorAll('[data-sid]').forEach(btn => btn.onclick = () => {
        const id = btn.dataset.sid;
        const u = ++uidSeq;
        p.stickers.placed[scene].push({ u, id, x: 30 + Math.random() * 40, y: 30 + Math.random() * 40, s: 1.0 });
        selUid = u;
        C.sfx.ok();
        C.saveProfiles();
        renderStage();
      });
    }

    stage.addEventListener('pointerdown', () => {
      if (selUid) { selUid = null; renderStage(); }
    });
    el.querySelector('#scMinus').onclick = () => {
      const it = p.stickers.placed[scene].find(x => x.u === selUid);
      if (it) { it.s = Math.max(0.6, +(Number(it.s || 1) - 0.2).toFixed(1)); C.saveProfiles(); renderStage(); }
    };
    el.querySelector('#scPlus').onclick = () => {
      const it = p.stickers.placed[scene].find(x => x.u === selUid);
      if (it) { it.s = Math.min(2.0, +(Number(it.s || 1) + 0.2).toFixed(1)); C.saveProfiles(); renderStage(); }
    };
    el.querySelector('#scDel').onclick = () => {
      p.stickers.placed[scene] = p.stickers.placed[scene].filter(x => x.u !== selUid);
      selUid = null; C.sfx.tap(); C.saveProfiles(); renderStage();
    };
    el.querySelector('#stClear').onclick = () => {
      if (!p.stickers.placed[scene].length) return;
      p.stickers.placed[scene] = []; selUid = null; C.sfx.tap(); C.saveProfiles(); renderStage();
    };
    el.querySelectorAll('[data-sc]').forEach(b => b.onclick = () => {
      scene = b.dataset.sc; selUid = null;
      el.querySelectorAll('[data-sc]').forEach(x => x.classList.toggle('on', x === b));
      renderStage();
    });
    el.querySelector('#bk').onclick = () => C.go(C.home);
    renderTray();
    renderStage();
  }

  /* ---------- МОДУЛЬ 5: ГАРДЕРОБ, КАРТА НАВЫКОВ, ПЕРЕНОС ПРОФИЛЕЙ ---------- */
  function openWardrobeScreen() {
    const p = ensureProfileModules(C.curProfile());
    if (!p) return C.go(C.home);
    const stars = C.totalStars(p);

    const el = C.h(`<div class="screen">
      <div class="top">
        <button class="icon-btn" id="bk" aria-label="Назад">${C.IC.back}</button>
        <h1>Гардероб<small>Укрась своего героя!</small></h1>
        <div class="pill"><span class="st">★</span>${stars}</div>
      </div>
      <div class="scroll">
        <div class="p-card" style="text-align:center">
          <div id="wPrev" class="wardrobe-prev">${C.chEl(p.avatar, 'w-av', p.outfit)}</div>
          <p style="margin:6px 0 0;font-weight:800">${C.esc(p.name)}</p>
        </div>
        <div class="wardrobe-grid" id="wGrid"></div>
      </div>
    </div>`);
    global.document.getElementById('app').appendChild(el);
    const grid = el.querySelector('#wGrid');
    const prev = el.querySelector('#wPrev');

    function render() {
      grid.innerHTML = OUTFITS.map(o => {
        const locked = stars < o.minStars;
        const on = (p.outfit || 'none') === o.id;
        return `<button type="button" class="ws-item ${on ? 'on' : ''} ${locked ? 'locked' : ''}" data-o="${o.id}" ${locked ? 'disabled' : ''}>
          <span style="font-size:28px">${o.emoji}</span>
          <b>${o.name}</b>
          <small>${locked ? 'с ' + o.minStars + ' ★' : on ? 'надето' : 'открыто'}</small>
        </button>`;
      }).join('');
      grid.querySelectorAll('[data-o]').forEach(b => b.onclick = () => {
        p.outfit = b.dataset.o;
        C.saveProfiles();
        C.sfx.ok();
        prev.innerHTML = C.chEl(p.avatar, 'w-av', p.outfit);
        render();
      });
    }
    el.querySelector('#bk').onclick = () => C.go(C.home);
    render();
  }

  function renderSkillRadarSvg(p) {
    const secs = C.activeSections();
    const n = secs.length;
    const cx = 130, cy = 120, R = 78;
    const pts = [];
    const axes = [];
    const labels = [];
    const rings = [0.33, 0.66, 1.0].map(f => {
      const rp = secs.map((_, i) => {
        const a = -Math.PI / 2 + (i * Math.PI * 2) / n;
        return `${(cx + Math.cos(a) * R * f).toFixed(1)},${(cy + Math.sin(a) * R * f).toFixed(1)}`;
      }).join(' ');
      return `<polygon points="${rp}" fill="none" stroke="#DCE7F5" stroke-width="1.5"/>`;
    }).join('');

    let best = null, worst = null;
    secs.forEach((s, i) => {
      const sk = C.KBEngine.getSkill(p, s.id);
      const frac = Math.max(0.12, Math.min(1, (sk - 0.2) / 2.8));
      if (!best || sk > best.sk) best = { name: s.name, sk };
      if (!worst || sk < worst.sk) worst = { name: s.name, sk };
      const a = -Math.PI / 2 + (i * Math.PI * 2) / n;
      const ax = cx + Math.cos(a) * R, ay = cy + Math.sin(a) * R;
      axes.push(`<line x1="${cx}" y1="${cy}" x2="${ax.toFixed(1)}" y2="${ay.toFixed(1)}" stroke="#DCE7F5" stroke-width="1.2"/>`);
      pts.push(`${(cx + Math.cos(a) * R * frac).toFixed(1)},${(cy + Math.sin(a) * R * frac).toFixed(1)}`);
      const lx = cx + Math.cos(a) * (R + 24), ly = cy + Math.sin(a) * (R + 18);
      const shortName = s.name.split(' ')[0];
      labels.push(`<text x="${lx.toFixed(1)}" y="${ly.toFixed(1)}" font-size="10.5" font-weight="800" fill="#3B4966" text-anchor="middle" dominant-baseline="middle">${C.esc(shortName)}</text>`);
    });

    const poly = `<polygon points="${pts.join(' ')}" fill="rgba(125,82,255,.22)" stroke="#7D52FF" stroke-width="2.5" stroke-linejoin="round"/>`;
    const insight = best && worst
      ? `Сильная сторона: <b>${C.esc(best.name)}</b>${best.name !== worst.name ? ` · На этой неделе полезно потренировать: <b>${C.esc(worst.name)}</b>` : ''}.`
      : '';
    return `<div class="radar-wrap"><svg viewBox="0 0 260 240" class="radar-svg">${rings}${axes.join('')}${poly}${labels.join('')}</svg></div><p style="margin:6px 0 0;font-size:12.5px;color:var(--ink2)">${insight}</p>`;
  }

  function encodeUtf8B64(str) {
    return btoa(unescape(encodeURIComponent(str)));
  }
  function decodeUtf8B64(b64) {
    return decodeURIComponent(escape(atob(b64.trim())));
  }
  function buildTransferPayload() {
    return JSON.stringify({
      app: 'kids-learning',
      v: 1,
      ts: Date.now(),
      profiles: C.getProfiles()
    });
  }
  function applyImportedPayload(rawText) {
    let txt = String(rawText || '').trim();
    if (!txt) return { ok: false, msg: 'Пустые данные' };
    if (txt[0] !== '{') {
      try { txt = decodeUtf8B64(txt); } catch (e) { return { ok: false, msg: 'Неверный код переноса' }; }
    }
    let parsed;
    try { parsed = JSON.parse(txt); } catch (e) { return { ok: false, msg: 'Не удалось прочитать JSON' }; }
    const arr = Array.isArray(parsed) ? parsed : (parsed && Array.isArray(parsed.profiles) ? parsed.profiles : null);
    if (!arr || !arr.length) return { ok: false, msg: 'В файле нет профилей' };
    const clean = arr.filter(x => x && typeof x === 'object' && typeof x.name === 'string' && x.name.trim());
    if (!clean.length) return { ok: false, msg: 'Не найден ни один корректный профиль' };
    C.replaceProfiles(clean);
    return { ok: true, msg: `Импортировано профилей: ${clean.length}` };
  }

  function renderTransferHtml() {
    return `<div class="transfer-box">
      <div class="t-row">
        <button type="button" class="big-btn ghost" id="expJson" style="font-size:13px;padding:8px 12px">📤 Скачать .json</button>
        <button type="button" class="big-btn ghost" id="expCode" style="font-size:13px;padding:8px 12px">📋 Код переноса</button>
        <label class="big-btn ghost" style="font-size:13px;padding:8px 12px;cursor:pointer">📥 Из файла<input type="file" id="impFile" accept=".json,application/json" style="display:none"></label>
      </div>
      <textarea id="trText" class="tr-text" rows="2" placeholder="Код переноса (можно вставить сюда и нажать «Загрузить код»)"></textarea>
      <div class="t-row">
        <button type="button" class="big-btn" id="impCodeBtn" style="font-size:13px;padding:8px 14px;--c:#2596FF;--cd:#1462B8;--fg:#fff">Загрузить код</button>
        <span id="trMsg" style="font-size:12.5px;color:var(--ink2);align-self:center"></span>
      </div>
    </div>`;
  }

  function bindTransferHandlers(el, onReload) {
    const txt = el.querySelector('#trText');
    const msg = el.querySelector('#trMsg');
    if (!txt || !msg) return;
    const ej = el.querySelector('#expJson');
    if (ej) ej.onclick = () => {
      const data = buildTransferPayload();
      try {
        const blob = new Blob([data], { type: 'application/json' });
        const url = URL.createObjectURL(blob);
        const a = global.document.createElement('a');
        a.href = url; a.download = 'kolobok-profiles.json';
        global.document.body.appendChild(a); a.click(); a.remove();
        setTimeout(() => URL.revokeObjectURL(url), 1000);
        msg.textContent = 'Файл сохранён!';
      } catch (e) {
        txt.value = encodeUtf8B64(data);
        msg.textContent = 'Код сформирован в поле ниже';
      }
    };
    const ec = el.querySelector('#expCode');
    if (ec) ec.onclick = () => {
      const code = encodeUtf8B64(buildTransferPayload());
      txt.value = code;
      if (global.navigator && global.navigator.clipboard && global.navigator.clipboard.writeText) {
        global.navigator.clipboard.writeText(code).then(() => { msg.textContent = 'Код скопирован!'; }).catch(() => { msg.textContent = 'Код готов в поле!'; });
      } else {
        msg.textContent = 'Код готов в поле!';
      }
    };
    const ifl = el.querySelector('#impFile');
    if (ifl) ifl.onchange = ev => {
      const f = ev.target.files && ev.target.files[0];
      if (!f) return;
      const r = new FileReader();
      r.onload = () => {
        const res = applyImportedPayload(r.result);
        msg.textContent = res.msg;
        if (res.ok) { C.sfx.ok(); setTimeout(() => { if (el.isConnected) onReload(); }, 400); }
      };
      r.readAsText(f);
    };
    const icb = el.querySelector('#impCodeBtn');
    if (icb) icb.onclick = () => {
      const res = applyImportedPayload(txt.value);
      msg.textContent = res.msg;
      if (res.ok) { C.sfx.ok(); setTimeout(() => { if (el.isConnected) onReload(); }, 400); }
    };
  }

  /* ---------- МОДУЛЬ 4: НОВЫЕ РАЗДЕЛЫ (Музыка и ритм + Окружающий мир) ---------- */
  const XYLO_NOTES = [
    { name: 'До',  freq: 261.63, col: '#FF5A5F' },
    { name: 'Ре',  freq: 293.66, col: '#FF9A3D' },
    { name: 'Ми',  freq: 329.63, col: '#FFD447' },
    { name: 'Фа',  freq: 349.23, col: '#22C55E' },
    { name: 'Соль',freq: 392.00, col: '#2596FF' },
    { name: 'Ля',  freq: 440.00, col: '#7D52FF' },
    { name: 'Си',  freq: 493.88, col: '#EC4899' }
  ];

  function registerRunners(RUN) {
    const stopVoiceNow = () => { if (global.KBVoices && typeof global.KBVoices.stop === 'function') global.KBVoices.stop(); };

    // 1. Ксилофон: повтори мелодию
    RUN.xylorepeat = (stage, L, api) => {
      const bars = XYLO_NOTES.slice(0, Math.max(5, Math.min(7, L.poolSize || 5)));
      const wrap = C.h(`<div class="center xylo-wrap">
        <button type="button" class="listen" id="xPlay">${C.IC.sound}Послушать</button>
        <div class="xylo-bars">${bars.map((n, i) => `<button type="button" class="xylo-bar" data-i="${i}" style="background:${n.col};height:${130 - i * 8}px"><span>${n.name}</span></button>`).join('')}</div>
      </div>`);
      stage.appendChild(wrap);
      const btns = wrap.querySelectorAll('.xylo-bar');
      let round = 0, seq = [], pos = 0, lock = true, alive = true, timers = [];
      const later = (fn, ms) => { const id = setTimeout(() => { if (alive) fn(); }, ms); timers.push(id); };
      const startFirst = async fn => {
        if (api.waitSpeech) { try { await api.waitSpeech(); } catch (e) {} }
        if (!alive) return;
        later(fn, 220);
      };
      function flash(i) {
        const b = btns[i]; if (!b) return;
        b.classList.add('hit');
        playNote(bars[i].freq, 0.42, 'triangle', 0.66);
        later(() => b.classList.remove('hit'), 260);
      }
      function playSeq() {
        lock = true;
        api.say('Слушай мелодию!', { silent: true });
        seq.forEach((nIdx, k) => later(() => flash(nIdx), 350 + k * 560));
        later(() => { lock = false; api.say('Повтори на ксилофоне!', { silent: true }); }, 420 + seq.length * 560);
      }
      function nextRound() {
        api.dots(L.rounds, round);
        pos = 0;
        seq = Array.from({ length: L.notes || 2 }, () => C.rnd(bars.length));
        playSeq();
      }
      btns.forEach(b => b.onclick = () => {
        if (lock) return;
        const i = +b.dataset.i;
        flash(i);
        if (i === seq[pos]) {
          pos++;
          if (pos >= seq.length) {
            lock = true; round++; api.dots(L.rounds, round);
            api.good('Молодец! Точно!', { silent: true });
            if (round >= (L.rounds || 3)) api.done(0);
            else later(nextRound, 900);
          }
        } else {
          lock = true;
          api.bad('Почти! Послушай ещё раз.', { silent: true });
          pos = 0;
          later(playSeq, 900);
        }
      });
      wrap.querySelector('#xPlay').onclick = () => { if (!lock) { stopVoiceNow(); playSeq(); } };
      api.onHint(() => { if (!lock) { stopVoiceNow(); playSeq(); } });
      startFirst(nextRound);
      return () => { alive = false; timers.forEach(clearTimeout); };
    };

    // 2. Выше или ниже?
    RUN.pitchcmp = (stage, L, api) => {
      const rounds = L.rounds || 4;
      const minSemi = L.minSemi || 3;
      const basePool = [261.63, 293.66, 329.63, 349.23, 392.00, 440.00];
      const tasks = Array.from({ length: rounds }, () => {
        const up = C.rnd(2) === 0;
        const f1 = basePool[C.rnd(basePool.length - 1)];
        const semi = minSemi + C.rnd(4);
        const f2 = f1 * Math.pow(2, (up ? semi : -semi) / 12);
        const playPair = () => { playNote(f1, 0.42, 'triangle', 0.66, 0); playNote(f2, 0.48, 'triangle', 0.66, 0.62); };
        return {
          display: `<button type="button" class="listen big-listen" data-pp="1">${C.IC.sound}Послушать два звука</button>`,
          prompt: 'Второй звук выше или ниже?',
          options: [
            { html: '⬆️ Выше', txt: 1, correct: up },
            { html: '⬇️ Ниже', txt: 1, correct: !up }
          ],
          onShow: playPair
        };
      });
      let alive = true, ts = [];
      const later = (fn, ms) => { const id = setTimeout(() => { if (alive) fn(); }, ms); ts.push(id); };
      const startFirst = async fn => {
        if (api.waitSpeech) { try { await api.waitSpeech(); } catch (e) {} }
        if (!alive) return;
        later(fn, 220);
      };
      const wrap = C.h('<div class="center"></div>'); stage.appendChild(wrap);
      let k = 0, busy = false;
      function show() {
        const t = tasks[k]; busy = false; api.dots(tasks.length, k);
        wrap.innerHTML = `<div class="display">${t.display}</div><div class="options">${t.options.map((o, i) => `<button type="button" class="opt txt" data-i="${i}">${o.html}</button>`).join('')}</div>`;
        if (k > 0) api.say(t.prompt, { silent: true });
        wrap.querySelector('[data-pp]').onclick = () => { stopVoiceNow(); t.onShow(); };
        if (k === 0) startFirst(() => t.onShow());
        else later(() => t.onShow(), 350);
        wrap.querySelectorAll('.opt').forEach(b => b.onclick = async () => {
          if (busy) return;
          const o = t.options[+b.dataset.i];
          if (o.correct) {
            busy = true; b.classList.add('right');
            await api.good('Верно!', { silent: true });
            later(() => { k++; if (k < tasks.length) show(); else { api.dots(tasks.length, tasks.length); api.done(0); } }, 550);
          } else {
            b.classList.remove('wrong'); void b.offsetWidth; b.classList.add('wrong');
            api.bad('Послушай ещё раз!', { silent: true });
            t.onShow();
          }
        });
      }
      api.onHint(async () => {
        await api.say(L.hint || 'Послушай два звука и выбери: второй выше или ниже?', { rate: C.RATE ? C.RATE.hint : 0.78 });
        if (!alive) return;
        later(() => tasks[k].onShow(), 180);
      });
      show();
      return () => { alive = false; ts.forEach(clearTimeout); };
    };

    // 3. Длинный и короткий звук
    RUN.soundlen = (stage, L, api) => {
      const rounds = L.rounds || 4;
      let k = 0, busy = false, alive = true, ts = [];
      const later = (fn, ms) => { const id = setTimeout(() => { if (alive) fn(); }, ms); ts.push(id); };
      const startFirst = async fn => {
        if (api.waitSpeech) { try { await api.waitSpeech(); } catch (e) {} }
        if (!alive) return;
        later(fn, 220);
      };
      const tasks = Array.from({ length: rounds }, (_, i) => {
        const isLong = (i + C.rnd(2)) % 2 === 0;
        const freq = [329.63, 392.00, 440.00][C.rnd(3)];
        const play = () => playNote(freq, isLong ? 1.05 : 0.18, 'triangle', 0.68, 0);
        return { isLong, play };
      });
      const wrap = C.h('<div class="center"></div>'); stage.appendChild(wrap);
      function show() {
        const t = tasks[k]; busy = false; api.dots(tasks.length, k);
        wrap.innerHTML = `<div class="display"><button type="button" class="listen big-listen" id="slBtn">${C.IC.sound}Послушать звук</button></div>
          <div class="options">
            <button type="button" class="opt txt" data-l="0">⚡ Короткий</button>
            <button type="button" class="opt txt" data-l="1">〰️ Длинный</button>
          </div>`;
        if (k > 0) api.say('Звук короткий или длинный?', { silent: true });
        wrap.querySelector('#slBtn').onclick = () => { stopVoiceNow(); t.play(); };
        if (k === 0) startFirst(() => t.play());
        else later(() => t.play(), 350);
        wrap.querySelectorAll('.opt').forEach(b => b.onclick = () => {
          if (busy) return;
          if ((+b.dataset.l === 1) === t.isLong) {
            busy = true; b.classList.add('right');
            api.good('Правильно!', { silent: true });
            later(() => { k++; if (k < tasks.length) show(); else { api.dots(tasks.length, tasks.length); api.done(0); } }, 550);
          } else {
            b.classList.remove('wrong'); void b.offsetWidth; b.classList.add('wrong');
            api.bad('Попробуй послушать ещё раз!', { silent: true });
            t.play();
          }
        });
      }
      api.onHint(async () => {
        await api.say(L.hint || 'Послушай звук: он короткий или длинный?', { rate: C.RATE ? C.RATE.hint : 0.78 });
        if (!alive) return;
        later(() => tasks[k].play(), 180);
      });
      show();
      return () => { alive = false; ts.forEach(clearTimeout); };
    };

    // 4. Повтори ритм (барабан)
    RUN.rhythm = (stage, L, api) => {
      const rounds = L.rounds || 3;
      const beats = L.beats || 3;
      let round = 0, pattern = [], pos = 0, lock = true, alive = true, ts = [];
      const wrap = C.h(`<div class="center">
        <button type="button" class="listen" id="rhPlay">${C.IC.sound}Послушать ритм</button>
        <div class="rh-dots" id="rhDots"></div>
        <button type="button" class="rh-drum" id="rhDrum">🥁<span>ТУК!</span></button>
      </div>`);
      stage.appendChild(wrap);
      const dotsEl = wrap.querySelector('#rhDots');
      const drum = wrap.querySelector('#rhDrum');
      const later = (fn, ms) => { const id = setTimeout(() => { if (alive) fn(); }, ms); ts.push(id); };
      const startFirst = async fn => {
        if (api.waitSpeech) { try { await api.waitSpeech(); } catch (e) {} }
        if (!alive) return;
        later(fn, 220);
      };
      function paintDots(activeIdx) {
        dotsEl.innerHTML = pattern.map((gap, i) => `<i class="${gap === 2 ? 'wide' : ''} ${i < activeIdx ? 'on' : ''}"></i>`).join('');
      }
      function playPat() {
        lock = true; paintDots(0);
        let t = 350;
        pattern.forEach((gap, i) => {
          later(() => { playDrum(); paintDots(i + 1); }, t);
          t += gap === 2 ? 620 : 320;
        });
        later(() => { lock = false; paintDots(0); api.say('Постучи по барабану!', { silent: true }); }, t + 200);
      }
      function nextRound() {
        api.dots(rounds, round); pos = 0;
        pattern = Array.from({ length: beats }, (_, i) => i === beats - 1 ? 1 : (C.rnd(2) === 0 ? 1 : 2));
        playPat();
      }
      drum.onpointerdown = ev => {
        ev.preventDefault();
        if (lock) return;
        playDrum();
        drum.classList.remove('hit'); void drum.offsetWidth; drum.classList.add('hit');
        pos++;
        paintDots(pos);
        if (pos >= pattern.length) {
          lock = true; round++; api.dots(rounds, round);
          api.good('Отличный ритм!', { silent: true });
          if (round >= rounds) api.done(0);
          else later(nextRound, 900);
        }
      };
      wrap.querySelector('#rhPlay').onclick = () => { if (!lock) { stopVoiceNow(); playPat(); } };
      api.onHint(() => { if (!lock) { stopVoiceNow(); playPat(); } });
      startFirst(nextRound);
      return () => { alive = false; ts.forEach(clearTimeout); };
    };

    // 5. Цвета вокруг + смешивание красок
    const COLOR_BANK = [
      { n: 'красный', hex: '#EF4444' }, { n: 'синий', hex: '#2563EB' }, { n: 'жёлтый', hex: '#FACC15' },
      { n: 'зелёный', hex: '#22C55E' }, { n: 'оранжевый', hex: '#F97316' }, { n: 'фиолетовый', hex: '#8B5CF6' },
      { n: 'розовый', hex: '#EC4899' }, { n: 'голубой', hex: '#38BDF8' }
    ];
    const MIX_BANK = [
      { a: '#2563EB', b: '#FACC15', res: 'зелёный', hex: '#22C55E' },
      { a: '#EF4444', b: '#FACC15', res: 'оранжевый', hex: '#F97316' },
      { a: '#EF4444', b: '#2563EB', res: 'фиолетовый', hex: '#8B5CF6' },
      { a: '#EF4444', b: '#FFFFFF', res: 'розовый', hex: '#F472B6' },
      { a: '#2563EB', b: '#FFFFFF', res: 'голубой', hex: '#38BDF8' }
    ];
    RUN.colors = (stage, L, api) => {
      const rounds = L.rounds || 4, optN = L.optCount || 3;
      const tasks = Array.from({ length: rounds }, (_, i) => {
        if (L.mix && i % 2 === 1) {
          const m = MIX_BANK[C.rnd(MIX_BANK.length)];
          const wrongs = C.shuffle(COLOR_BANK.filter(c => c.n !== m.res)).slice(0, optN - 1);
          const ans = { n: m.res, hex: m.hex };
          return {
            display: `<div class="mix-row"><span class="sw" style="background:${m.a}"></span><b>+</b><span class="sw" style="background:${m.b}"></span><b>= ?</b></div>`,
            prompt: 'Какой цвет получится?',
            options: C.shuffle([ans, ...wrongs]).map(c => ({ html: `<span class="sw-sm" style="background:${c.hex}"></span>`, correct: c.n === ans.n }))
          };
        }
        const ans = COLOR_BANK[C.rnd(COLOR_BANK.length)];
        const wrongs = C.shuffle(COLOR_BANK.filter(c => c.n !== ans.n)).slice(0, optN - 1);
        return {
          display: `<div class="q-word">Где ${ans.n}?</div>`,
          prompt: `Найди ${ans.n} цвет!`,
          options: C.shuffle([ans, ...wrongs]).map(c => ({ html: `<span class="sw-sm" style="background:${c.hex}"></span>`, correct: c.n === ans.n }))
        };
      });
      return C.choiceTasks(stage, api, tasks, { tol: 0 });
    };

    // 6. Геометрические фигуры
    const SHAPES = [
      { n: 'круг', svg: '<circle cx="50" cy="50" r="36" fill="#2596FF"/>' },
      { n: 'квадрат', svg: '<rect x="16" y="16" width="68" height="68" rx="6" fill="#FF6B35"/>' },
      { n: 'треугольник', svg: '<polygon points="50,12 88,84 12,84" fill="#14C49B"/>' },
      { n: 'овал', svg: '<ellipse cx="50" cy="50" rx="42" ry="26" fill="#7D52FF"/>' },
      { n: 'прямоугольник', svg: '<rect x="10" y="26" width="80" height="48" rx="6" fill="#EC4899"/>' },
      { n: 'ромб', svg: '<polygon points="50,10 88,50 50,90 12,50" fill="#F59E0B"/>' },
      { n: 'звезда', svg: '<polygon points="50,8 61,35 90,37 68,56 75,85 50,70 25,85 32,56 10,37 39,35" fill="#FFC107"/>' },
      { n: 'пятиугольник', svg: '<polygon points="50,10 88,38 74,84 26,84 12,38" fill="#10B981"/>' }
    ];
    RUN.shapes = (stage, L, api) => {
      const pool = SHAPES.slice(0, Math.min(SHAPES.length, L.maxShapes || 4));
      const rounds = L.rounds || 4, optN = L.optCount || 3;
      const tasks = Array.from({ length: rounds }, () => {
        const ans = pool[C.rnd(pool.length)];
        const wrongs = C.shuffle(pool.filter(x => x.n !== ans.n)).slice(0, optN - 1);
        return {
          display: `<div class="q-word">Где ${ans.n}?</div>`,
          prompt: `Найди ${ans.n}!`,
          options: C.shuffle([ans, ...wrongs]).map(sh => ({ html: `<svg viewBox="0 0 100 100" class="sh-svg">${sh.svg}</svg>`, correct: sh.n === ans.n }))
        };
      });
      return C.choiceTasks(stage, api, tasks, { tol: 0 });
    };

    // 7. Времена года
    const SEASONS = [
      { n: 'Зима', e: '❄️', clues: ['⛄ ❄️ 🎿', '🧤 🎄 🌨️', '🛷 🧊 ⛄'] },
      { n: 'Весна', e: '🌸', clues: ['🌱 🌷 🐦', '🌸 ☀️ 🦋', '💧 🌼 🐝'] },
      { n: 'Лето', e: '☀️', clues: ['☀️ 🏖️ 🍉', '🍓 🌻 🍦', '🦋 🏊 ☀️'] },
      { n: 'Осень', e: '🍂', clues: ['🍂 🍄 ☔', '🍁 🦔 🎃', '🌧️ 🍂 🧣'] }
    ];
    RUN.seasons = (stage, L, api) => {
      const rounds = L.rounds || 4;
      const tasks = Array.from({ length: rounds }, (_, i) => {
        const ans = SEASONS[i % 4];
        const clue = ans.clues[C.rnd(ans.clues.length)];
        return {
          display: `<div class="season-clue">${(C && C.renderPic) ? C.renderPic(clue) : clue}</div>`,
          prompt: 'Какое это время года?',
          options: SEASONS.map(s => ({ html: `${s.e} ${s.n}`, txt: 1, correct: s.n === ans.n }))
        };
      });
      return C.choiceTasks(stage, api, tasks, { tol: 0 });
    };

    // 8. Съедобное / несъедобное
    const EDIBLE = ['🍎', '🍌', '🍓', '🥕', '🍞', '🧀', '🍉', '🍐', '🍪', '🍯'];
    const NON_EDIBLE = ['🪨', '🔨', '👟', '📚', '🔑', '⚽', '🧸', '🪑', '🎈', '🚗'];
    RUN.edible = (stage, L, api) => {
      const rounds = L.rounds || 4, optN = L.optCount || 3;
      const tasks = Array.from({ length: rounds }, (_, i) => {
        const askNon = L.allowNon && i % 2 === 1;
        const goodPool = askNon ? NON_EDIBLE : EDIBLE;
        const badPool = askNon ? EDIBLE : NON_EDIBLE;
        const ans = goodPool[C.rnd(goodPool.length)];
        const wrongs = C.shuffle(badPool).slice(0, optN - 1);
        return {
          display: `<div class="q-word">${askNon ? 'Что НЕЛЬЗЯ есть?' : 'Что можно съесть?'}</div>`,
          prompt: askNon ? 'Выбери несъедобное!' : 'Выбери то, что можно съесть!',
          options: C.shuffle([ans, ...wrongs]).map(em => ({ html: em, correct: em === ans }))
        };
      });
      return C.choiceTasks(stage, api, tasks, { tol: 0 });
    };

    // 9. Кто где живёт?
    const HABITATS = [
      { n: 'В лесу', e: '🌲', animals: ['🐻', '🦊', '🦉', '🦔', '🐺'] },
      { n: 'В море', e: '🌊', animals: ['🐳', '🐬', '🐙', '🐠', '🦀'] },
      { n: 'На ферме', e: '🏡', animals: ['🐮', '🐷', '🐔', '🐑', '🐴'] },
      { n: 'На Севере', e: '🧊', animals: ['🐧', '🐻‍❄️', '🦭'] }
    ];
    RUN.habitat = (stage, L, api) => {
      const rounds = L.rounds || 4, optN = L.optCount || 3;
      const tasks = Array.from({ length: rounds }, (_, i) => {
        const hab = HABITATS[i % HABITATS.length];
        const ans = hab.animals[C.rnd(hab.animals.length)];
        const otherAnimals = HABITATS.filter(h => h.n !== hab.n).flatMap(h => h.animals);
        const wrongs = C.shuffle(otherAnimals).slice(0, optN - 1);
        return {
          display: `<div class="q-word">${hab.e} Кто живёт: ${hab.n.toLowerCase()}?</div>`,
          prompt: `Кто живёт ${hab.n.toLowerCase()}?`,
          options: C.shuffle([ans, ...wrongs]).map(em => ({ html: (C && C.renderPic) ? C.renderPic(em) : em, correct: em === ans }))
        };
      });
      return C.choiceTasks(stage, api, tasks, { tol: 0 });
    };
  }

  function init(ctx) {
    C = ctx;
    if (C && C.RUN) registerRunners(C.RUN);
  }

  global.KBModules = {
    init,
    ensureProfileModules,
    onLessonDone,
    openRocketScreen,
    openDailyScreen,
    openStickerScreen,
    openWardrobeScreen,
    getOutfitSvg,
    renderSkillRadarSvg,
    renderTransferHtml,
    bindTransferHandlers,
    getDailyPlan,
    altForFuel,
    STICKERS,
    OUTFITS
  };
})(window);
