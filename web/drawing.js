'use strict';
/* ===================== Мастерская художника («Школа Колобка») =====================
 * Классический скрипт (без ES-модулей) для совместимости с Android WebView file://.
 * Содержит 3 творческих режима:
 *   1. «Рисуй» — свободное рисование (12 цветов + радуга, 3 кисти, ластик, штампы героев).
 *   2. «Раскраски» — 6 векторных раскрасок с заливкой и кистью строго внутри контура.
 *   3. «Дорисуй картинку» — мини-уроки в тропинке «Ловких пальчиков» (8 сюжетов).
 * Экспортирует window.KBDrawing.
 */
(function (global) {
  const SWATCHES = [
    '#FF4D5E', '#FF6B35', '#FFB800', '#84CC16',
    '#22C55E', '#06B6D4', '#2596FF', '#6366F1',
    '#9333EA', '#EC4899', '#8B5A2B', '#1F2937'
  ];
  const FD_SWATCHES = ['#FFB800', '#2596FF', '#8B5A2B', '#FF4D5E', '#22C55E', '#FF6B35', '#9333EA', '#1F2937'];
  const BRUSH_SIZES = [8, 16, 28];
  const HERO_IDS = ['kolobok', 'bunny', 'bear', 'owl', 'fox', 'hedgehog'];
  const EMOJI_STAMPS = ['⭐', '☀️', '🌈', '🌸', '❤️', '🚀', '🦋', '🎈'];
  const MAX_UNDO = 15;
  const MAX_GALLERY = 12;

  const CW = 800, CH_H = 600;
  const FW = 720, FH = 540;

  /* ---------- SVG-кэш героев для штампов ---------- */
  const heroImgCache = {};
  function getHeroImg(id, CH_MAP, onReady) {
    if (heroImgCache[id]) {
      const entry = heroImgCache[id];
      if (entry.ready && onReady) onReady(entry.img);
      else if (onReady) entry.cbs.push(onReady);
      return entry.img;
    }
    const def = CH_MAP && CH_MAP[id];
    if (!def || !def.svg) return null;
    const img = new Image();
    const entry = { img, ready: false, cbs: onReady ? [onReady] : [] };
    heroImgCache[id] = entry;
    img.onload = () => {
      entry.ready = true;
      const list = entry.cbs.splice(0);
      list.forEach(fn => { try { fn(img); } catch (e) {} });
    };
    img.onerror = () => { entry.cbs.length = 0; };
    img.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(def.svg);
    return img;
  }

  /* ---------- безопасная галерея ---------- */
  function galleryKey(profile) {
    return 'drawings_' + ((profile && profile.id) ? profile.id : 'default');
  }
  function loadGallery(profile, store) {
    if (!store) return [];
    const list = store.get(galleryKey(profile), []);
    return Array.isArray(list) ? list : [];
  }
  function countDrawings(profile, store) {
    return loadGallery(profile, store).length;
  }
  function saveDrawing(canvas, title, profile, store, sfx) {
    if (!canvas || !store) return false;
    const out = document.createElement('canvas');
    out.width = 560; out.height = 420;
    const oc = out.getContext('2d');
    oc.fillStyle = '#FFFFFF';
    oc.fillRect(0, 0, out.width, out.height);
    oc.drawImage(canvas, 0, 0, out.width, out.height);
    let img = '';
    try { img = out.toDataURL('image/jpeg', 0.80); } catch (e) { return false; }
    const list = loadGallery(profile, store);
    list.unshift({
      id: 'dr_' + Date.now() + '_' + Math.floor(Math.random() * 1000),
      title: String(title || 'Мой рисунок').slice(0, 48),
      at: Date.now(),
      img
    });
    if (list.length > MAX_GALLERY) list.length = MAX_GALLERY;
    store.set(galleryKey(profile), list);
    if (sfx && sfx.win) sfx.win();
    return true;
  }
  function showToast(host, text) {
    const old = host.querySelector('.draw-toast');
    if (old) old.remove();
    const t = document.createElement('div');
    t.className = 'draw-toast';
    t.textContent = text;
    host.appendChild(t);
    setTimeout(() => { t.classList.add('out'); setTimeout(() => t.remove(), 350); }, 1800);
  }
  function fmtDate(ts) {
    try {
      const d = new Date(ts);
      return d.toLocaleDateString('ru-RU', { day: 'numeric', month: 'short' });
    } catch (e) { return ''; }
  }

  /* ---------- вспомогательные Path2D-фигуры ---------- */
  function P() { return new Path2D(); }
  function pRect(x, y, w, h) { const p = P(); p.rect(x, y, w, h); return p; }
  function pCircle(cx, cy, r) { const p = P(); p.arc(cx, cy, r, 0, Math.PI * 2); return p; }
  function pEllipse(cx, cy, rx, ry, rot = 0) { const p = P(); p.ellipse(cx, cy, rx, ry, rot, 0, Math.PI * 2); return p; }
  function pPoly(pts) {
    const p = P();
    pts.forEach((pt, i) => i ? p.lineTo(pt[0], pt[1]) : p.moveTo(pt[0], pt[1]));
    p.closePath();
    return p;
  }
  function pRoundRect(x, y, w, h, r) {
    const p = P();
    const rr = Math.min(r, w / 2, h / 2);
    p.moveTo(x + rr, y);
    p.arcTo(x + w, y, x + w, y + h, rr);
    p.arcTo(x + w, y + h, x, y + h, rr);
    p.arcTo(x, y + h, x, y, rr);
    p.arcTo(x, y, x + w, y, rr);
    p.closePath();
    return p;
  }
  function pStar(cx, cy, rOut, rIn, spikes = 5) {
    const p = P();
    for (let i = 0; i < spikes * 2; i++) {
      const r = i % 2 === 0 ? rOut : rIn;
      const a = -Math.PI / 2 + (i * Math.PI) / spikes;
      const x = cx + Math.cos(a) * r, y = cy + Math.sin(a) * r;
      i ? p.lineTo(x, y) : p.moveTo(x, y);
    }
    p.closePath();
    return p;
  }
  function pCloud(cx, cy, s = 1) {
    const p = P();
    p.moveTo(cx - 58 * s, cy + 20 * s);
    p.bezierCurveTo(cx - 78 * s, cy + 20 * s, cx - 78 * s, cy - 16 * s, cx - 44 * s, cy - 18 * s);
    p.bezierCurveTo(cx - 38 * s, cy - 48 * s, cx + 6 * s, cy - 52 * s, cx + 18 * s, cy - 26 * s);
    p.bezierCurveTo(cx + 50 * s, cy - 34 * s, cx + 76 * s, cy - 10 * s, cx + 66 * s, cy + 16 * s);
    p.bezierCurveTo(cx + 76 * s, cy + 20 * s, cx + 66 * s, cy + 26 * s, cx + 52 * s, cy + 26 * s);
    p.lineTo(cx - 54 * s, cy + 26 * s);
    p.closePath();
    return p;
  }
  function pFlower(cx, cy, r = 18) {
    const p = P();
    for (let i = 0; i < 6; i++) {
      const a = i * Math.PI / 3;
      const px = cx + Math.cos(a) * r * 1.15;
      const py = cy + Math.sin(a) * r * 1.15;
      p.moveTo(px + r * 0.72, py);
      p.arc(px, py, r * 0.72, 0, Math.PI * 2);
    }
    return p;
  }
  function strokePath(c, path, lw = 5, col = '#2D3748') {
    c.save();
    c.strokeStyle = col;
    c.lineWidth = lw;
    c.lineJoin = 'round';
    c.lineCap = 'round';
    c.stroke(path);
    c.restore();
  }
  function drawCuteFace(c, cx, cy, s = 1, wink = false) {
    c.save();
    c.translate(cx, cy);
    c.scale(s, s);
    // глазки
    c.fillStyle = '#1E293B';
    c.beginPath(); c.arc(-26, -8, 8.5, 0, 7); c.fill();
    if (wink) {
      c.strokeStyle = '#1E293B'; c.lineWidth = 4.5; c.lineCap = 'round';
      c.beginPath(); c.arc(26, -5, 9, Math.PI * 1.1, Math.PI * 1.9); c.stroke();
    } else {
      c.beginPath(); c.arc(26, -8, 8.5, 0, 7); c.fill();
      c.fillStyle = '#FFFFFF';
      c.beginPath(); c.arc(-23, -11, 3.2, 0, 7); c.fill();
      c.beginPath(); c.arc(29, -11, 3.2, 0, 7); c.fill();
    }
    if (wink) {
      c.fillStyle = '#FFFFFF';
      c.beginPath(); c.arc(-23, -11, 3.2, 0, 7); c.fill();
    }
    // румянец
    c.fillStyle = 'rgba(255, 107, 123, 0.45)';
    c.beginPath(); c.ellipse(-42, 12, 12, 7.5, 0, 0, 7); c.fill();
    c.beginPath(); c.ellipse(42, 12, 12, 7.5, 0, 0, 7); c.fill();
    // улыбка
    c.strokeStyle = '#5A2A1A'; c.lineWidth = 5; c.lineCap = 'round';
    c.beginPath(); c.arc(0, 6, 20, Math.PI * 0.16, Math.PI * 0.84); c.stroke();
    c.restore();
  }

  /* ---------- 6 векторных раскрасок («Живые раскраски») ---------- */
  const COLORING_PAGES = [
    {
      id: 'kolobok',
      name: 'Колобок',
      emoji: '🟡',
      build() {
        const sky = pRect(0, 0, CW, 420);
        const hill = P(); hill.moveTo(0, 395); hill.quadraticCurveTo(220, 345, 440, 392); hill.quadraticCurveTo(640, 430, CW, 378); hill.lineTo(CW, CH_H); hill.lineTo(0, CH_H); hill.closePath();
        const road = P(); road.moveTo(310, 430); road.quadraticCurveTo(360, 490, 220, CH_H); road.lineTo(590, CH_H); road.quadraticCurveTo(465, 495, 495, 430); road.closePath();
        const sun = pCircle(680, 105, 62);
        const cloud = pCloud(180, 120, 1.15);
        const fl1 = pFlower(130, 480, 18);
        const fc1 = pCircle(130, 480, 11);
        const fl2 = pFlower(675, 490, 20);
        const fc2 = pCircle(675, 490, 12);
        const body = pCircle(400, 345, 118);
        const regions = [
          { id: 'sky', path: sky, initFill: '#F0F7FF' },
          { id: 'sun', path: sun, initFill: '#FFFBEB' },
          { id: 'cloud', path: cloud, initFill: '#FFFFFF' },
          { id: 'hill', path: hill, initFill: '#F2FCE8' },
          { id: 'road', path: road, initFill: '#FDF6EC' },
          { id: 'fl1', path: fl1, initFill: '#FFFFFF' },
          { id: 'fc1', path: fc1, initFill: '#FFFBEB' },
          { id: 'fl2', path: fl2, initFill: '#FFFFFF' },
          { id: 'fc2', path: fc2, initFill: '#FFFBEB' },
          { id: 'body', path: body, initFill: '#FFFDE7' }
        ];
        const drawDecor = c => {
          // лучики солнышка
          c.save(); c.strokeStyle = '#475569'; c.lineWidth = 4.5; c.lineCap = 'round';
          for (let i = 0; i < 10; i++) {
            const a = i * Math.PI / 5;
            c.beginPath();
            c.moveTo(680 + Math.cos(a) * 76, 105 + Math.sin(a) * 76);
            c.lineTo(680 + Math.cos(a) * 96, 105 + Math.sin(a) * 96);
            c.stroke();
          }
          c.restore();
          regions.forEach(r => strokePath(c, r.path, r.id === 'sky' ? 2 : 5));
          // стебельки
          c.save(); c.strokeStyle = '#2D3748'; c.lineWidth = 5; c.lineCap = 'round';
          c.beginPath(); c.moveTo(130, 505); c.lineTo(130, 560); c.stroke();
          c.beginPath(); c.moveTo(675, 518); c.lineTo(675, 575); c.stroke();
          c.restore();
          // лицо Колобка поверх
          drawCuteFace(c, 400, 345, 1.35, false);
        };
        return { regions, drawDecor };
      }
    },
    {
      id: 'rocket',
      name: 'Ракета',
      emoji: '🚀',
      build() {
        const sky = pRect(0, 0, CW, CH_H);
        const moon = pCircle(660, 120, 68);
        const st1 = pStar(150, 125, 40, 18);
        const st2 = pStar(200, 315, 28, 12);
        const st3 = pStar(630, 380, 34, 15);
        const flame = P(); flame.moveTo(352, 415); flame.quadraticCurveTo(400, 565, 448, 415); flame.closePath();
        const flameIn = P(); flameIn.moveTo(374, 418); flameIn.quadraticCurveTo(400, 505, 426, 418); flameIn.closePath();
        const wingL = pPoly([[332, 295], [250, 412], [338, 398]]);
        const wingR = pPoly([[468, 295], [550, 412], [462, 398]]);
        const body = P(); body.moveTo(330, 415); body.quadraticCurveTo(318, 240, 400, 150); body.quadraticCurveTo(482, 240, 470, 415); body.closePath();
        const nose = P(); nose.moveTo(354, 212); nose.quadraticCurveTo(400, 130, 446, 212); nose.closePath();
        const win = pCircle(400, 290, 38);
        const regions = [
          { id: 'sky', path: sky, initFill: '#EFF3FF' },
          { id: 'moon', path: moon, initFill: '#FFFDF0' },
          { id: 'st1', path: st1, initFill: '#FFFDF0' },
          { id: 'st2', path: st2, initFill: '#FFFDF0' },
          { id: 'st3', path: st3, initFill: '#FFFDF0' },
          { id: 'flame', path: flame, initFill: '#FFF3E0' },
          { id: 'flameIn', path: flameIn, initFill: '#FFFDE7' },
          { id: 'wingL', path: wingL, initFill: '#FFFFFF' },
          { id: 'wingR', path: wingR, initFill: '#FFFFFF' },
          { id: 'body', path: body, initFill: '#FFFFFF' },
          { id: 'nose', path: nose, initFill: '#FFF5F5' },
          { id: 'win', path: win, initFill: '#EBF8FF' }
        ];
        const drawDecor = c => {
          regions.forEach(r => strokePath(c, r.path, r.id === 'sky' ? 2 : 5));
          // кратеры на луне
          c.save(); c.strokeStyle = '#64748B'; c.lineWidth = 3;
          c.beginPath(); c.arc(642, 105, 11, 0, 7); c.stroke();
          c.beginPath(); c.arc(682, 138, 15, 0, 7); c.stroke();
          c.beginPath(); c.arc(635, 148, 7, 0, 7); c.stroke();
          // ободок иллюминатора
          c.strokeStyle = '#2D3748'; c.lineWidth = 4;
          c.beginPath(); c.arc(400, 290, 48, 0, 7); c.stroke();
          c.restore();
        };
        return { regions, drawDecor };
      }
    },
    {
      id: 'house',
      name: 'Домик',
      emoji: '🏡',
      build() {
        const sky = pRect(0, 0, CW, 430);
        const grass = pRect(0, 430, CW, 170);
        const sun = pCircle(115, 100, 56);
        const trunk = pRoundRect(635, 325, 42, 150, 8);
        const crown = pCircle(656, 265, 82);
        const chimney = pRoundRect(475, 145, 52, 95, 6);
        const walls = pRoundRect(230, 290, 310, 210, 10);
        const roof = pPoly([[190, 298], [385, 128], [580, 298]]);
        const door = pRoundRect(340, 378, 86, 122, 14);
        const winL = pRoundRect(258, 342, 62, 62, 10);
        const winR = pRoundRect(450, 342, 62, 62, 10);
        const regions = [
          { id: 'sky', path: sky, initFill: '#F0F7FF' },
          { id: 'grass', path: grass, initFill: '#F2FCE8' },
          { id: 'sun', path: sun, initFill: '#FFFBEB' },
          { id: 'trunk', path: trunk, initFill: '#FBF5EE' },
          { id: 'crown', path: crown, initFill: '#F0FDF4' },
          { id: 'chimney', path: chimney, initFill: '#FFF5F5' },
          { id: 'walls', path: walls, initFill: '#FFFDF7' },
          { id: 'roof', path: roof, initFill: '#FFF5F5' },
          { id: 'door', path: door, initFill: '#FBF5EE' },
          { id: 'winL', path: winL, initFill: '#EBF8FF' },
          { id: 'winR', path: winR, initFill: '#EBF8FF' }
        ];
        const drawDecor = c => {
          regions.forEach(r => strokePath(c, r.path, r.id === 'sky' ? 2 : 5));
          // переплёт окон и ручка двери
          c.save(); c.strokeStyle = '#2D3748'; c.lineWidth = 4; c.lineCap = 'round';
          [258, 450].forEach(wx => {
            c.beginPath(); c.moveTo(wx + 31, 342); c.lineTo(wx + 31, 404); c.stroke();
            c.beginPath(); c.moveTo(wx, 373); c.lineTo(wx + 62, 373); c.stroke();
          });
          c.fillStyle = '#2D3748'; c.beginPath(); c.arc(410, 442, 6, 0, 7); c.fill();
          // лучики солнца
          for (let i = 0; i < 8; i++) {
            const a = i * Math.PI / 4;
            c.beginPath();
            c.moveTo(115 + Math.cos(a) * 68, 100 + Math.sin(a) * 68);
            c.lineTo(115 + Math.cos(a) * 86, 100 + Math.sin(a) * 86);
            c.stroke();
          }
          c.restore();
        };
        return { regions, drawDecor };
      }
    },
    {
      id: 'butterfly',
      name: 'Бабочка',
      emoji: '🦋',
      build() {
        const bg = pRect(0, 0, CW, CH_H);
        const wTL = pEllipse(265, 225, 145, 105, -0.32);
        const wTR = pEllipse(535, 225, 145, 105, 0.32);
        const wBL = pEllipse(285, 395, 110, 82, 0.35);
        const wBR = pEllipse(515, 395, 110, 82, -0.35);
        const s1 = pCircle(235, 205, 38);
        const s2 = pCircle(565, 205, 38);
        const s3 = pCircle(275, 400, 28);
        const s4 = pCircle(525, 400, 28);
        const body = pEllipse(400, 340, 36, 128, 0);
        const head = pCircle(400, 185, 44);
        const regions = [
          { id: 'bg', path: bg, initFill: '#FAF7FF' },
          { id: 'wTL', path: wTL, initFill: '#FFFFFF' },
          { id: 'wTR', path: wTR, initFill: '#FFFFFF' },
          { id: 'wBL', path: wBL, initFill: '#FFFFFF' },
          { id: 'wBR', path: wBR, initFill: '#FFFFFF' },
          { id: 's1', path: s1, initFill: '#FFFDF0' },
          { id: 's2', path: s2, initFill: '#FFFDF0' },
          { id: 's3', path: s3, initFill: '#FFF5F7' },
          { id: 's4', path: s4, initFill: '#FFF5F7' },
          { id: 'body', path: body, initFill: '#FFF8EC' },
          { id: 'head', path: head, initFill: '#FFF8EC' }
        ];
        const drawDecor = c => {
          // усики
          c.save(); c.strokeStyle = '#2D3748'; c.lineWidth = 5; c.lineCap = 'round';
          c.beginPath(); c.moveTo(382, 148); c.quadraticCurveTo(355, 95, 325, 105); c.stroke();
          c.beginPath(); c.moveTo(418, 148); c.quadraticCurveTo(445, 95, 475, 105); c.stroke();
          c.fillStyle = '#2D3748';
          c.beginPath(); c.arc(325, 105, 8, 0, 7); c.fill();
          c.beginPath(); c.arc(475, 105, 8, 0, 7); c.fill();
          c.restore();
          regions.forEach(r => strokePath(c, r.path, r.id === 'bg' ? 2 : 5));
          // глазки и улыбка
          c.save();
          c.fillStyle = '#1E293B';
          c.beginPath(); c.arc(386, 178, 6, 0, 7); c.fill();
          c.beginPath(); c.arc(414, 178, 6, 0, 7); c.fill();
          c.strokeStyle = '#2D3748'; c.lineWidth = 3.5; c.lineCap = 'round';
          c.beginPath(); c.arc(400, 188, 12, Math.PI * 0.2, Math.PI * 0.8); c.stroke();
          // полоски на туловище
          c.beginPath(); c.moveTo(372, 295); c.lineTo(428, 295); c.stroke();
          c.beginPath(); c.moveTo(368, 345); c.lineTo(432, 345); c.stroke();
          c.beginPath(); c.moveTo(376, 395); c.lineTo(424, 395); c.stroke();
          c.restore();
        };
        return { regions, drawDecor };
      }
    },
    {
      id: 'ship',
      name: 'Кораблик',
      emoji: '⛵',
      build() {
        const sky = pRect(0, 0, CW, 420);
        const sea = P();
        sea.moveTo(0, 420);
        for (let x = 0; x <= CW; x += 80) sea.quadraticCurveTo(x + 20, 396, x + 40, 420);
        sea.lineTo(CW, CH_H); sea.lineTo(0, CH_H); sea.closePath();
        const sun = pCircle(665, 105, 58);
        const cloud = pCloud(170, 115, 1.05);
        const hull = P(); hull.moveTo(195, 360); hull.lineTo(605, 360); hull.lineTo(540, 455); hull.lineTo(260, 455); hull.closePath();
        const sailL = pPoly([[385, 145], [385, 345], [220, 345]]);
        const sailR = pPoly([[412, 165], [412, 345], [560, 345]]);
        const flag = pPoly([[400, 102], [472, 122], [400, 142]]);
        const porth1 = pCircle(335, 405, 22);
        const porth2 = pCircle(465, 405, 22);
        const regions = [
          { id: 'sky', path: sky, initFill: '#F0F7FF' },
          { id: 'sun', path: sun, initFill: '#FFFBEB' },
          { id: 'cloud', path: cloud, initFill: '#FFFFFF' },
          { id: 'hull', path: hull, initFill: '#FFF5F5' },
          { id: 'sailL', path: sailL, initFill: '#FFFFFF' },
          { id: 'sailR', path: sailR, initFill: '#FFFFFF' },
          { id: 'flag', path: flag, initFill: '#FFF5F5' },
          { id: 'porth1', path: porth1, initFill: '#EBF8FF' },
          { id: 'porth2', path: porth2, initFill: '#EBF8FF' },
          { id: 'sea', path: sea, initFill: '#EBF8FF' }
        ];
        const drawDecor = c => {
          // мачта
          c.save(); c.strokeStyle = '#2D3748'; c.lineWidth = 8; c.lineCap = 'round';
          c.beginPath(); c.moveTo(398, 102); c.lineTo(398, 360); c.stroke();
          c.restore();
          regions.forEach(r => strokePath(c, r.path, r.id === 'sky' ? 2 : 5));
        };
        return { regions, drawDecor };
      }
    },
    {
      id: 'train',
      name: 'Паровозик',
      emoji: '🚂',
      build() {
        const sky = pRect(0, 0, CW, 465);
        const grass = pRect(0, 465, CW, 135);
        const puff1 = pCircle(565, 160, 28);
        const puff2 = pCircle(618, 118, 36);
        const puff3 = pCircle(680, 92, 26);
        const pipe = pRoundRect(536, 200, 56, 105, 8);
        const cab = pRoundRect(340, 215, 135, 210, 12);
        const cabWin = pRoundRect(368, 245, 78, 72, 10);
        const boiler = pRoundRect(468, 290, 165, 135, 16);
        const wagon = pRoundRect(110, 295, 195, 130, 14);
        const w1 = pCircle(165, 442, 42);
        const w2 = pCircle(262, 442, 42);
        const w3 = pCircle(408, 442, 48);
        const w4 = pCircle(558, 442, 48);
        const regions = [
          { id: 'sky', path: sky, initFill: '#F0F7FF' },
          { id: 'grass', path: grass, initFill: '#F2FCE8' },
          { id: 'puff1', path: puff1, initFill: '#FFFFFF' },
          { id: 'puff2', path: puff2, initFill: '#FFFFFF' },
          { id: 'puff3', path: puff3, initFill: '#FFFFFF' },
          { id: 'pipe', path: pipe, initFill: '#F8FAFC' },
          { id: 'wagon', path: wagon, initFill: '#FFFDF5' },
          { id: 'cab', path: cab, initFill: '#FFF5F5' },
          { id: 'boiler', path: boiler, initFill: '#EBF8FF' },
          { id: 'cabWin', path: cabWin, initFill: '#FFFFFF' },
          { id: 'w1', path: w1, initFill: '#F8FAFC' },
          { id: 'w2', path: w2, initFill: '#F8FAFC' },
          { id: 'w3', path: w3, initFill: '#F8FAFC' },
          { id: 'w4', path: w4, initFill: '#F8FAFC' }
        ];
        const drawDecor = c => {
          // сцепка
          c.save(); c.strokeStyle = '#2D3748'; c.lineWidth = 8; c.lineCap = 'round';
          c.beginPath(); c.moveTo(305, 395); c.lineTo(340, 395); c.stroke();
          // рельсы
          c.lineWidth = 5;
          c.beginPath(); c.moveTo(0, 492); c.lineTo(CW, 492); c.stroke();
          c.restore();
          regions.forEach(r => strokePath(c, r.path, r.id === 'sky' ? 2 : 5));
          // центры колёс
          c.save(); c.fillStyle = '#FFFFFF'; c.strokeStyle = '#2D3748'; c.lineWidth = 4;
          [[165, 442, 14], [262, 442, 14], [408, 442, 16], [558, 442, 16]].forEach(([x, y, r]) => {
            c.beginPath(); c.arc(x, y, r, 0, 7); c.fill(); c.stroke();
          });
          c.restore();
        };
        return { regions, drawDecor };
      }
    }
  ];

  /* ---------- 8 сюжетов для «Дорисуй картинку» ---------- */
  const SCENES = [
    {
      id: 'sun',
      title: 'Лучики для солнышка',
      short: 'Солнышко',
      prompt: 'Нарисуй солнышку яркие лучики!',
      defaultColor: '#FFB800',
      drawScene(c, W, H) {
        c.fillStyle = '#F0F7FF'; c.fillRect(0, 0, W, H);
        // мягкое облачко и травка
        c.fillStyle = '#FFFFFF'; c.strokeStyle = '#CBD5E1'; c.lineWidth = 3;
        c.fill(pCloud(130, 120, 0.78)); c.stroke(pCloud(130, 120, 0.78));
        c.fillStyle = '#BBF7D0'; c.beginPath(); c.ellipse(W * 0.5, H + 50, W * 0.72, 140, 0, 0, 7); c.fill();
        // пунктир-подсказка для лучиков
        c.save(); c.strokeStyle = 'rgba(245,158,11,0.38)'; c.lineWidth = 6; c.setLineDash([8, 12]); c.lineCap = 'round';
        for (let i = 0; i < 8; i++) {
          const a = i * Math.PI / 4;
          c.beginPath();
          c.moveTo(W / 2 + Math.cos(a) * 112, H * 0.44 + Math.sin(a) * 112);
          c.lineTo(W / 2 + Math.cos(a) * 172, H * 0.44 + Math.sin(a) * 172);
          c.stroke();
        }
        c.restore();
        // солнышко
        const sun = pCircle(W / 2, H * 0.44, 92);
        c.fillStyle = '#FDE047'; c.fill(sun); strokePath(c, sun, 5, '#CA8A04');
        drawCuteFace(c, W / 2, H * 0.44, 1.05, false);
      }
    },
    {
      id: 'cloud',
      title: 'Дождик из тучки',
      short: 'Тучка',
      prompt: 'Нарисуй тучке капельки дождика!',
      defaultColor: '#2596FF',
      drawScene(c, W, H) {
        c.fillStyle = '#EFF6FF'; c.fillRect(0, 0, W, H);
        c.fillStyle = '#86EFAC'; c.beginPath(); c.ellipse(W * 0.5, H + 40, W * 0.75, 130, 0, 0, 7); c.fill();
        // пунктирные подсказки капелек
        c.save(); c.strokeStyle = 'rgba(37,150,255,0.28)'; c.lineWidth = 5; c.setLineDash([6, 14]); c.lineCap = 'round';
        [210, 290, 370, 450, 520].forEach(x => {
          c.beginPath(); c.moveTo(x, 225); c.lineTo(x - 18, 415); c.stroke();
        });
        c.restore();
        const cl = pCloud(W / 2, 135, 2.2);
        c.fillStyle = '#CBD5E1'; c.fill(cl); strokePath(c, cl, 5, '#475569');
        drawCuteFace(c, W / 2, 138, 0.9, true);
      }
    },
    {
      id: 'hedgehog',
      title: 'Иголки для ёжика',
      short: 'Ёжик',
      prompt: 'Нарисуй ёжику иголки на спинке!',
      defaultColor: '#8B5A2B',
      drawScene(c, W, H) {
        c.fillStyle = '#F7FEE7'; c.fillRect(0, 0, W, H);
        c.fillStyle = '#86EFAC'; c.fillRect(0, 405, W, H - 405);
        // подсказки иголок
        c.save(); c.strokeStyle = 'rgba(139,90,43,0.28)'; c.lineWidth = 6; c.setLineDash([6, 12]); c.lineCap = 'round';
        for (let i = 0; i < 7; i++) {
          const a = Math.PI * 1.05 + i * 0.24;
          c.beginPath();
          c.moveTo(350 + Math.cos(a) * 125, 365 + Math.sin(a) * 95);
          c.lineTo(350 + Math.cos(a) * 185, 365 + Math.sin(a) * 150);
          c.stroke();
        }
        c.restore();
        // лапки
        c.fillStyle = '#A16207';
        c.beginPath(); c.ellipse(275, 410, 26, 15, 0, 0, 7); c.fill();
        c.beginPath(); c.ellipse(420, 410, 26, 15, 0, 0, 7); c.fill();
        // спинка
        const body = P(); body.moveTo(215, 395); body.quadraticCurveTo(220, 240, 385, 250); body.quadraticCurveTo(490, 260, 540, 365); body.lineTo(445, 395); body.closePath();
        c.fillStyle = '#FDE68A'; c.fill(body); strokePath(c, body, 5, '#78350F');
        // носик и глазик
        c.fillStyle = '#1E293B';
        c.beginPath(); c.arc(542, 362, 13, 0, 7); c.fill();
        c.beginPath(); c.arc(465, 326, 9, 0, 7); c.fill();
        c.fillStyle = '#fff'; c.beginPath(); c.arc(468, 323, 3.2, 0, 7); c.fill();
        c.strokeStyle = '#78350F'; c.lineWidth = 4; c.lineCap = 'round';
        c.beginPath(); c.arc(485, 355, 16, Math.PI * 0.2, Math.PI * 0.8); c.stroke();
      }
    },
    {
      id: 'house',
      title: 'Дымок и окошко',
      short: 'Домик',
      prompt: 'Нарисуй домику окошко и дымок из трубы!',
      defaultColor: '#FF4D5E',
      drawScene(c, W, H) {
        c.fillStyle = '#F0F9FF'; c.fillRect(0, 0, W, H);
        c.fillStyle = '#86EFAC'; c.fillRect(0, 418, W, H - 418);
        const chim = pRoundRect(442, 145, 48, 86, 6);
        c.fillStyle = '#F87171'; c.fill(chim); strokePath(c, chim, 5, '#991B1B');
        const wall = pRoundRect(205, 265, 310, 180, 10);
        c.fillStyle = '#FEF3C7'; c.fill(wall); strokePath(c, wall, 5, '#92400E');
        const roof = pPoly([[168, 275], [360, 128], [552, 275]]);
        c.fillStyle = '#FB7185'; c.fill(roof); strokePath(c, roof, 5, '#9F1239');
        const door = pRoundRect(248, 336, 72, 109, 12);
        c.fillStyle = '#D97706'; c.fill(door); strokePath(c, door, 5, '#78350F');
        // пунктир окошка и дымка
        c.save(); c.strokeStyle = 'rgba(100,116,139,0.45)'; c.lineWidth = 4.5; c.setLineDash([8, 10]);
        c.strokeRect(365, 318, 95, 80);
        c.beginPath(); c.arc(475, 108, 22, 0, 7); c.stroke();
        c.beginPath(); c.arc(515, 76, 26, 0, 7); c.stroke();
        c.restore();
      }
    },
    {
      id: 'flower',
      title: 'Лепестки для цветочка',
      short: 'Цветочек',
      prompt: 'Нарисуй цветочку красивые лепестки!',
      defaultColor: '#FF4D5E',
      drawScene(c, W, H) {
        c.fillStyle = '#F0FDF4'; c.fillRect(0, 0, W, H);
        c.fillStyle = '#86EFAC'; c.beginPath(); c.ellipse(W * 0.5, H + 40, W * 0.72, 120, 0, 0, 7); c.fill();
        // стебель и листики
        c.save(); c.strokeStyle = '#16A34A'; c.lineWidth = 14; c.lineCap = 'round';
        c.beginPath(); c.moveTo(W / 2, 265); c.lineTo(W / 2, 480); c.stroke(); c.restore();
        const lf1 = pEllipse(W / 2 - 58, 395, 52, 24, -0.45);
        const lf2 = pEllipse(W / 2 + 58, 415, 52, 24, 0.45);
        c.fillStyle = '#22C55E'; c.fill(lf1); strokePath(c, lf1, 4, '#15803D');
        c.fill(lf2); strokePath(c, lf2, 4, '#15803D');
        // пунктирные лепестки
        c.save(); c.strokeStyle = 'rgba(236,72,153,0.32)'; c.lineWidth = 4.5; c.setLineDash([8, 10]);
        for (let i = 0; i < 6; i++) {
          const a = i * Math.PI / 3;
          c.beginPath(); c.arc(W / 2 + Math.cos(a) * 90, 220 + Math.sin(a) * 90, 42, 0, 7); c.stroke();
        }
        c.restore();
        const core = pCircle(W / 2, 220, 56);
        c.fillStyle = '#FDE047'; c.fill(core); strokePath(c, core, 5, '#CA8A04');
        drawCuteFace(c, W / 2, 220, 0.65, false);
      }
    },
    {
      id: 'tree',
      title: 'Яблоки на дереве',
      short: 'Дерево',
      prompt: 'Нарисуй на дереве вкусные яблочки!',
      defaultColor: '#FF4D5E',
      drawScene(c, W, H) {
        c.fillStyle = '#EFF6FF'; c.fillRect(0, 0, W, H);
        c.fillStyle = '#86EFAC'; c.fillRect(0, 428, W, H - 428);
        const tr = pRoundRect(328, 285, 64, 175, 10);
        c.fillStyle = '#A16207'; c.fill(tr); strokePath(c, tr, 5, '#713F12');
        const cr = P();
        cr.arc(360, 195, 118, 0, 7);
        cr.moveTo(270 + 82, 235); cr.arc(270, 235, 82, 0, 7);
        cr.moveTo(450 + 82, 235); cr.arc(450, 235, 82, 0, 7);
        c.fillStyle = '#4ADE80'; c.fill(cr); strokePath(c, cr, 5, '#15803D');
        c.save(); c.strokeStyle = 'rgba(239,68,68,0.35)'; c.lineWidth = 4; c.setLineDash([6, 8]);
        [[300, 185], [410, 175], [355, 255], [260, 260], [455, 262]].forEach(([x, y]) => {
          c.beginPath(); c.arc(x, y, 22, 0, 7); c.stroke();
        });
        c.restore();
      }
    },
    {
      id: 'rocket',
      title: 'Огонь и звёзды',
      short: 'Ракета',
      prompt: 'Нарисуй ракете яркий огонь и звёздочки в небе!',
      defaultColor: '#FF6B35',
      drawScene(c, W, H) {
        c.fillStyle = '#1E1B4B'; c.fillRect(0, 0, W, H);
        // подсказка огня и звёзд
        c.save(); c.strokeStyle = 'rgba(251,191,36,0.35)'; c.lineWidth = 5; c.setLineDash([8, 10]); c.lineCap = 'round';
        c.beginPath(); c.moveTo(315, 360); c.quadraticCurveTo(360, 505, 405, 360); c.stroke();
        c.stroke(pStar(135, 130, 32, 14));
        c.stroke(pStar(590, 170, 28, 12));
        c.restore();
        const wl = pPoly([[300, 265], [235, 360], [305, 345]]);
        const wr = pPoly([[420, 265], [485, 360], [415, 345]]);
        c.fillStyle = '#EF4444'; c.fill(wl); c.fill(wr); strokePath(c, wl, 4, '#991B1B'); strokePath(c, wr, 4, '#991B1B');
        const bd = P(); bd.moveTo(300, 355); bd.quadraticCurveTo(288, 195, 360, 105); bd.quadraticCurveTo(432, 195, 420, 355); bd.closePath();
        c.fillStyle = '#F8FAFC'; c.fill(bd); strokePath(c, bd, 5, '#334155');
        const wn = pCircle(360, 232, 34);
        c.fillStyle = '#38BDF8'; c.fill(wn); strokePath(c, wn, 5, '#1E3A8A');
      }
    },
    {
      id: 'butterfly',
      title: 'Узоры для бабочки',
      short: 'Бабочка',
      prompt: 'Укрась крылышки бабочки весёлыми узорами!',
      defaultColor: '#9333EA',
      drawScene(c, W, H) {
        c.fillStyle = '#FDF2F8'; c.fillRect(0, 0, W, H);
        const wTL = pEllipse(245, 220, 120, 92, -0.32);
        const wTR = pEllipse(475, 220, 120, 92, 0.32);
        const wBL = pEllipse(260, 370, 92, 70, 0.32);
        const wBR = pEllipse(460, 370, 92, 70, -0.32);
        [wTL, wTR, wBL, wBR].forEach(w => { c.fillStyle = '#FFFFFF'; c.fill(w); strokePath(c, w, 5, '#6B21A8'); });
        c.save(); c.strokeStyle = 'rgba(147,51,234,0.28)'; c.lineWidth = 4; c.setLineDash([6, 8]);
        [[215, 200, 30], [505, 200, 30], [250, 372, 24], [470, 372, 24]].forEach(([x, y, r]) => {
          c.beginPath(); c.arc(x, y, r, 0, 7); c.stroke();
        });
        c.restore();
        const body = pEllipse(360, 305, 28, 108, 0);
        const head = pCircle(360, 178, 34);
        c.fillStyle = '#FDE047'; c.fill(body); strokePath(c, body, 5, '#854D0E');
        c.fill(head); strokePath(c, head, 5, '#854D0E');
        c.save(); c.strokeStyle = '#854D0E'; c.lineWidth = 4; c.lineCap = 'round';
        c.beginPath(); c.moveTo(346, 148); c.quadraticCurveTo(324, 106, 300, 114); c.stroke();
        c.beginPath(); c.moveTo(374, 148); c.quadraticCurveTo(396, 106, 420, 114); c.stroke();
        c.restore();
        c.fillStyle = '#1E293B';
        c.beginPath(); c.arc(348, 174, 5, 0, 7); c.fill();
        c.beginPath(); c.arc(372, 174, 5, 0, 7); c.fill();
      }
    }
  ];
  const SCENE_MAP = {};
  SCENES.forEach(s => { SCENE_MAP[s.id] = s; });

  /* ---------- общая логика мазков ---------- */
  function canvasPoint(cv, e) {
    const r = cv.getBoundingClientRect();
    return [
      (e.clientX - r.left) * (cv.width / (r.width || 1)),
      (e.clientY - r.top) * (cv.height / (r.height || 1))
    ];
  }

  /* ---------- ЭКРАН «МАСТЕРСКАЯ ХУДОЖНИКА» (3 вкладки) ---------- */
  function openStudio(ctx, opts = {}) {
    const { app, h, $, IC, go, backScreen, verFoot, speak, sfx, RATE, curProfile, setHero, store, chEl, CH, esc, trackEvent } = ctx;
    const p = curProfile();
    if (!p) return backScreen && backScreen();
    setHero('kolobok');
    if (trackEvent) trackEvent('drawing-studio', 'Мастерская художника');

    let tab = opts.tab || 'draw';
    let color = SWATCHES[0];
    let brushIdx = 1;
    let drawTool = 'brush'; // 'brush' | 'eraser' | 'stamp'
    let selectedStamp = { kind: 'hero', id: 'kolobok' };
    let colorTool = 'fill'; // 'fill' | 'brush'
    let colorPageId = COLORING_PAGES[0].id;
    let rainbowHue = 0;

    // Прелоад SVG героев для быстрых штампов
    HERO_IDS.forEach(id => getHeroImg(id, CH));

    const el = h(`<div class="screen draw-screen">
      <div class="top">
        <button type="button" class="icon-btn" id="bk" aria-label="Назад">${IC.back}</button>
        <h1>Мастерская<small>Рисуй и раскрашивай</small></h1>
        <div class="pill draw-count-pill">🖼️ <span id="galCntTop">${countDrawings(p, store)}</span></div>
      </div>
      <div class="draw-tabs">
        <button type="button" class="d-tab" data-tab="draw">🖌️ Рисуй</button>
        <button type="button" class="d-tab" data-tab="color">🖍️ Раскраски</button>
        <button type="button" class="d-tab" data-tab="gallery">🖼️ Галерея</button>
      </div>
      <div class="draw-body" id="drawBody"></div>
    </div>`);
    app.appendChild(el);
    const body = $('#drawBody', el);

    function syncCounts() {
      const n = countDrawings(p, store);
      const a = $('#galCntTop', el), b = $('#galCntTab', el);
      if (a) a.textContent = n;
      if (b) b.textContent = n;
    }

    function setTab(next) {
      tab = next;
      el.querySelectorAll('.d-tab').forEach(btn => btn.classList.toggle('on', btn.dataset.tab === tab));
      if (tab === 'draw') renderDrawTab();
      else if (tab === 'color') renderColorTab();
      else renderGalleryTab();
    }

    /* ---- ВКЛАДКА 1: СВОБОДНОЕ РИСОВАНИЕ ---- */
    function renderDrawTab() {
      const swatchesHtml = SWATCHES.map(c =>
        `<button type="button" class="draw-swatch ${color === c ? 'on' : ''}" data-c="${c}" style="background:${c}" aria-label="Цвет"></button>`
      ).join('') + `<button type="button" class="draw-swatch rainbow ${color === 'rainbow' ? 'on' : ''}" data-c="rainbow" aria-label="Радуга">🌈</button>`;
      const stampsHtml = HERO_IDS.map(id => {
        const active = drawTool === 'stamp' && selectedStamp.kind === 'hero' && selectedStamp.id === id;
        return `<button type="button" class="stamp-btn ${active ? 'on' : ''}" data-sk="hero" data-sid="${id}" aria-label="${esc(CH[id] ? CH[id].name : id)}">${CH[id] ? CH[id].svg : '🙂'}</button>`;
      }).join('') + EMOJI_STAMPS.map(em => {
        const active = drawTool === 'stamp' && selectedStamp.kind === 'emoji' && selectedStamp.id === em;
        return `<button type="button" class="stamp-btn emoji ${active ? 'on' : ''}" data-sk="emoji" data-sid="${em}" aria-label="Штамп ${em}">${em}</button>`;
      }).join('');

      body.innerHTML = `<div class="draw-pane">
        <div class="draw-board-wrap">
          <canvas class="draw-cv" width="${CW}" height="${CH_H}"></canvas>
        </div>
        <div class="draw-controls">
          <div class="draw-palette">${swatchesHtml}</div>
          <div class="draw-tools">
            <button type="button" class="draw-tool-btn ${drawTool === 'brush' ? 'on' : ''}" data-t="brush">🖌️ Кисть</button>
            <button type="button" class="draw-tool-btn ${drawTool === 'eraser' ? 'on' : ''}" data-t="eraser">🧽 Ластик</button>
            <button type="button" class="draw-tool-btn ${drawTool === 'stamp' ? 'on' : ''}" data-t="stamp">✨ Штампы</button>
            <div class="draw-sizes">${BRUSH_SIZES.map((sz, i) => `<button type="button" class="sz-btn ${brushIdx === i ? 'on' : ''}" data-sz="${i}" aria-label="Толщина"><i style="width:${Math.min(22, sz)}px;height:${Math.min(22, sz)}px"></i></button>`).join('')}</div>
            <div class="draw-acts">
              <button type="button" class="draw-act-btn" id="dUndo" aria-label="Назад">↩️</button>
              <button type="button" class="draw-act-btn" id="dClear" aria-label="Очистить">🗑️</button>
              <button type="button" class="draw-act-btn save" id="dSave" aria-label="Сохранить">💾</button>
            </div>
          </div>
          <div class="draw-stamps ${drawTool === 'stamp' ? 'show' : ''}" id="stampRow">${stampsHtml}</div>
        </div>
      </div>`;

      const cv = $('.draw-cv', body);
      const dc = cv.getContext('2d');
      dc.fillStyle = '#FFFFFF';
      dc.fillRect(0, 0, CW, CH_H);

      const undo = [];
      const pushUndo = () => {
        try {
          undo.push(dc.getImageData(0, 0, CW, CH_H));
          if (undo.length > MAX_UNDO) undo.shift();
        } catch (e) {}
      };
      const doUndo = () => {
        if (!undo.length) return;
        dc.putImageData(undo.pop(), 0, 0);
        if (sfx && sfx.tap) sfx.tap();
      };

      let activeId = null, lastX = 0, lastY = 0;
      const drawSeg = (x0, y0, x1, y1) => {
        dc.save();
        dc.lineCap = 'round';
        dc.lineJoin = 'round';
        const lw = drawTool === 'eraser' ? BRUSH_SIZES[brushIdx] * 1.9 : BRUSH_SIZES[brushIdx];
        dc.lineWidth = lw;
        if (drawTool === 'eraser') {
          dc.strokeStyle = '#FFFFFF';
        } else if (color === 'rainbow') {
          rainbowHue = (rainbowHue + Math.max(2, Math.hypot(x1 - x0, y1 - y0) * 0.45)) % 360;
          dc.strokeStyle = `hsl(${rainbowHue}, 92%, 52%)`;
        } else {
          dc.strokeStyle = color;
        }
        dc.beginPath();
        dc.moveTo(x0, y0);
        dc.lineTo(x1, y1);
        dc.stroke();
        dc.restore();
      };

      const placeStamp = (x, y) => {
        pushUndo();
        if (selectedStamp.kind === 'hero') {
          const img = getHeroImg(selectedStamp.id, CH, loaded => {
            dc.drawImage(loaded, x - 50, y - 50, 100, 100);
          });
          if (img && img.complete && img.naturalWidth > 0) {
            dc.drawImage(img, x - 50, y - 50, 100, 100);
          }
        } else {
          dc.save();
          dc.font = '74px serif';
          dc.textAlign = 'center';
          dc.textBaseline = 'middle';
          dc.fillText(selectedStamp.id, x, y);
          dc.restore();
        }
        if (sfx && sfx.tap) sfx.tap();
      };

      cv.addEventListener('pointerdown', e => {
        if (activeId !== null || (e.button && e.button !== 0)) return;
        const [x, y] = canvasPoint(cv, e);
        if (drawTool === 'stamp') {
          placeStamp(x, y);
          return;
        }
        activeId = e.pointerId;
        try { cv.setPointerCapture(e.pointerId); } catch (err) {}
        pushUndo();
        lastX = x; lastY = y;
        drawSeg(x, y, x + 0.1, y + 0.1);
      });
      cv.addEventListener('pointermove', e => {
        if (activeId !== e.pointerId) return;
        const [x, y] = canvasPoint(cv, e);
        drawSeg(lastX, lastY, x, y);
        lastX = x; lastY = y;
      });
      const endPtr = e => {
        if (activeId === e.pointerId) activeId = null;
      };
      cv.addEventListener('pointerup', endPtr);
      cv.addEventListener('pointercancel', endPtr);
      cv.addEventListener('lostpointercapture', endPtr);

      body.querySelectorAll('.draw-swatch').forEach(b => b.onclick = () => {
        color = b.dataset.c;
        if (drawTool !== 'brush') {
          drawTool = 'brush';
          body.querySelectorAll('.draw-tool-btn').forEach(t => t.classList.toggle('on', t.dataset.t === 'brush'));
          $('#stampRow', body).classList.remove('show');
        }
        body.querySelectorAll('.draw-swatch').forEach(s => s.classList.toggle('on', s.dataset.c === color));
        if (sfx && sfx.tap) sfx.tap();
      });
      body.querySelectorAll('.draw-tool-btn').forEach(b => b.onclick = () => {
        drawTool = b.dataset.t;
        body.querySelectorAll('.draw-tool-btn').forEach(t => t.classList.toggle('on', t.dataset.t === drawTool));
        $('#stampRow', body).classList.toggle('show', drawTool === 'stamp');
        if (sfx && sfx.tap) sfx.tap();
      });
      body.querySelectorAll('.sz-btn').forEach(b => b.onclick = () => {
        brushIdx = +b.dataset.sz;
        body.querySelectorAll('.sz-btn').forEach(s => s.classList.toggle('on', +s.dataset.sz === brushIdx));
        if (sfx && sfx.tap) sfx.tap();
      });
      body.querySelectorAll('.stamp-btn').forEach(b => b.onclick = () => {
        selectedStamp = { kind: b.dataset.sk, id: b.dataset.sid };
        drawTool = 'stamp';
        body.querySelectorAll('.draw-tool-btn').forEach(t => t.classList.toggle('on', t.dataset.t === 'stamp'));
        body.querySelectorAll('.stamp-btn').forEach(s => s.classList.toggle('on', s.dataset.sk === selectedStamp.kind && s.dataset.sid === selectedStamp.id));
        if (sfx && sfx.tap) sfx.tap();
      });
      $('#dUndo', body).onclick = doUndo;
      $('#dClear', body).onclick = () => {
        pushUndo();
        dc.fillStyle = '#FFFFFF';
        dc.fillRect(0, 0, CW, CH_H);
        if (sfx && sfx.tap) sfx.tap();
        showToast(el, 'Лист очищен — ↩️ вернёт назад!');
      };
      $('#dSave', body).onclick = () => {
        if (saveDrawing(cv, 'Мой рисунок', p, store, sfx)) {
          syncCounts();
          showToast(el, 'Сохранено в галерею! 🖼️');
        }
      };
    }

    /* ---- ВКЛАДКА 2: ЖИВЫЕ РАСКРАСКИ ---- */
    function renderColorTab() {
      const swatchesHtml = SWATCHES.map(c =>
        `<button type="button" class="draw-swatch ${color === c ? 'on' : ''}" data-c="${c}" style="background:${c}" aria-label="Цвет"></button>`
      ).join('') + `<button type="button" class="draw-swatch rainbow ${color === 'rainbow' ? 'on' : ''}" data-c="rainbow" aria-label="Радуга">🌈</button>`;
      const stripHtml = COLORING_PAGES.map(pg =>
        `<button type="button" class="color-card ${colorPageId === pg.id ? 'on' : ''}" data-pg="${pg.id}"><span>${pg.emoji}</span><small>${pg.name}</small></button>`
      ).join('');

      body.innerHTML = `<div class="draw-pane">
        <div class="color-strip">${stripHtml}</div>
        <div class="draw-board-wrap">
          <canvas class="draw-cv" width="${CW}" height="${CH_H}"></canvas>
        </div>
        <div class="draw-controls">
          <div class="draw-palette">${swatchesHtml}</div>
          <div class="draw-tools">
            <button type="button" class="draw-tool-btn ${colorTool === 'fill' ? 'on' : ''}" data-ct="fill">🪣 Заливка</button>
            <button type="button" class="draw-tool-btn ${colorTool === 'brush' ? 'on' : ''}" data-ct="brush">🖌️ Кисть</button>
            <div class="draw-sizes">${BRUSH_SIZES.map((sz, i) => `<button type="button" class="sz-btn ${brushIdx === i ? 'on' : ''}" data-sz="${i}" aria-label="Толщина"><i style="width:${Math.min(22, sz)}px;height:${Math.min(22, sz)}px"></i></button>`).join('')}</div>
            <div class="draw-acts">
              <button type="button" class="draw-act-btn" id="cUndo" aria-label="Назад">↩️</button>
              <button type="button" class="draw-act-btn" id="cClear" aria-label="Заново">🗑️</button>
              <button type="button" class="draw-act-btn save" id="cSave" aria-label="Сохранить">💾</button>
            </div>
          </div>
        </div>
      </div>`;

      const cv = $('.draw-cv', body);
      const vctx = cv.getContext('2d');
      const paintCv = document.createElement('canvas');
      paintCv.width = CW; paintCv.height = CH_H;
      const pctx = paintCv.getContext('2d');

      let page = null, built = null, undo = [];

      function composite() {
        vctx.clearRect(0, 0, CW, CH_H);
        vctx.fillStyle = '#FFFFFF';
        vctx.fillRect(0, 0, CW, CH_H);
        vctx.drawImage(paintCv, 0, 0);
        if (built && built.drawDecor) built.drawDecor(vctx);
      }
      function fillDefaults() {
        pctx.fillStyle = '#FFFFFF';
        pctx.fillRect(0, 0, CW, CH_H);
        built.regions.forEach(r => {
          pctx.save();
          pctx.fillStyle = r.initFill || '#FFFFFF';
          pctx.fill(r.path);
          pctx.restore();
        });
      }
      function loadPage(id) {
        colorPageId = id;
        page = COLORING_PAGES.find(x => x.id === id) || COLORING_PAGES[0];
        built = page.build();
        undo = [];
        fillDefaults();
        composite();
        body.querySelectorAll('.color-card').forEach(btn => btn.classList.toggle('on', btn.dataset.pg === page.id));
      }
      function pushUndo() {
        try {
          undo.push(pctx.getImageData(0, 0, CW, CH_H));
          if (undo.length > MAX_UNDO) undo.shift();
        } catch (e) {}
      }
      function hitRegion(x, y) {
        if (!built) return null;
        for (let i = built.regions.length - 1; i >= 0; i--) {
          if (pctx.isPointInPath(built.regions[i].path, x, y)) return built.regions[i];
        }
        return null;
      }

      loadPage(colorPageId);

      let activeId = null, activeRegion = null, lastX = 0, lastY = 0;
      function paintStrokeClipped(x0, y0, x1, y1, reg) {
        pctx.save();
        pctx.clip(reg.path);
        pctx.lineCap = 'round';
        pctx.lineJoin = 'round';
        pctx.lineWidth = BRUSH_SIZES[brushIdx] * 1.15;
        if (color === 'rainbow') {
          rainbowHue = (rainbowHue + Math.max(2, Math.hypot(x1 - x0, y1 - y0) * 0.45)) % 360;
          pctx.strokeStyle = `hsl(${rainbowHue}, 92%, 52%)`;
        } else {
          pctx.strokeStyle = color;
        }
        pctx.beginPath();
        pctx.moveTo(x0, y0);
        pctx.lineTo(x1, y1);
        pctx.stroke();
        pctx.restore();
      }

      cv.addEventListener('pointerdown', e => {
        if (activeId !== null || (e.button && e.button !== 0)) return;
        const [x, y] = canvasPoint(cv, e);
        const reg = hitRegion(x, y);
        if (!reg) return;
        if (colorTool === 'fill') {
          pushUndo();
          pctx.save();
          pctx.clip(reg.path);
          if (color === 'rainbow') {
            const g = pctx.createLinearGradient(0, 0, CW, CH_H);
            g.addColorStop(0, '#FF4D5E');
            g.addColorStop(0.25, '#FFB800');
            g.addColorStop(0.5, '#22C55E');
            g.addColorStop(0.75, '#2596FF');
            g.addColorStop(1, '#9333EA');
            pctx.fillStyle = g;
          } else {
            pctx.fillStyle = color;
          }
          pctx.fillRect(0, 0, CW, CH_H);
          pctx.restore();
          composite();
          if (sfx && sfx.tap) sfx.tap();
          return;
        }
        activeId = e.pointerId;
        activeRegion = reg;
        try { cv.setPointerCapture(e.pointerId); } catch (err) {}
        pushUndo();
        lastX = x; lastY = y;
        paintStrokeClipped(x, y, x + 0.1, y + 0.1, reg);
        composite();
      });
      cv.addEventListener('pointermove', e => {
        if (activeId !== e.pointerId || !activeRegion) return;
        const [x, y] = canvasPoint(cv, e);
        paintStrokeClipped(lastX, lastY, x, y, activeRegion);
        lastX = x; lastY = y;
        composite();
      });
      const endPtr = e => {
        if (activeId === e.pointerId) { activeId = null; activeRegion = null; }
      };
      cv.addEventListener('pointerup', endPtr);
      cv.addEventListener('pointercancel', endPtr);
      cv.addEventListener('lostpointercapture', endPtr);

      body.querySelectorAll('.color-card').forEach(btn => btn.onclick = () => {
        loadPage(btn.dataset.pg);
        if (sfx && sfx.tap) sfx.tap();
      });
      body.querySelectorAll('.draw-swatch').forEach(b => b.onclick = () => {
        color = b.dataset.c;
        body.querySelectorAll('.draw-swatch').forEach(s => s.classList.toggle('on', s.dataset.c === color));
        if (sfx && sfx.tap) sfx.tap();
      });
      body.querySelectorAll('.draw-tool-btn').forEach(b => b.onclick = () => {
        colorTool = b.dataset.ct;
        body.querySelectorAll('.draw-tool-btn').forEach(t => t.classList.toggle('on', t.dataset.ct === colorTool));
        if (sfx && sfx.tap) sfx.tap();
      });
      body.querySelectorAll('.sz-btn').forEach(b => b.onclick = () => {
        brushIdx = +b.dataset.sz;
        body.querySelectorAll('.sz-btn').forEach(s => s.classList.toggle('on', +s.dataset.sz === brushIdx));
        if (sfx && sfx.tap) sfx.tap();
      });
      $('#cUndo', body).onclick = () => {
        if (!undo.length) return;
        pctx.putImageData(undo.pop(), 0, 0);
        composite();
        if (sfx && sfx.tap) sfx.tap();
      };
      $('#cClear', body).onclick = () => {
        pushUndo();
        fillDefaults();
        composite();
        if (sfx && sfx.tap) sfx.tap();
        showToast(el, 'Раскраска очищена — ↩️ вернёт!');
      };
      $('#cSave', body).onclick = () => {
        if (saveDrawing(cv, 'Раскраска: ' + page.name, p, store, sfx)) {
          syncCounts();
          showToast(el, 'Сохранено в галерею! 🖼️');
        }
      };
    }

    /* ---- ВКЛАДКА 3: ГАЛЕРЕЯ ---- */
    function renderGalleryTab() {
      const list = loadGallery(p, store);
      if (!list.length) {
        body.innerHTML = `<div class="gal-empty">
          ${chEl('kolobok')}
          <h2>Пока пусто!</h2>
          <p>Нарисуй картинку или раскраску и нажми 💾, чтобы сохранить её сюда.</p>
          <button type="button" class="big-btn" id="goDrawBtn">🖌️ Начать рисовать</button>
        </div>`;
        $('#goDrawBtn', body).onclick = () => { if (sfx && sfx.tap) sfx.tap(); setTab('draw'); };
        return;
      }
      body.innerHTML = `<div class="gal-scroll"><div class="gal-grid">${list.map(it =>
        `<button type="button" class="gal-card" data-id="${esc(it.id)}">
          <img src="${it.img}" alt="${esc(it.title)}">
          <b>${esc(it.title)}</b>
          <small>${fmtDate(it.at)}</small>
        </button>`
      ).join('')}</div>${verFoot()}</div>`;

      body.querySelectorAll('.gal-card').forEach(btn => btn.onclick = () => {
        const item = list.find(x => x.id === btn.dataset.id);
        if (!item) return;
        if (sfx && sfx.tap) sfx.tap();
        openArtworkModal(item);
      });
    }

    function openArtworkModal(item) {
      const canDl = !window.AndroidApp;
      const ov = h(`<div class="overlay gal-ov">
        <div class="modal gal-modal">
          <img src="${item.img}" alt="${esc(item.title)}">
          <h3>${esc(item.title)}</h3>
          <small>${fmtDate(item.at)}</small>
          <div class="row gal-acts">
            ${canDl ? `<a class="big-btn ghost" download="${esc((item.title || 'risunok').replace(/[^\wа-яёА-ЯЁ0-9_-]+/g, '_'))}.jpg" href="${item.img}">⬇️ Скачать</a>` : ''}
            <button type="button" class="big-btn gal-del" id="galDelBtn">🗑️ Удалить</button>
          </div>
          <button type="button" class="big-btn" id="galCloseBtn" style="margin-top:8px;width:100%">Закрыть</button>
        </div>
      </div>`);
      el.appendChild(ov);
      let armed = false;
      const delBtn = $('#galDelBtn', ov);
      delBtn.onclick = () => {
        if (!armed) {
          armed = true;
          delBtn.textContent = 'Точно удалить?';
          delBtn.classList.add('armed');
          return;
        }
        const next = loadGallery(p, store).filter(x => x.id !== item.id);
        store.set(galleryKey(p), next);
        syncCounts();
        ov.remove();
        renderGalleryTab();
        if (sfx && sfx.tap) sfx.tap();
      };
      $('#galCloseBtn', ov).onclick = () => ov.remove();
      ov.onclick = e => { if (e.target === ov) ov.remove(); };
    }

    el.querySelectorAll('.d-tab').forEach(btn => btn.onclick = () => {
      if (sfx && sfx.tap) sfx.tap();
      setTab(btn.dataset.tab);
    });
    $('#bk', el).onclick = () => { if (sfx && sfx.tap) sfx.tap(); if (backScreen) backScreen(); };
    setTab(tab);
    if (tab === 'draw' && speak) {
      setTimeout(() => speak('Мастерская художника! Выбирай цвет и рисуй, что захочешь!', RATE.hint), 320);
    }
  }

  /* ---------- УРОК «ДОРИСУЙ КАРТИНКУ» (встроен в тропинку motor) ---------- */
  function runFinishDraw(stage, L, api, ctx) {
    const { curProfile, store, sfx, RATE, h } = ctx;
    const p = curProfile();
    const ids = (Array.isArray(L.scenes) && L.scenes.length) ? L.scenes : ['sun', 'cloud'];
    const scenes = ids.map(id => SCENE_MAP[id]).filter(Boolean);
    if (!scenes.length) scenes.push(SCENES[0]);

    const wrap = h(`<div class="fd-wrap">
      <div class="task-label" id="fdLbl"></div>
      <div class="fd-board">
        <canvas class="fd-cv" width="${FW}" height="${FH}"></canvas>
      </div>
      <div class="fd-bar">
        <div class="fd-colors">${FD_SWATCHES.map(c => `<button type="button" class="draw-swatch sm" data-c="${c}" style="background:${c}" aria-label="Цвет"></button>`).join('')}</div>
        <div class="fd-right">
          <button type="button" class="draw-act-btn" id="fdUndo" aria-label="Назад">↩️</button>
          <button type="button" class="draw-act-btn" id="fdClear" aria-label="Очистить">🗑️</button>
          <button type="button" class="draw-act-btn save" id="fdSave" aria-label="Сохранить">💾</button>
          <button type="button" class="fd-done" id="fdDone">Готово! ✨</button>
        </div>
      </div>
    </div>`);
    stage.appendChild(wrap);

    const lbl = wrap.querySelector('#fdLbl');
    const cv = wrap.querySelector('.fd-cv');
    const vctx = cv.getContext('2d');
    const drawCv = document.createElement('canvas');
    drawCv.width = FW; drawCv.height = FH;
    const dctx = drawCv.getContext('2d');

    const doneBtn = wrap.querySelector('#fdDone');
    let si = 0, scene = scenes[0], curColor = FD_SWATCHES[0], drawnLen = 0, undo = [], busy = false, alive = true, sparkRaf = 0;
    let sparks = [];

    function render(now) {
      vctx.clearRect(0, 0, FW, FH);
      scene.drawScene(vctx, FW, FH);
      vctx.drawImage(drawCv, 0, 0);
      if (sparks.length) {
        const t = now || performance.now();
        sparks = sparks.filter(sp => (t - sp.start) < sp.dur);
        sparks.forEach(sp => {
          const k = (t - sp.start) / sp.dur;
          vctx.save();
          vctx.globalAlpha = Math.max(0, 1 - k);
          vctx.font = `${sp.size}px serif`;
          vctx.textAlign = 'center';
          vctx.textBaseline = 'middle';
          vctx.fillText(sp.e, sp.x + sp.vx * k, sp.y + sp.vy * k);
          vctx.restore();
        });
        if (sparks.length && alive) sparkRaf = requestAnimationFrame(render);
        else sparkRaf = 0;
      }
    }
    function syncColors() {
      wrap.querySelectorAll('.draw-swatch').forEach(b => b.classList.toggle('on', b.dataset.c === curColor));
    }
    function loadScene() {
      scene = scenes[si];
      curColor = scene.defaultColor || FD_SWATCHES[0];
      drawnLen = 0;
      undo = [];
      sparks = [];
      busy = false;
      dctx.clearRect(0, 0, FW, FH);
      doneBtn.classList.remove('ready');
      lbl.textContent = scene.title;
      syncColors();
      api.dots(scenes.length, si);
      api.say(scene.prompt, { rate: RATE ? RATE.hint : 0.78 });
      render();
    }
    function burstSparks() {
      const emojis = ['✨', '⭐', '🌟', '🎉', '💛'];
      const now = performance.now();
      for (let i = 0; i < 20; i++) {
        const a = Math.random() * Math.PI * 2;
        const dist = 90 + Math.random() * 190;
        sparks.push({
          x: FW / 2, y: FH / 2,
          vx: Math.cos(a) * dist, vy: Math.sin(a) * dist - 30,
          e: emojis[i % emojis.length],
          size: 24 + Math.floor(Math.random() * 20),
          start: now, dur: 720 + Math.random() * 260
        });
      }
      if (!sparkRaf) sparkRaf = requestAnimationFrame(render);
    }

    const pushUndo = () => {
      try {
        undo.push({ img: dctx.getImageData(0, 0, FW, FH), len: drawnLen });
        if (undo.length > MAX_UNDO) undo.shift();
      } catch (e) {}
    };

    let activeId = null, lastX = 0, lastY = 0;
    const strokeSeg = (x0, y0, x1, y1) => {
      dctx.save();
      dctx.strokeStyle = curColor;
      dctx.lineWidth = 14;
      dctx.lineCap = 'round';
      dctx.lineJoin = 'round';
      dctx.beginPath();
      dctx.moveTo(x0, y0);
      dctx.lineTo(x1, y1);
      dctx.stroke();
      dctx.restore();
      drawnLen += Math.hypot(x1 - x0, y1 - y0);
      if (drawnLen >= 100) doneBtn.classList.add('ready');
    };

    cv.addEventListener('pointerdown', e => {
      if (busy || activeId !== null || (e.button && e.button !== 0)) return;
      activeId = e.pointerId;
      try { cv.setPointerCapture(e.pointerId); } catch (err) {}
      const [x, y] = canvasPoint(cv, e);
      pushUndo();
      lastX = x; lastY = y;
      strokeSeg(x, y, x + 0.1, y + 0.1);
      render();
    });
    cv.addEventListener('pointermove', e => {
      if (busy || activeId !== e.pointerId) return;
      const [x, y] = canvasPoint(cv, e);
      strokeSeg(lastX, lastY, x, y);
      lastX = x; lastY = y;
      render();
    });
    const endPtr = e => { if (activeId === e.pointerId) activeId = null; };
    cv.addEventListener('pointerup', endPtr);
    cv.addEventListener('pointercancel', endPtr);
    cv.addEventListener('lostpointercapture', endPtr);

    wrap.querySelectorAll('.draw-swatch').forEach(b => b.onclick = () => {
      curColor = b.dataset.c;
      syncColors();
      if (sfx && sfx.tap) sfx.tap();
    });
    wrap.querySelector('#fdUndo').onclick = () => {
      if (busy || !undo.length) return;
      const prev = undo.pop();
      dctx.putImageData(prev.img, 0, 0);
      drawnLen = prev.len;
      doneBtn.classList.toggle('ready', drawnLen >= 100);
      render();
      if (sfx && sfx.tap) sfx.tap();
    };
    wrap.querySelector('#fdClear').onclick = () => {
      if (busy) return;
      pushUndo();
      dctx.clearRect(0, 0, FW, FH);
      drawnLen = 0;
      doneBtn.classList.remove('ready');
      render();
      if (sfx && sfx.tap) sfx.tap();
    };
    wrap.querySelector('#fdSave').onclick = () => {
      render();
      if (saveDrawing(cv, scene.title, p, store, sfx)) {
        showToast(stage, 'Сохранено в галерею! 🖼️');
      }
    };
    doneBtn.onclick = async () => {
      if (busy) return;
      if (drawnLen < 100) {
        api.say('Сначала нарисуй немного пальчиком!', { rate: RATE ? RATE.hint : 0.78 });
        return;
      }
      busy = true;
      burstSparks();
      await api.good('Какая красота! Ты настоящий художник!');
      if (!alive) return;
      await new Promise(r => setTimeout(r, 450));
      if (!alive) return;
      if (si < scenes.length - 1) {
        si++;
        loadScene();
      } else {
        api.dots(scenes.length, scenes.length);
        api.done(0);
      }
    };

    api.onHint(() => { api.say(scene.prompt, { rate: RATE ? RATE.hint : 0.78 }); });
    loadScene();
    return () => { alive = false; if (sparkRaf) cancelAnimationFrame(sparkRaf); };
  }

  global.KBDrawing = {
    SCENES,
    COLORING_PAGES,
    countDrawings,
    openStudio,
    runFinishDraw
  };
})(window);
