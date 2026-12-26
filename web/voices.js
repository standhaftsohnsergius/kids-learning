'use strict';
/* ===================== Встроенные голоса (офлайн HD) для «Школы Колобка» v1.8 =====================
 * Классический скрипт (без ES-модулей) для совместимости с Android WebView file://.
 * Использует window.KBVoiceMaps из voices-data.js и аудио-спрайты audio/<id>.mp3.
 * Экспортирует window.KBVoices.
 */
(function (global) {
  const VOICES = [
    {
      id: 'xenia',
      name: 'Ксения',
      desc: 'Тёплый женский голос · встроенный офлайн HD (33/33 букв)',
      file: 'audio/xenia.mp3'
    },
    {
      id: 'eugene',
      name: 'Евгений',
      desc: 'Добрый мужской голос · встроенный офлайн HD',
      file: 'audio/eugene.mp3'
    },
    {
      id: 'cast',
      name: 'Голоса героев (бета)',
      desc: '6 персонажей · в доработке (часть фраз подхватывает Ксения) · офлайн HD',
      file: 'audio/cast.mp3'
    }
  ];

  const VOICE_MAP = {};
  VOICES.forEach(v => { VOICE_MAP[v.id] = v; });

  const INTER_CLIP_GAP_MS = 60;
  const RATE_TO_SPEED = [
    [0.70, 0.92],
    [0.77, 0.94],
    [0.80, 0.95],
    [0.88, 1.00],
    [1.10, 1.03]
  ];

  function mapRate(rate) {
    const r = Number(rate);
    if (!Number.isFinite(r)) return 1.0;
    for (const [maxR, sp] of RATE_TO_SPEED) {
      if (r <= maxR) return sp;
    }
    return Math.max(0.85, Math.min(1.12, r));
  }

  function norm(text) {
    return String(text || '')
      .toLowerCase()
      .replace(/[\u{10000}-\u{10FFFF}\u2600-\u27BF\uFE0F\u200D]/gu, ' ')
      .replace(/[«»„“”"'`]/g, ' ')
      .replace(/[—–]/g, ' ')
      .replace(/[.!?,;:()\[\]{}…]+/g, ' ')
      .replace(/\s+/g, ' ')
      .trim();
  }

  function getMap(voiceId) {
    const all = global.KBVoiceMaps;
    if (!all || !voiceId || !all[voiceId]) return null;
    return all[voiceId];
  }

  const LETTER_CLIP_ALIAS = {
    'х': 'ха', 'ж': 'жэ', 'ф': 'эф', 'ч': 'че', 'щ': 'ща', 'ц': 'цэ', 'й': 'и краткое'
  };

  function lookupKey(map, raw, hero) {
    const k = norm(raw);
    if (!k) return null;
    const alt = k.replace(/ё/g, 'е');
    if (hero) {
      const hk = hero + ':' + k;
      if (map[hk]) return hk;
      if (alt !== k) {
        const ha = hero + ':' + alt;
        if (map[ha]) return ha;
      }
    }
    if (map[k]) return k;
    if (alt !== k && map[alt]) return alt;
    const alias = LETTER_CLIP_ALIAS[k];
    if (alias) {
      if (hero && map[hero + ':' + alias]) return hero + ':' + alias;
      if (map[alias]) return alias;
    }
    return null;
  }

  function allKeys(map, parts, hero) {
    const out = [];
    for (const p of parts) {
      if (p == null) return null;
      const k = lookupKey(map, p, hero);
      if (!k) return null;
      out.push(k);
    }
    return out.length ? out : null;
  }

  function resolve(text, voiceId, hero) {
    const map = getMap(voiceId);
    if (!map) return null;
    const raw = String(text || '').trim();
    if (!raw) return null;

    // 1. Точное совпадение
    const direct = lookupKey(map, raw, hero);
    if (direct) return [direct];

    const low = raw.toLowerCase().replace(/\s+/g, ' ').trim();
    let m;

    // 2. Приветствие на главном экране (имя произвольное — оставляем чистую студийную речь без TTS-склейки)
    m = low.match(/^(привет|доброе утро|добрый день|добрый вечер),\s+[^!]+!\s*я колобок\.\s*выбери,\s*во что поиграем\.?$/);
    if (m) {
      const lead = m[1] === 'привет' ? 'привет дружочек' : m[1];
      return allKeys(map, [lead, 'я колобок выбери во что поиграем'], hero);
    }

    // 3. Похвала после урока (+ "Три звезды!" + "Уровень вырос!")
    m = low.match(/^(молодец|здорово|ты умница|великолепно|супер|отлично|браво|умница)!?(?:\s+(три звезды)!?)?(?:\s+(уровень вырос)!?)?$/);
    if (m) {
      const parts = [m[1]];
      if (m[2]) parts.push(m[2]);
      if (m[3]) parts.push(m[3]);
      return allKeys(map, parts, hero);
    }

    // 4. Чтение: "<буква> - <буква>" и цепочки слогов ("ма - ма. мама")
    const cleanChain = low.replace(/[.!]+$/, '');
    if (/\s*-\s*/.test(cleanChain)) {
      let wordPart = null;
      let sylPart = cleanChain;
      const dotIdx = cleanChain.indexOf('.');
      if (dotIdx >= 0) {
        sylPart = cleanChain.slice(0, dotIdx).trim();
        wordPart = cleanChain.slice(dotIdx + 1).trim();
      }
      const syls = sylPart.split(/\s*-\s*/).map(x => x.trim()).filter(Boolean);
      if (syls.length >= 2 && syls.every(s => /^[а-яё]{1,3}$/.test(s))) {
        const seq = wordPart ? [...syls, wordPart] : syls;
        const resolved = allKeys(map, seq, hero);
        if (resolved) return resolved;
      }
    }

    // 5. Чтение: шаблоны фраз
    m = low.match(/^читаем вместе:\s*([а-яё]+)[!.?,]*\s+([а-яё]+)[!.?,]*$/);
    if (m) return allKeys(map, ['читаем вместе', m[1], m[2]], hero);

    m = low.match(/^слушай вместе:\s*([а-яё]+)[!.?,]*\s+([а-яё]+)[!.?,]*$/);
    if (m) return allKeys(map, ['слушай вместе', m[1], m[2]], hero);

    m = low.match(/^собери слово:\s*([а-яё]+(?:\s*[—–-]\s*[а-яё]+)+)\.\s*([а-яё]+)[.!?]*$/);
    if (m) {
      const syls = m[1].split(/\s*[—–-]\s*/).map(x => x.trim()).filter(Boolean);
      const r = allKeys(map, ['собери слово', ...syls, m[2]], hero);
      if (r) return r;
    }

    m = low.match(/^([а-яё]+(?:\s*[—–-]\s*[а-яё]+)+)\.\s*([а-яё]+)!\s*молодец!?$/);
    if (m) {
      const syls = m[1].split(/\s*[—–-]\s*/).map(x => x.trim()).filter(Boolean);
      const r = allKeys(map, [...syls, m[2], 'молодец'], hero);
      if (r) return r;
    }

    m = low.match(/^найди букву ([а-яё]+)[.!?]*$/);
    if (m) return allKeys(map, ['найди букву ' + m[1]], hero);

    m = low.match(/^найди слог ([а-яё]+)[.!?]*$/);
    if (m) return allKeys(map, ['найди слог', m[1]], hero);

    m = low.match(/^собери слово ([а-яё]+)[.!?]*$/);
    if (m) return allKeys(map, ['собери слово', m[1]], hero);

    m = low.match(/^([а-яё]+)!\s*молодец!?$/);
    if (m) return allKeys(map, [m[1], 'молодец'], hero);

    m = low.match(/^нужен слог ([а-яё]+)[.!?]*$/);
    if (m) return allKeys(map, ['нужен слог', m[1]], hero);

    m = low.match(/^с какой буквы начинается слово\s*[«"]?([а-яё]+)[»"]?\??$/);
    if (m) return allKeys(map, ['с какой буквы начинается слово', m[1]], hero);

    m = low.match(/^([а-яё]+)\s+начинается на\s+([а-яё]+)[.!?]*$/);
    if (m) return allKeys(map, [m[1], 'начинается на', m[2]], hero);

    m = low.match(/^читай по буквам и слогам:\s*(.+)$/);
    if (m) {
      const w = m[1].replace(/\s+/g, '');
      const res = allKeys(map, ['читай по буквам и слогам', w], hero) || allKeys(map, ['читай по буквам и слогам', m[1]], hero);
      if (res) return res;
    }

    // 6. Математика: шаблоны фраз
    m = low.match(/^найди цифру (\d+)[.!?]*$/);
    if (m) return allKeys(map, ['найди цифру', m[1]], hero);

    m = low.match(/^(\d+)\.\s+(.+)$/);
    if (m) {
      const r = allKeys(map, [m[1], m[2]], hero);
      if (r) return r;
    }

    m = low.match(/^верно!\s*здесь\s+(\d+)[.!?]*$/);
    if (m) return allKeys(map, ['верно', 'здесь', m[1]], hero);

    m = low.match(/^давай посчитаем вместе:\s*их\s+(\d+)[.!?]*$/);
    if (m) return allKeys(map, ['давай посчитаем вместе их', m[1]], hero);

    m = low.match(/^считаем вместе!\s*всего\s+(\d+)[.!?]*$/);
    if (m) return allKeys(map, ['считаем вместе всего', m[1]], hero);

    m = low.match(/^точно!\s*это\s+(\d+)[.!?]*$/);
    if (m) return allKeys(map, ['точно это', m[1]], hero);

    m = low.match(/^сколько будет (\d+) плюс (\d+)\??$/);
    if (m) return allKeys(map, ['сколько будет', m[1], 'плюс', m[2]], hero);

    m = low.match(/^верно!\s*(\d+) плюс (\d+) равно (\d+)[.!?]*$/);
    if (m) return allKeys(map, ['верно', m[1], 'плюс', m[2], 'равно', m[3]], hero);

    m = low.match(/^было (\d+),\s*убрали (\d+)\.\s*сколько осталось\??$/);
    if (m) return allKeys(map, ['было', m[1], 'убрали', m[2], 'сколько осталось'], hero);

    m = low.match(/^правильно!\s*осталось (\d+)[.!?]*$/);
    if (m) return allKeys(map, ['правильно осталось', m[1]], hero);

    m = low.match(/^у нас есть (\d+)\.\s*сколько не хватает,\s*чтобы стало (\d+)\??$/);
    if (m) return allKeys(map, ['у нас есть', m[1], 'сколько не хватает чтобы стало', m[2]], hero);

    m = low.match(/^умница!\s*(\d+) и (\d+)\s*[—–-]\s*это (\d+)[.!?]*$/);
    if (m) return allKeys(map, ['умница', m[1], 'и', m[2], 'это', m[3]], hero);

    m = low.match(/^посчитай пустые клеточки:\s*их (\d+)[.!?]*$/);
    if (m) return allKeys(map, ['посчитай пустые клеточки их', m[1]], hero);

    m = low.match(/^верно!\s*(\d+) (больше|меньше|равно) (\d+)[.!?]*$/);
    if (m) return allKeys(map, ['верно', m[1], m[2], m[3]], hero);

    m = low.match(/^слева (\d+),\s*а справа (\d+)\.\s*клювик знака смотрит туда,\s*где меньше[.!?]*$/);
    if (m) return allKeys(map, ['слева', m[1], 'а справа', m[2], 'клювик знака смотрит туда где меньше'], hero);

    m = low.match(/^посчитай все картинки вместе:\s*их (\d+)[.!?]*$/);
    if (m) return allKeys(map, ['посчитай все картинки вместе их', m[1]], hero);

    m = low.match(/^посчитай только те картинки,\s*которые не зачёркнуты:\s*их (\d+)[.!?]*$/);
    if (m) return allKeys(map, ['посчитай только те картинки которые не зачёркнуты их', m[1]], hero);

    m = low.match(/^прибавь к (\d+) ещё (\d+):\s*получится (\d+)[.!?]*$/);
    if (m) return allKeys(map, ['прибавь к', m[1], 'ещё', m[2], 'получится', m[3]], hero);

    m = low.match(/^отсчитай от (\d+) назад (\d+) раз(а)?:\s*получится (\d+)[.!?]*$/);
    if (m) return allKeys(map, ['отсчитай от', m[1], 'назад', m[2], m[3] ? 'раза получится' : 'получится', m[4]], hero);

    m = low.match(/^назови числа по порядку:\s*([^?]+)\??$/);
    if (m) {
      const items = m[1].split(',').map(x => x.trim()).filter(Boolean);
      const r = allKeys(map, ['назови числа по порядку', ...items], hero);
      if (r) return r;
    }

    // 7. Зарядка (EXER): "<название>. <шаги>"
    const dotPos = raw.indexOf('. ');
    if (dotPos > 0) {
      const partA = raw.slice(0, dotPos);
      const partB = raw.slice(dotPos + 2);
      const r = allKeys(map, [partA, partB], hero);
      if (r) return r;
    }

    // 8. Составные фразы из 2 частей через "!" (например, "<приветствие>! <описание>")
    const bangPos = raw.indexOf('! ');
    if (bangPos > 0) {
      const partA = raw.slice(0, bangPos);
      const partB = raw.slice(bangPos + 2);
      const r = allKeys(map, [partA, partB], hero);
      if (r) return r;
    }

    return null;
  }

  /* ---------- Playback state ---------- */
  const FRAME_DUR = 0.024; // 576 samples @ 24000 Hz (MPEG-2 Layer III CBR)
  const MP3_BR_TBL = [0, 8, 16, 24, 32, 40, 48, 56, 64, 80, 96, 112, 128, 144, 160, 0];
  const MP3_SR_TBL = [22050, 24000, 16000, 0];

  const voiceData = {};  // voiceId -> { bytes: Uint8Array, offsets: Int32Array }
  const voiceLoads = {}; // voiceId -> Promise<{ bytes, offsets }>
  let webCtx = null;
  let ctxUnlocked = false;
  let voiceVol = 1.0;
  function setVolume(v) {
    const n = Number(v);
    if (!Number.isFinite(n)) return;
    voiceVol = Math.max(0.1, Math.min(1.0, n));
    if (activeNode && activeNode.gain && webCtx) {
      try { activeNode.gain.gain.setValueAtTime(voiceVol, webCtx.currentTime); } catch (e) {}
    }
  }
  let playToken = 0;
  let clipTimer = null;
  let safetyTimer = null;
  let activeNode = null; // { src, gain }
  let activeNativeCb = null;
  let activeDoneResolve = null;

  function resolveDone() {
    if (safetyTimer) {
      clearTimeout(safetyTimer);
      safetyTimer = null;
    }
    if (activeDoneResolve) {
      const r = activeDoneResolve;
      activeDoneResolve = null;
      r();
    }
  }

  function hasNativeClip() {
    return !!(global.AndroidApp && typeof global.AndroidApp.playClip === 'function');
  }

  function ensureCtx() {
    if (hasNativeClip()) return null;
    if (!webCtx) {
      const AC = global.AudioContext || global.webkitAudioContext;
      if (!AC) return null;
      try {
        webCtx = new AC();
      } catch (e) {
        return null;
      }
    }
    return webCtx;
  }

  function unlock() {
    if (hasNativeClip()) return;
    const ctx = ensureCtx();
    if (!ctx) return;
    try {
      if (ctx.state === 'suspended') {
        const pr = ctx.resume();
        if (pr && typeof pr.catch === 'function') pr.catch(() => {});
      }
      if (!ctxUnlocked) {
        // 1-sample silent buffer unlocks Web Audio inside user gesture on iOS Safari
        const buf = ctx.createBuffer(1, 1, ctx.sampleRate || 22050);
        const s = ctx.createBufferSource();
        s.buffer = buf;
        s.connect(ctx.destination);
        s.start(0);
        ctxUnlocked = true;
      }
    } catch (e) {}
  }

  if (typeof document !== 'undefined') {
    const onGesture = () => {
      if (!hasNativeClip() && (!webCtx || webCtx.state !== 'running')) unlock();
    };
    document.addEventListener('pointerdown', onGesture, { passive: true });
    document.addEventListener('touchstart', onGesture, { passive: true });
    document.addEventListener('click', onGesture, { passive: true });
    document.addEventListener('keydown', onGesture, { passive: true });
  }

  function parseCbrMp3Frames(bytes) {
    let pos = 0;
    if (bytes.length >= 10 && bytes[0] === 0x49 && bytes[1] === 0x44 && bytes[2] === 0x33) {
      const sz = ((bytes[6] & 0x7f) << 21) | ((bytes[7] & 0x7f) << 14) | ((bytes[8] & 0x7f) << 7) | (bytes[9] & 0x7f);
      pos = 10 + sz;
    }
    const list = [];
    let p = pos;
    const len = bytes.length;
    while (p + 4 <= len) {
      if (bytes[p] !== 0xFF || (bytes[p + 1] & 0xE0) !== 0xE0) {
        p++;
        continue;
      }
      const ver = (bytes[p + 1] >> 3) & 3;
      const layer = (bytes[p + 1] >> 1) & 3;
      const brIdx = (bytes[p + 2] >> 4) & 0xF;
      const srIdx = (bytes[p + 2] >> 2) & 3;
      const pad = (bytes[p + 2] >> 1) & 1;
      if (ver !== 2 || layer !== 1 || brIdx === 0 || brIdx === 15 || srIdx === 3) {
        p++;
        continue;
      }
      const flen = Math.floor((72 * MP3_BR_TBL[brIdx] * 1000) / MP3_SR_TBL[srIdx]) + pad;
      if (p + flen > len) break;
      list.push(p);
      p += flen;
    }
    list.push(p);
    return Int32Array.from(list);
  }

  function loadVoiceBytes(voiceId) {
    const vid = VOICE_MAP[voiceId] ? voiceId : 'cast';
    if (voiceData[vid]) return Promise.resolve(voiceData[vid]);
    if (voiceLoads[vid]) return voiceLoads[vid];
    const meta = VOICE_MAP[vid];
    const p = fetch(meta.file)
      .then(res => {
        if (!res || !res.ok) throw new Error('HTTP ' + (res && res.status));
        return res.arrayBuffer();
      })
      .then(ab => {
        const bytes = new Uint8Array(ab);
        const offsets = parseCbrMp3Frames(bytes);
        if (offsets.length <= 10) throw new Error('Invalid MP3 frame table');
        const data = { bytes, offsets };
        voiceData[vid] = data;
        delete voiceLoads[vid];
        return data;
      })
      .catch(err => {
        delete voiceLoads[vid];
        throw err;
      });
    voiceLoads[vid] = p;
    return p;
  }

  function warmup(voiceId) {
    if (hasNativeClip()) return;
    loadVoiceBytes(voiceId).catch(() => {});
  }

  function decodeBuffer(ctx, arrayBuf) {
    return new Promise((resolve, reject) => {
      try {
        const pr = ctx.decodeAudioData(arrayBuf, resolve, reject);
        if (pr && typeof pr.then === 'function') pr.then(resolve, reject);
      } catch (e) {
        reject(e);
      }
    });
  }

  global.__kbClipDone = function (token) {
    if (activeNativeCb && token === playToken) {
      const cb = activeNativeCb;
      activeNativeCb = null;
      cb();
    }
  };

  function stop() {
    playToken++;
    activeNativeCb = null;
    if (clipTimer) {
      clearTimeout(clipTimer);
      clipTimer = null;
    }
    if (activeNode) {
      const { src, gain } = activeNode;
      activeNode = null;
      try { src.onended = null; src.stop(); } catch (e) {}
      try { src.disconnect(); gain.disconnect(); } catch (e) {}
    }
    if (hasNativeClip() && typeof global.AndroidApp.stopClip === 'function') {
      try { global.AndroidApp.stopClip(); } catch (e) {}
    }
    if (global.KBMusic) global.KBMusic.unduck();
    resolveDone();
  }

  function playWebSlice(data, startSec, durSec, token, onDone) {
    const ctx = ensureCtx();
    if (!ctx) { onDone(false); return; }
    try {
      if (ctx.state === 'suspended') {
        const pr = ctx.resume();
        if (pr && typeof pr.catch === 'function') pr.catch(() => {});
      }
    } catch (e) {}

    const totalFrames = data.offsets.length - 1;
    const f0 = Math.max(0, Math.floor(startSec / FRAME_DUR) - 6);
    const f1 = Math.min(totalFrames, Math.ceil((startSec + durSec) / FRAME_DUR) + 8);
    const slice = data.bytes.slice(data.offsets[f0], data.offsets[f1]);

    decodeBuffer(ctx, slice.buffer).then(audioBuf => {
      if (token !== playToken) return;
      const offset = Math.max(0, startSec - f0 * FRAME_DUR);
      const maxAvail = Math.max(0.05, audioBuf.duration - offset);
      const playDur = Math.max(0.05, Math.min(durSec + 0.01, maxAvail));

      let src, gain;
      try {
        src = ctx.createBufferSource();
        gain = ctx.createGain();
        src.buffer = audioBuf;
        src.playbackRate.value = 1.0;

        const targetVol = Math.max(0.1, Math.min(1.0, voiceVol));
        const now = ctx.currentTime;
        gain.gain.setValueAtTime(0.001, now);
        gain.gain.linearRampToValueAtTime(targetVol, now + 0.004);
        const fadeStart = now + Math.max(0.01, playDur - 0.012);
        gain.gain.setValueAtTime(targetVol, fadeStart);
        gain.gain.linearRampToValueAtTime(0.001, now + playDur);

        src.connect(gain);
        gain.connect(ctx.destination);
      } catch (e) {
        onDone(false);
        return;
      }

      activeNode = { src, gain };
      let finished = false;
      const finish = ok => {
        if (finished || token !== playToken) return;
        finished = true;
        if (clipTimer) { clearTimeout(clipTimer); clipTimer = null; }
        if (activeNode && activeNode.src === src) activeNode = null;
        try { src.onended = null; src.disconnect(); gain.disconnect(); } catch (e) {}
        onDone(ok);
      };

      src.onended = () => finish(true);
      clipTimer = setTimeout(() => finish(true), Math.round(playDur * 1000) + 350);
      try {
        src.start(0, offset, playDur);
      } catch (e) {
        finish(false);
      }
    }).catch(() => {
      if (token === playToken) onDone(false);
    });
  }

  function gapAfterClip(prevKey, nextKey) {
    const isShort = k => /^[а-яё]{1,3}$/.test(String(k || '').replace(/^[a-z]+:/, ''));
    return (isShort(prevKey) && isShort(nextKey)) ? 150 : INTER_CLIP_GAP_MS;
  }

  function speak(text, voiceId, opts) {
    let vid = VOICE_MAP[voiceId] ? voiceId : 'xenia';
    const hero = opts && opts.hero ? String(opts.hero) : null;
    let map = getMap(vid);
    let keys = resolve(text, vid, hero);
    if ((!keys || !map) && vid === 'cast' && VOICE_MAP.xenia) {
      const fbMap = getMap('xenia');
      const fbKeys = resolve(text, 'xenia', null);
      if (fbKeys && fbMap) { vid = 'xenia'; map = fbMap; keys = fbKeys; }
    }
    if (!keys || !map) return { handled: false, done: Promise.resolve() };

    const meta = VOICE_MAP[vid];
    const isNative = hasNativeClip();
    const speed = isNative ? mapRate(opts && opts.rate) : 1.0;
    if (opts && opts.volume != null) setVolume(opts.volume);

    if (!isNative) unlock();
    stop();
    const token = playToken;

    let doneResolve;
    const done = new Promise(res => { doneResolve = res; });
    activeDoneResolve = doneResolve;

    let totalMs = 0;
    keys.forEach((k, i) => {
      const pair = map[k];
      totalMs += Math.round((pair[1] / speed) * 1000) + 55;
      if (i < keys.length - 1) totalMs += gapAfterClip(k, keys[i + 1]);
    });

    const armSafety = extraMs => {
      if (safetyTimer) clearTimeout(safetyTimer);
      safetyTimer = setTimeout(() => {
        if (token === playToken) {
          if (global.KBMusic) global.KBMusic.unduck();
          resolveDone();
        }
      }, totalMs + extraMs);
    };

    const startPlayback = data => {
      if (token !== playToken) return;
      if (global.KBMusic) global.KBMusic.duck(totalMs + 260);
      armSafety(1500);

      let idx = 0;
      const next = () => {
        if (token !== playToken) return;
        if (idx >= keys.length) {
          if (global.KBMusic) global.KBMusic.unduck();
          resolveDone();
          return;
        }
        const key = keys[idx++];
        const [startSec, durSec] = map[key];

        const afterOne = ok => {
          if (token !== playToken) return;
          if (!ok) {
            stop();
            return;
          }
          if (idx >= keys.length) {
            if (global.KBMusic) global.KBMusic.unduck();
            resolveDone();
            return;
          }
          const gap = gapAfterClip(key, keys[idx]);
          clipTimer = setTimeout(next, gap);
        };

        if (isNative) {
          activeNativeCb = () => afterOne(true);
          const ok = global.AndroidApp.playClip(
            meta.file,
            Math.round(startSec * 1000),
            Math.round(durSec * 1000),
            speed,
            token
          );
          if (!ok) {
            activeNativeCb = null;
            stop();
          }
          return;
        }

        playWebSlice(data, startSec, durSec, token, afterOne);
      };

      next();
    };

    if (isNative) {
      startPlayback(null);
    } else if (voiceData[vid]) {
      startPlayback(voiceData[vid]);
    } else {
      armSafety(15000);
      loadVoiceBytes(vid)
        .then(data => {
          if (token !== playToken) return;
          startPlayback(data);
        })
        .catch(() => {
          if (token === playToken) stop();
        });
    }

    return { handled: true, keys, done };
  }

  global.KBVoices = {
    VOICES,
    norm,
    resolve,
    speak,
    stop,
    warmup,
    unlock,
    hasVoice: id => !!VOICE_MAP[id],
    isLoaded: id => !!voiceData[id],
    setVolume,
    getVolume: () => voiceVol
  };
})(window);
