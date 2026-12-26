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

  const COL_W = 800, COL_H = 800;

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
    const maxSide = 560;
    const cw = canvas.width || 560, ch = canvas.height || 420;
    const scale = Math.min(1, maxSide / Math.max(cw, ch));
    out.width = Math.max(1, Math.round(cw * scale));
    out.height = Math.max(1, Math.round(ch * scale));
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
        const sky = pRect(0, 0, COL_W, 560);
        const hill = P(); hill.moveTo(0, 530); hill.quadraticCurveTo(220, 470, 440, 525); hill.quadraticCurveTo(640, 575, COL_W, 505); hill.lineTo(COL_W, COL_H); hill.lineTo(0, COL_H); hill.closePath();
        const road = P(); road.moveTo(300, 570); road.quadraticCurveTo(345, 660, 190, COL_H); road.lineTo(615, COL_H); road.quadraticCurveTo(475, 665, 505, 570); road.closePath();
        const sun = pCircle(660, 145, 76);
        const cloud = pCloud(195, 160, 1.35);
        const fl1 = pFlower(125, 635, 25);
        const fc1 = pCircle(125, 635, 15);
        const fl2 = pFlower(675, 645, 27);
        const fc2 = pCircle(675, 645, 16);
        const body = pCircle(400, 445, 148);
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
          c.save(); c.strokeStyle = '#475569'; c.lineWidth = 5; c.lineCap = 'round';
          for (let i = 0; i < 10; i++) {
            const a = i * Math.PI / 5;
            c.beginPath();
            c.moveTo(660 + Math.cos(a) * 92, 145 + Math.sin(a) * 92);
            c.lineTo(660 + Math.cos(a) * 116, 145 + Math.sin(a) * 116);
            c.stroke();
          }
          c.restore();
          regions.forEach(r => strokePath(c, r.path, r.id === 'sky' ? 2 : 5.5));
          c.save(); c.strokeStyle = '#2D3748'; c.lineWidth = 6; c.lineCap = 'round';
          c.beginPath(); c.moveTo(125, 672); c.lineTo(125, 748); c.stroke();
          c.beginPath(); c.moveTo(675, 686); c.lineTo(675, 760); c.stroke();
          c.restore();
          drawCuteFace(c, 400, 445, 1.65, false);
        };
        return { regions, drawDecor };
      }
    },
    {
      id: 'rocket',
      name: 'Ракета',
      emoji: '🚀',
      build() {
        const sky = pRect(0, 0, COL_W, COL_H);
        const moon = pCircle(650, 155, 86);
        const st1 = pStar(150, 155, 52, 23);
        const st2 = pStar(175, 420, 38, 16);
        const st3 = pStar(645, 515, 46, 20);
        const flame = P(); flame.moveTo(334, 540); flame.quadraticCurveTo(400, 745, 466, 540); flame.closePath();
        const flameIn = P(); flameIn.moveTo(364, 544); flameIn.quadraticCurveTo(400, 665, 436, 544); flameIn.closePath();
        const wingL = pPoly([[304, 390], [198, 536], [306, 520]]);
        const wingR = pPoly([[496, 390], [602, 536], [494, 520]]);
        const body = P(); body.moveTo(306, 540); body.quadraticCurveTo(290, 295, 400, 148); body.quadraticCurveTo(510, 295, 494, 540); body.closePath();
        const nose = P(); nose.moveTo(338.4, 262.9); nose.quadraticCurveTo(361.5, 199.45, 400, 148); nose.quadraticCurveTo(438.5, 199.45, 461.6, 262.9); nose.closePath();
        const win = pCircle(400, 372, 52);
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
          regions.forEach(r => strokePath(c, r.path, r.id === 'sky' ? 2 : 5.5));
          c.save(); c.strokeStyle = '#64748B'; c.lineWidth = 3.5;
          c.beginPath(); c.arc(625, 136, 14, 0, 7); c.stroke();
          c.beginPath(); c.arc(678, 178, 19, 0, 7); c.stroke();
          c.beginPath(); c.arc(618, 192, 9, 0, 7); c.stroke();
          c.strokeStyle = '#2D3748'; c.lineWidth = 5;
          c.beginPath(); c.arc(400, 372, 64, 0, 7); c.stroke();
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
        const sky = pRect(0, 0, COL_W, 565);
        const grass = pRect(0, 565, COL_W, 235);
        const sun = pCircle(130, 135, 72);
        const trunk = pRoundRect(640, 425, 52, 200, 10);
        const crown = pCircle(666, 355, 102);
        const chimney = pRoundRect(462, 185, 64, 125, 8);
        const walls = pRoundRect(160, 380, 390, 270, 12);
        const roof = pPoly([[110, 392], [355, 165], [600, 392]]);
        const door = pRoundRect(298, 492, 112, 158, 18);
        const winL = pRoundRect(195, 442, 82, 82, 12);
        const winR = pRoundRect(435, 442, 82, 82, 12);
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
          regions.forEach(r => strokePath(c, r.path, r.id === 'sky' ? 2 : 5.5));
          c.save(); c.strokeStyle = '#2D3748'; c.lineWidth = 4.5; c.lineCap = 'round';
          [195, 435].forEach(wx => {
            c.beginPath(); c.moveTo(wx + 41, 442); c.lineTo(wx + 41, 524); c.stroke();
            c.beginPath(); c.moveTo(wx, 483); c.lineTo(wx + 82, 483); c.stroke();
          });
          c.fillStyle = '#2D3748'; c.beginPath(); c.arc(388, 576, 8, 0, 7); c.fill();
          for (let i = 0; i < 8; i++) {
            const a = i * Math.PI / 4;
            c.beginPath();
            c.moveTo(130 + Math.cos(a) * 86, 135 + Math.sin(a) * 86);
            c.lineTo(130 + Math.cos(a) * 110, 135 + Math.sin(a) * 110);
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
        const bg = pRect(0, 0, COL_W, COL_H);
        const wTL = pEllipse(230, 310, 175, 130, -0.32);
        const wTR = pEllipse(570, 310, 175, 130, 0.32);
        const wBL = pEllipse(255, 520, 135, 102, 0.35);
        const wBR = pEllipse(545, 520, 135, 102, -0.35);
        const s1 = pCircle(192, 285, 48);
        const s2 = pCircle(608, 285, 48);
        const s3 = pCircle(240, 525, 36);
        const s4 = pCircle(560, 525, 36);
        const body = pEllipse(400, 445, 44, 162, 0);
        const head = pCircle(400, 245, 56);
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
          c.save(); c.strokeStyle = '#2D3748'; c.lineWidth = 6; c.lineCap = 'round';
          c.beginPath(); c.moveTo(376, 198); c.quadraticCurveTo(340, 128, 300, 140); c.stroke();
          c.beginPath(); c.moveTo(424, 198); c.quadraticCurveTo(460, 128, 500, 140); c.stroke();
          c.fillStyle = '#2D3748';
          c.beginPath(); c.arc(300, 140, 11, 0, 7); c.fill();
          c.beginPath(); c.arc(500, 140, 11, 0, 7); c.fill();
          c.restore();
          regions.forEach(r => strokePath(c, r.path, r.id === 'bg' ? 2 : 5.5));
          c.save();
          c.fillStyle = '#1E293B';
          c.beginPath(); c.arc(382, 236, 7.5, 0, 7); c.fill();
          c.beginPath(); c.arc(418, 236, 7.5, 0, 7); c.fill();
          c.strokeStyle = '#2D3748'; c.lineWidth = 4; c.lineCap = 'round';
          c.beginPath(); c.arc(400, 248, 16, Math.PI * 0.2, Math.PI * 0.8); c.stroke();
          c.beginPath(); c.moveTo(366, 385); c.lineTo(434, 385); c.stroke();
          c.beginPath(); c.moveTo(360, 448); c.lineTo(440, 448); c.stroke();
          c.beginPath(); c.moveTo(370, 512); c.lineTo(430, 512); c.stroke();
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
        const sky = pRect(0, 0, COL_W, 560);
        const sea = P();
        sea.moveTo(0, 560);
        for (let x = 0; x <= COL_W; x += 80) sea.quadraticCurveTo(x + 20, 530, x + 40, 560);
        sea.lineTo(COL_W, COL_H); sea.lineTo(0, COL_H); sea.closePath();
        const sun = pCircle(650, 145, 74);
        const cloud = pCloud(180, 155, 1.25);
        const hull = P(); hull.moveTo(135, 480); hull.lineTo(665, 480); hull.lineTo(582, 608); hull.lineTo(218, 608); hull.closePath();
        const sailL = pPoly([[384, 195], [384, 460], [168, 460]]);
        const sailR = pPoly([[418, 222], [418, 460], [612, 460]]);
        const flag = pPoly([[400, 138], [496, 164], [400, 190]]);
        const porth1 = pCircle(318, 540, 29);
        const porth2 = pCircle(482, 540, 29);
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
          c.save(); c.strokeStyle = '#2D3748'; c.lineWidth = 10; c.lineCap = 'round';
          c.beginPath(); c.moveTo(398, 138); c.lineTo(398, 480); c.stroke();
          c.restore();
          regions.forEach(r => strokePath(c, r.path, r.id === 'sky' ? 2 : 5.5));
        };
        return { regions, drawDecor };
      }
    },
    {
      id: 'train',
      name: 'Паровозик',
      emoji: '🚂',
      build() {
        const sky = pRect(0, 0, COL_W, 600);
        const grass = pRect(0, 600, COL_W, 200);
        const puff1 = pCircle(575, 225, 36);
        const puff2 = pCircle(635, 170, 46);
        const puff3 = pCircle(710, 135, 34);
        const pipe = pRoundRect(540, 275, 68, 128, 10);
        const cab = pRoundRect(316, 290, 162, 260, 14);
        const cabWin = pRoundRect(350, 326, 94, 88, 12);
        const boiler = pRoundRect(472, 382, 198, 168, 18);
        const wagon = pRoundRect(68, 388, 212, 162, 16);
        const w1 = pCircle(128, 574, 52);
        const w2 = pCircle(232, 574, 52);
        const w3 = pCircle(396, 574, 58);
        const w4 = pCircle(580, 574, 58);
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
          c.save(); c.strokeStyle = '#2D3748'; c.lineWidth = 10; c.lineCap = 'round';
          c.beginPath(); c.moveTo(280, 515); c.lineTo(316, 515); c.stroke();
          c.lineWidth = 6;
          c.beginPath(); c.moveTo(0, 634); c.lineTo(COL_W, 634); c.stroke();
          c.restore();
          regions.forEach(r => strokePath(c, r.path, r.id === 'sky' ? 2 : 5.5));
          c.save(); c.fillStyle = '#FFFFFF'; c.strokeStyle = '#2D3748'; c.lineWidth = 5;
          [[128, 574, 18], [232, 574, 18], [396, 574, 20], [580, 574, 20]].forEach(([x, y, r]) => {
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
        const S = Math.min(W, H * 0.88), cx = W / 2, cy = H * 0.46;
        c.fillStyle = '#F0F7FF'; c.fillRect(0, 0, W, H);
        c.fillStyle = '#FFFFFF'; c.strokeStyle = '#CBD5E1'; c.lineWidth = Math.max(3, S * 0.006);
        const cl = pCloud(cx - S * 0.30, cy - S * 0.30, S / 560);
        c.fill(cl); c.stroke(cl);
        c.fillStyle = '#86EFAC';
        c.beginPath(); c.ellipse(cx, H + S * 0.14, W * 0.82, S * 0.24, 0, 0, 7); c.fill();
        c.save();
        c.strokeStyle = 'rgba(245,158,11,0.42)'; c.lineWidth = Math.max(5, S * 0.012);
        c.setLineDash([S * 0.022, S * 0.028]); c.lineCap = 'round';
        for (let i = 0; i < 8; i++) {
          const a = i * Math.PI / 4;
          c.beginPath();
          c.moveTo(cx + Math.cos(a) * S * 0.21, cy + Math.sin(a) * S * 0.21);
          c.lineTo(cx + Math.cos(a) * S * 0.42, cy + Math.sin(a) * S * 0.42);
          c.stroke();
        }
        c.restore();
        const sun = pCircle(cx, cy, S * 0.17);
        c.fillStyle = '#FDE047'; c.fill(sun); strokePath(c, sun, Math.max(4, S * 0.01), '#CA8A04');
        drawCuteFace(c, cx, cy, S / 420, false);
      },
      getTargets(W, H) {
        const S = Math.min(W, H * 0.88), cx = W / 2, cy = H * 0.46;
        const targets = [];
        for (let i = 0; i < 8; i++) {
          const a = i * Math.PI / 4;
          targets.push({
            kind: 'seg',
            x1: cx + Math.cos(a) * S * 0.21, y1: cy + Math.sin(a) * S * 0.21,
            x2: cx + Math.cos(a) * S * 0.42, y2: cy + Math.sin(a) * S * 0.42
          });
        }
        return { targets, minNeed: 5, fullNeed: 7, S };
      }
    },
    {
      id: 'cloud',
      title: 'Дождик из тучки',
      short: 'Тучка',
      prompt: 'Нарисуй тучке капельки дождика!',
      defaultColor: '#2596FF',
      drawScene(c, W, H) {
        const S = Math.min(W, H * 0.88), cx = W / 2, topY = H * 0.22;
        c.fillStyle = '#EFF6FF'; c.fillRect(0, 0, W, H);
        c.fillStyle = '#86EFAC';
        c.beginPath(); c.ellipse(cx, H + S * 0.12, W * 0.84, S * 0.22, 0, 0, 7); c.fill();
        c.save();
        c.strokeStyle = 'rgba(37,150,255,0.34)'; c.lineWidth = Math.max(5, S * 0.011);
        c.setLineDash([S * 0.022, S * 0.032]); c.lineCap = 'round';
        [-0.30, -0.15, 0, 0.15, 0.30].forEach(dx => {
          const x = cx + dx * S;
          c.beginPath();
          c.moveTo(x, H * 0.36);
          c.lineTo(x - S * 0.05, H * 0.83);
          c.stroke();
        });
        c.restore();
        const cl = pCloud(cx, topY, S / 220);
        c.fillStyle = '#CBD5E1'; c.fill(cl); strokePath(c, cl, Math.max(4, S * 0.01), '#475569');
        drawCuteFace(c, cx, topY + S * 0.01, S / 440, true);
      },
      getTargets(W, H) {
        const S = Math.min(W, H * 0.88), cx = W / 2;
        const targets = [-0.30, -0.15, 0, 0.15, 0.30].map(dx => ({
          kind: 'seg',
          x1: cx + dx * S, y1: H * 0.36,
          x2: cx + dx * S - S * 0.05, y2: H * 0.83
        }));
        return { targets, minNeed: 3, fullNeed: 4, S };
      }
    },
    {
      id: 'hedgehog',
      title: 'Иголки для ёжика',
      short: 'Ёжик',
      prompt: 'Нарисуй ёжику иголки на спинке!',
      defaultColor: '#8B5A2B',
      drawScene(c, W, H) {
        const S = Math.min(W, H * 0.88), cx = W / 2, hy = H * 0.65;
        c.fillStyle = '#F7FEE7'; c.fillRect(0, 0, W, H);
        c.fillStyle = '#86EFAC'; c.fillRect(0, hy + S * 0.08, W, H);
        // Длинные пунктирные подсказки иголок вверх в просторное небо
        c.save();
        c.strokeStyle = 'rgba(139,90,43,0.34)'; c.lineWidth = Math.max(5, S * 0.012);
        c.setLineDash([S * 0.020, S * 0.026]); c.lineCap = 'round';
        for (let i = 0; i < 7; i++) {
          const a = Math.PI * 1.06 + i * 0.25;
          c.beginPath();
          c.moveTo(cx - S * 0.04 + Math.cos(a) * S * 0.26, hy - S * 0.04 + Math.sin(a) * S * 0.20);
          c.lineTo(cx - S * 0.04 + Math.cos(a) * S * 0.45, hy - S * 0.04 + Math.sin(a) * S * 0.43);
          c.stroke();
        }
        c.restore();
        // лапки
        c.fillStyle = '#A16207';
        c.beginPath(); c.ellipse(cx - S * 0.20, hy + S * 0.09, S * 0.065, S * 0.036, 0, 0, 7); c.fill();
        c.beginPath(); c.ellipse(cx + S * 0.14, hy + S * 0.09, S * 0.065, S * 0.036, 0, 0, 7); c.fill();
        // спинка
        const body = P();
        body.moveTo(cx - S * 0.34, hy + S * 0.06);
        body.quadraticCurveTo(cx - S * 0.33, hy - S * 0.29, cx + S * 0.04, hy - S * 0.27);
        body.quadraticCurveTo(cx + S * 0.28, hy - S * 0.24, cx + S * 0.40, hy - S * 0.01);
        body.lineTo(cx + S * 0.20, hy + S * 0.07);
        body.closePath();
        c.fillStyle = '#FDE68A'; c.fill(body); strokePath(c, body, Math.max(4, S * 0.01), '#78350F');
        // носик, глазик, улыбка
        c.fillStyle = '#1E293B';
        c.beginPath(); c.arc(cx + S * 0.405, hy - S * 0.015, S * 0.032, 0, 7); c.fill();
        c.beginPath(); c.arc(cx + S * 0.22, hy - S * 0.095, S * 0.022, 0, 7); c.fill();
        c.fillStyle = '#fff';
        c.beginPath(); c.arc(cx + S * 0.228, hy - S * 0.103, S * 0.008, 0, 7); c.fill();
        c.strokeStyle = '#78350F'; c.lineWidth = Math.max(3.5, S * 0.009); c.lineCap = 'round';
        c.beginPath(); c.arc(cx + S * 0.26, hy - S * 0.035, S * 0.040, Math.PI * 0.2, Math.PI * 0.8); c.stroke();
      },
      getTargets(W, H) {
        const S = Math.min(W, H * 0.88), cx = W / 2, hy = H * 0.65;
        const targets = [];
        for (let i = 0; i < 7; i++) {
          const a = Math.PI * 1.06 + i * 0.25;
          targets.push({
            kind: 'seg',
            x1: cx - S * 0.04 + Math.cos(a) * S * 0.26, y1: hy - S * 0.04 + Math.sin(a) * S * 0.20,
            x2: cx - S * 0.04 + Math.cos(a) * S * 0.45, y2: hy - S * 0.04 + Math.sin(a) * S * 0.43
          });
        }
        return { targets, minNeed: 4, fullNeed: 6, S };
      }
    },
    {
      id: 'house',
      title: 'Дымок и окошко',
      short: 'Домик',
      prompt: 'Нарисуй домику окошко и дымок из трубы!',
      defaultColor: '#FF4D5E',
      drawScene(c, W, H) {
        const S = Math.min(W, H * 0.88), cx = W / 2, baseY = H * 0.84;
        c.fillStyle = '#F0F9FF'; c.fillRect(0, 0, W, H);
        c.fillStyle = '#86EFAC'; c.fillRect(0, baseY - S * 0.04, W, H);
        const wW = S * 0.68, wH = S * 0.38;
        const wX = cx - wW / 2, wY = baseY - wH;
        const chim = pRoundRect(cx + S * 0.14, wY - S * 0.31, S * 0.12, S * 0.22, S * 0.015);
        c.fillStyle = '#F87171'; c.fill(chim); strokePath(c, chim, Math.max(4, S * 0.01), '#991B1B');
        const wall = pRoundRect(wX, wY, wW, wH, S * 0.022);
        c.fillStyle = '#FEF3C7'; c.fill(wall); strokePath(c, wall, Math.max(4, S * 0.01), '#92400E');
        const roof = pPoly([[wX - S * 0.07, wY + S * 0.02], [cx, wY - S * 0.32], [wX + wW + S * 0.07, wY + S * 0.02]]);
        c.fillStyle = '#FB7185'; c.fill(roof); strokePath(c, roof, Math.max(4, S * 0.01), '#9F1239');
        const door = pRoundRect(wX + S * 0.07, baseY - S * 0.25, S * 0.16, S * 0.25, S * 0.028);
        c.fillStyle = '#D97706'; c.fill(door); strokePath(c, door, Math.max(4, S * 0.01), '#78350F');
        // Крупное окошко и просторные кольца дымка
        c.save();
        c.strokeStyle = 'rgba(100,116,139,0.5)'; c.lineWidth = Math.max(4, S * 0.01);
        c.setLineDash([S * 0.020, S * 0.020]);
        c.strokeRect(cx + S * 0.03, wY + S * 0.09, S * 0.23, S * 0.20);
        c.beginPath(); c.arc(cx + S * 0.21, wY - S * 0.40, S * 0.055, 0, 7); c.stroke();
        c.beginPath(); c.arc(cx + S * 0.29, wY - S * 0.50, S * 0.068, 0, 7); c.stroke();
        c.restore();
      },
      getTargets(W, H) {
        const S = Math.min(W, H * 0.88), cx = W / 2, baseY = H * 0.84;
        const wH = S * 0.38, wY = baseY - wH;
        const targets = [
          { kind: 'rect', x: cx + S * 0.03, y: wY + S * 0.09, w: S * 0.23, h: S * 0.20 },
          { kind: 'circle', x: cx + S * 0.21, y: wY - S * 0.40, r: S * 0.055 },
          { kind: 'circle', x: cx + S * 0.29, y: wY - S * 0.50, r: S * 0.068 }
        ];
        return { targets, minNeed: 2, fullNeed: 3, S };
      }
    },
    {
      id: 'flower',
      title: 'Лепестки для цветочка',
      short: 'Цветочек',
      prompt: 'Нарисуй цветочку красивые лепестки!',
      defaultColor: '#FF4D5E',
      drawScene(c, W, H) {
        const S = Math.min(W, H * 0.88), cx = W / 2, cy = H * 0.43;
        c.fillStyle = '#F0FDF4'; c.fillRect(0, 0, W, H);
        c.fillStyle = '#86EFAC';
        c.beginPath(); c.ellipse(cx, H + S * 0.12, W * 0.82, S * 0.22, 0, 0, 7); c.fill();
        // стебель и листики
        c.save(); c.strokeStyle = '#16A34A'; c.lineWidth = Math.max(12, S * 0.035); c.lineCap = 'round';
        c.beginPath(); c.moveTo(cx, cy + S * 0.12); c.lineTo(cx, H * 0.90); c.stroke(); c.restore();
        const lf1 = pEllipse(cx - S * 0.15, cy + S * 0.51, S * 0.13, S * 0.06, -0.45);
        const lf2 = pEllipse(cx + S * 0.15, cy + S * 0.56, S * 0.13, S * 0.06, 0.45);
        c.fillStyle = '#22C55E'; c.fill(lf1); strokePath(c, lf1, Math.max(3.5, S * 0.008), '#15803D');
        c.fill(lf2); strokePath(c, lf2, Math.max(3.5, S * 0.008), '#15803D');
        // ОГРОМНЫЕ лепестки-подсказки под детский пальчик
        c.save();
        c.strokeStyle = 'rgba(236,72,153,0.42)'; c.lineWidth = Math.max(4.5, S * 0.011);
        c.setLineDash([S * 0.022, S * 0.024]);
        for (let i = 0; i < 6; i++) {
          const a = i * Math.PI / 3;
          c.beginPath();
          c.arc(cx + Math.cos(a) * S * 0.30, cy + Math.sin(a) * S * 0.30, S * 0.135, 0, 7);
          c.stroke();
        }
        c.restore();
        const core = pCircle(cx, cy, S * 0.135);
        c.fillStyle = '#FDE047'; c.fill(core); strokePath(c, core, Math.max(4, S * 0.01), '#CA8A04');
        drawCuteFace(c, cx, cy, S / 560, false);
      },
      getTargets(W, H) {
        const S = Math.min(W, H * 0.88), cx = W / 2, cy = H * 0.43;
        const targets = [];
        for (let i = 0; i < 6; i++) {
          const a = i * Math.PI / 3;
          targets.push({
            kind: 'circle',
            x: cx + Math.cos(a) * S * 0.30,
            y: cy + Math.sin(a) * S * 0.30,
            r: S * 0.135
          });
        }
        return { targets, minNeed: 4, fullNeed: 5, S };
      }
    },
    {
      id: 'tree',
      title: 'Яблоки на дереве',
      short: 'Дерево',
      prompt: 'Нарисуй на дереве вкусные яблочки!',
      defaultColor: '#FF4D5E',
      drawScene(c, W, H) {
        const S = Math.min(W, H * 0.88), cx = W / 2, cy = H * 0.44;
        c.fillStyle = '#EFF6FF'; c.fillRect(0, 0, W, H);
        c.fillStyle = '#86EFAC'; c.fillRect(0, cy + S * 0.38, W, H);
        const tr = pRoundRect(cx - S * 0.09, cy + S * 0.10, S * 0.18, S * 0.34, S * 0.025);
        c.fillStyle = '#A16207'; c.fill(tr); strokePath(c, tr, Math.max(4, S * 0.01), '#713F12');
        // Огромная пышная крона ~88% ширины (обводка под заливкой — без внутренних швов)
        const lobes = [
          pCircle(cx, cy - S * 0.10, S * 0.28),
          pCircle(cx - S * 0.22, cy + S * 0.02, S * 0.22),
          pCircle(cx + S * 0.22, cy + S * 0.02, S * 0.22)
        ];
        const outlineW = Math.max(9, S * 0.022);
        lobes.forEach(lp => strokePath(c, lp, outlineW, '#15803D'));
        c.fillStyle = '#4ADE80';
        lobes.forEach(lp => c.fill(lp));
        // 5 КРУПНЫХ неперекрывающихся мест под яблоки
        c.save();
        c.strokeStyle = 'rgba(239,68,68,0.52)'; c.lineWidth = Math.max(4.5, S * 0.011);
        c.setLineDash([S * 0.018, S * 0.020]);
        [
          [cx, cy - S * 0.22],
          [cx - S * 0.25, cy - S * 0.02],
          [cx + S * 0.25, cy - S * 0.02],
          [cx - S * 0.11, cy + S * 0.12],
          [cx + S * 0.12, cy + S * 0.12]
        ].forEach(([x, y]) => {
          c.beginPath(); c.arc(x, y, S * 0.084, 0, 7); c.stroke();
        });
        c.restore();
      },
      getTargets(W, H) {
        const S = Math.min(W, H * 0.88), cx = W / 2, cy = H * 0.44;
        const targets = [
          [cx, cy - S * 0.22],
          [cx - S * 0.25, cy - S * 0.02],
          [cx + S * 0.25, cy - S * 0.02],
          [cx - S * 0.11, cy + S * 0.12],
          [cx + S * 0.12, cy + S * 0.12]
        ].map(([x, y]) => ({ kind: 'circle', x, y, r: S * 0.084 }));
        return { targets, minNeed: 4, fullNeed: 5, S };
      }
    },
    {
      id: 'rocket',
      title: 'Огонь и звёзды',
      short: 'Ракета',
      prompt: 'Нарисуй ракете яркий огонь и звёздочки в небе!',
      defaultColor: '#FF6B35',
      drawScene(c, W, H) {
        const S = Math.min(W, H * 0.88), cx = W / 2, ry = H * 0.41;
        c.fillStyle = '#1E1B4B'; c.fillRect(0, 0, W, H);
        c.save();
        c.strokeStyle = 'rgba(251,191,36,0.44)'; c.lineWidth = Math.max(4.5, S * 0.011);
        c.setLineDash([S * 0.020, S * 0.022]); c.lineCap = 'round';
        c.beginPath();
        c.moveTo(cx - S * 0.11, ry + S * 0.19);
        c.quadraticCurveTo(cx, ry + S * 0.56, cx + S * 0.11, ry + S * 0.19);
        c.stroke();
        c.stroke(pStar(cx - S * 0.34, ry - S * 0.16, S * 0.09, S * 0.04));
        c.stroke(pStar(cx + S * 0.35, ry - S * 0.08, S * 0.085, S * 0.038));
        c.restore();
        const wl = pPoly([[cx - S * 0.13, ry - S * 0.02], [cx - S * 0.28, ry + S * 0.20], [cx - S * 0.11, ry + S * 0.17]]);
        const wr = pPoly([[cx + S * 0.13, ry - S * 0.02], [cx + S * 0.28, ry + S * 0.20], [cx + S * 0.11, ry + S * 0.17]]);
        c.fillStyle = '#EF4444'; c.fill(wl); c.fill(wr);
        strokePath(c, wl, Math.max(3.5, S * 0.009), '#991B1B');
        strokePath(c, wr, Math.max(3.5, S * 0.009), '#991B1B');
        const bd = P();
        bd.moveTo(cx - S * 0.13, ry + S * 0.19);
        bd.quadraticCurveTo(cx - S * 0.16, ry - S * 0.18, cx, ry - S * 0.36);
        bd.quadraticCurveTo(cx + S * 0.16, ry - S * 0.18, cx + S * 0.13, ry + S * 0.19);
        bd.closePath();
        c.fillStyle = '#F8FAFC'; c.fill(bd); strokePath(c, bd, Math.max(4, S * 0.01), '#334155');
        const wn = pCircle(cx, ry - S * 0.06, S * 0.085);
        c.fillStyle = '#38BDF8'; c.fill(wn); strokePath(c, wn, Math.max(4, S * 0.01), '#1E3A8A');
      },
      getTargets(W, H) {
        const S = Math.min(W, H * 0.88), cx = W / 2, ry = H * 0.41;
        const targets = [
          { kind: 'circle', x: cx, y: ry + S * 0.30, r: S * 0.115 },
          { kind: 'circle', x: cx - S * 0.34, y: ry - S * 0.16, r: S * 0.09 },
          { kind: 'circle', x: cx + S * 0.35, y: ry - S * 0.08, r: S * 0.085 }
        ];
        return { targets, minNeed: 2, fullNeed: 3, S };
      }
    },
    {
      id: 'butterfly',
      title: 'Узоры для бабочки',
      short: 'Бабочка',
      prompt: 'Укрась крылышки бабочки весёлыми узорами!',
      defaultColor: '#9333EA',
      drawScene(c, W, H) {
        const S = Math.min(W, H * 0.88), cx = W / 2, cy = H * 0.49;
        c.fillStyle = '#FDF2F8'; c.fillRect(0, 0, W, H);
        const wTL = pEllipse(cx - S * 0.24, cy - S * 0.16, S * 0.24, S * 0.18, -0.32);
        const wTR = pEllipse(cx + S * 0.24, cy - S * 0.16, S * 0.24, S * 0.18, 0.32);
        const wBL = pEllipse(cx - S * 0.21, cy + S * 0.16, S * 0.19, S * 0.15, 0.32);
        const wBR = pEllipse(cx + S * 0.21, cy + S * 0.16, S * 0.19, S * 0.15, -0.32);
        [wTL, wTR, wBL, wBR].forEach(w => {
          c.fillStyle = '#FFFFFF'; c.fill(w); strokePath(c, w, Math.max(4, S * 0.01), '#6B21A8');
        });
        c.save();
        c.strokeStyle = 'rgba(147,51,234,0.38)'; c.lineWidth = Math.max(4, S * 0.01);
        c.setLineDash([S * 0.018, S * 0.020]);
        [
          [cx - S * 0.28, cy - S * 0.19, S * 0.095],
          [cx + S * 0.28, cy - S * 0.19, S * 0.095],
          [cx - S * 0.23, cy + S * 0.17, S * 0.075],
          [cx + S * 0.23, cy + S * 0.17, S * 0.075]
        ].forEach(([x, y, r]) => {
          c.beginPath(); c.arc(x, y, r, 0, 7); c.stroke();
        });
        c.restore();
        const body = pEllipse(cx, cy + S * 0.02, S * 0.06, S * 0.22, 0);
        const head = pCircle(cx, cy - S * 0.24, S * 0.075);
        c.fillStyle = '#FDE047'; c.fill(body); strokePath(c, body, Math.max(4, S * 0.01), '#854D0E');
        c.fill(head); strokePath(c, head, Math.max(4, S * 0.01), '#854D0E');
        c.save(); c.strokeStyle = '#854D0E'; c.lineWidth = Math.max(3.5, S * 0.009); c.lineCap = 'round';
        c.beginPath(); c.moveTo(cx - S * 0.03, cy - S * 0.30); c.quadraticCurveTo(cx - S * 0.08, cy - S * 0.39, cx - S * 0.13, cy - S * 0.37); c.stroke();
        c.beginPath(); c.moveTo(cx + S * 0.03, cy - S * 0.30); c.quadraticCurveTo(cx + S * 0.08, cy - S * 0.39, cx + S * 0.13, cy - S * 0.37); c.stroke();
        c.restore();
        c.fillStyle = '#1E293B';
        c.beginPath(); c.arc(cx - S * 0.026, cy - S * 0.25, S * 0.012, 0, 7); c.fill();
        c.beginPath(); c.arc(cx + S * 0.026, cy - S * 0.25, S * 0.012, 0, 7); c.fill();
      },
      getTargets(W, H) {
        const S = Math.min(W, H * 0.88), cx = W / 2, cy = H * 0.49;
        const targets = [
          { kind: 'circle', x: cx - S * 0.28, y: cy - S * 0.19, r: S * 0.095 },
          { kind: 'circle', x: cx + S * 0.28, y: cy - S * 0.19, r: S * 0.095 },
          { kind: 'circle', x: cx - S * 0.23, y: cy + S * 0.17, r: S * 0.075 },
          { kind: 'circle', x: cx + S * 0.23, y: cy + S * 0.17, r: S * 0.075 }
        ];
        return { targets, minNeed: 3, fullNeed: 4, S };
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

    let tabCleanup = null;
    function setTab(next) {
      if (tabCleanup) { try { tabCleanup(); } catch (e) {} tabCleanup = null; }
      tab = next;
      el.querySelectorAll('.d-tab').forEach(btn => btn.classList.toggle('on', btn.dataset.tab === tab));
      if (tab === 'draw') renderDrawTab();
      else if (tab === 'color') renderColorTab();
      else renderGalleryTab();
    }

    /* ---- ВКЛАДКА 1: СВОБОДНОЕ РИСОВАНИЕ (на весь экран) ---- */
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
        <div class="draw-board-wrap free-wrap">
          <canvas class="draw-cv free-cv" width="800" height="800"></canvas>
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

      const wrapEl = $('.draw-board-wrap', body);
      const cv = $('.draw-cv', body);
      const dc = cv.getContext('2d');
      const undo = [];

      function fitCanvas(preserve) {
        const r = wrapEl.getBoundingClientRect();
        if (r.width < 40 || r.height < 40) return;
        const scale = Math.min(2, Math.max(1.5, window.devicePixelRatio || 1));
        const newW = Math.max(320, Math.round(r.width * scale));
        const newH = Math.max(240, Math.round(r.height * scale));
        if (preserve && Math.abs(newW - cv.width) <= 8 && Math.abs(newH - cv.height) <= 8) return;
        let copy = null;
        if (preserve && cv.width > 0 && cv.height > 0) {
          copy = document.createElement('canvas');
          copy.width = cv.width; copy.height = cv.height;
          copy.getContext('2d').drawImage(cv, 0, 0);
        }
        cv.width = newW; cv.height = newH;
        dc.fillStyle = '#FFFFFF';
        dc.fillRect(0, 0, cv.width, cv.height);
        if (copy) {
          const s = Math.min(newW / copy.width, newH / copy.height);
          const dw = copy.width * s, dh = copy.height * s;
          dc.drawImage(copy, (newW - dw) / 2, (newH - dh) / 2, dw, dh);
          undo.length = 0;
        }
      }
      fitCanvas(false);
      const ro = typeof ResizeObserver === 'function' ? new ResizeObserver(() => fitCanvas(true)) : null;
      if (ro) ro.observe(wrapEl);
      const onWinResize = () => fitCanvas(true);
      window.addEventListener('resize', onWinResize);
      tabCleanup = () => {
        if (ro) ro.disconnect();
        window.removeEventListener('resize', onWinResize);
      };

      const pushUndo = () => {
        try {
          undo.push(dc.getImageData(0, 0, cv.width, cv.height));
          if (undo.length > MAX_UNDO) undo.shift();
        } catch (e) {}
      };
      const doUndo = () => {
        if (!undo.length) return;
        const snap = undo.pop();
        if (snap.width === cv.width && snap.height === cv.height) {
          dc.putImageData(snap, 0, 0);
        }
        if (sfx && sfx.tap) sfx.tap();
      };

      let activeId = null, lastX = 0, lastY = 0;
      const drawSeg = (x0, y0, x1, y1) => {
        dc.save();
        dc.lineCap = 'round';
        dc.lineJoin = 'round';
        const k = Math.min(cv.width, cv.height) / 600;
        const lw = (drawTool === 'eraser' ? BRUSH_SIZES[brushIdx] * 2.0 : BRUSH_SIZES[brushIdx]) * k;
        dc.lineWidth = lw;
        if (drawTool === 'eraser') {
          dc.strokeStyle = '#FFFFFF';
        } else if (color === 'rainbow') {
          rainbowHue = (rainbowHue + Math.max(2, Math.hypot(x1 - x0, y1 - y0) * 0.42)) % 360;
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
        const stSize = Math.round(Math.min(cv.width, cv.height) * 0.17);
        if (selectedStamp.kind === 'hero') {
          const img = getHeroImg(selectedStamp.id, CH, loaded => {
            dc.drawImage(loaded, x - stSize / 2, y - stSize / 2, stSize, stSize);
          });
          if (img && img.complete && img.naturalWidth > 0) {
            dc.drawImage(img, x - stSize / 2, y - stSize / 2, stSize, stSize);
          }
        } else {
          dc.save();
          dc.font = `${Math.round(stSize * 0.78)}px serif`;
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
        dc.fillRect(0, 0, cv.width, cv.height);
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

    /* ---- ВКЛАДКА 2: ЖИВЫЕ РАСКРАСКИ (крупные 1:1) ---- */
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
          <canvas class="draw-cv color-cv" width="${COL_W}" height="${COL_H}"></canvas>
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
      paintCv.width = COL_W; paintCv.height = COL_H;
      const pctx = paintCv.getContext('2d');
      const tmpCv = document.createElement('canvas');
      tmpCv.width = COL_W; tmpCv.height = COL_H;
      const tctx = tmpCv.getContext('2d');

      let page = null, built = null, undo = [];

      function composite() {
        vctx.clearRect(0, 0, COL_W, COL_H);
        vctx.fillStyle = '#FFFFFF';
        vctx.fillRect(0, 0, COL_W, COL_H);
        vctx.drawImage(paintCv, 0, 0);
        if (built && built.drawDecor) built.drawDecor(vctx);
      }
      function fillDefaults() {
        pctx.fillStyle = '#FFFFFF';
        pctx.fillRect(0, 0, COL_W, COL_H);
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
          undo.push(pctx.getImageData(0, 0, COL_W, COL_H));
          if (undo.length > MAX_UNDO) undo.shift();
        } catch (e) {}
      }
      function hitRegion(x, y) {
        if (!built) return null;
        for (let i = built.regions.length - 1; i >= 0; i--) {
          if (pctx.isPointInPath(built.regions[i].path, x, y)) return { reg: built.regions[i], idx: i };
        }
        return null;
      }
      function punchHigher(ctx2, idx) {
        if (!built || idx >= built.regions.length - 1) return;
        ctx2.save();
        ctx2.globalCompositeOperation = 'destination-out';
        ctx2.fillStyle = '#000';
        for (let j = idx + 1; j < built.regions.length; j++) {
          ctx2.fill(built.regions[j].path);
        }
        ctx2.restore();
      }

      loadPage(colorPageId);

      let activeId = null, activeRegion = null, lastX = 0, lastY = 0;
      function paintStrokeClipped(x0, y0, x1, y1, hit) {
        tctx.clearRect(0, 0, COL_W, COL_H);
        tctx.save();
        tctx.clip(hit.reg.path);
        tctx.lineCap = 'round';
        tctx.lineJoin = 'round';
        tctx.lineWidth = BRUSH_SIZES[brushIdx] * 1.4;
        if (color === 'rainbow') {
          rainbowHue = (rainbowHue + Math.max(2, Math.hypot(x1 - x0, y1 - y0) * 0.45)) % 360;
          tctx.strokeStyle = `hsl(${rainbowHue}, 92%, 52%)`;
        } else {
          tctx.strokeStyle = color;
        }
        tctx.beginPath();
        tctx.moveTo(x0, y0);
        tctx.lineTo(x1, y1);
        tctx.stroke();
        tctx.restore();
        punchHigher(tctx, hit.idx);
        pctx.drawImage(tmpCv, 0, 0);
      }

      cv.addEventListener('pointerdown', e => {
        if (activeId !== null || (e.button && e.button !== 0)) return;
        const [x, y] = canvasPoint(cv, e);
        const hit = hitRegion(x, y);
        if (!hit) return;
        if (colorTool === 'fill') {
          pushUndo();
          tctx.clearRect(0, 0, COL_W, COL_H);
          tctx.save();
          tctx.clip(hit.reg.path);
          if (color === 'rainbow') {
            const g = tctx.createLinearGradient(0, 0, COL_W, COL_H);
            g.addColorStop(0, '#FF4D5E');
            g.addColorStop(0.25, '#FFB800');
            g.addColorStop(0.5, '#22C55E');
            g.addColorStop(0.75, '#2596FF');
            g.addColorStop(1, '#9333EA');
            tctx.fillStyle = g;
          } else {
            tctx.fillStyle = color;
          }
          tctx.fillRect(0, 0, COL_W, COL_H);
          tctx.restore();
          punchHigher(tctx, hit.idx);
          pctx.drawImage(tmpCv, 0, 0);
          composite();
          if (sfx && sfx.tap) sfx.tap();
          return;
        }
        activeId = e.pointerId;
        activeRegion = hit;
        try { cv.setPointerCapture(e.pointerId); } catch (err) {}
        pushUndo();
        lastX = x; lastY = y;
        paintStrokeClipped(x, y, x + 0.1, y + 0.1, hit);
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
    $('#bk', el).onclick = () => { if (tabCleanup) { try { tabCleanup(); } catch (e) {} tabCleanup = null; } if (sfx && sfx.tap) sfx.tap(); if (backScreen) backScreen(); };
    setTab(tab);
    if (tab === 'draw' && speak) {
      setTimeout(() => speak('Мастерская художника! Выбирай цвет и рисуй, что захочешь!', RATE.hint), 320);
    }
  }

  /* ---------- проверка нарисованных объектов по пунктиру и анти-каляка ---------- */
  function evaluateFinishDraw(drawCv, scene) {
    const W = drawCv.width, H = drawCv.height;
    const spec = (scene && scene.getTargets) ? scene.getTargets(W, H) : null;
    if (!spec || !spec.targets || !spec.targets.length || !W || !H) {
      return { status: 'ok', doneFlags: [], doneCount: 0, totalCount: 0, minNeed: 0, fullNeed: 0, inRatio: 1, qualityPen: 0, targets: [], S: Math.min(W, H) };
    }
    const { targets, minNeed, fullNeed, S } = spec;
    let data;
    try {
      data = drawCv.getContext('2d').getImageData(0, 0, W, H).data;
    } catch (e) {
      return { status: 'ok', doneFlags: targets.map(() => true), doneCount: targets.length, totalCount: targets.length, minNeed, fullNeed, inRatio: 1, qualityPen: 0, targets, S };
    }
    const step = Math.max(4, Math.round(Math.min(W, H) / 140));
    const states = targets.map(t => {
      if (t.kind === 'circle') {
        const rHit = t.r * 1.12, rAllow = t.r * 1.45;
        return {
          t, rHit2: rHit * rHit, rAllow2: rAllow * rAllow,
          insideTotal: 0, insideHits: 0,
          minX: Infinity, maxX: -Infinity, minY: Infinity, maxY: -Infinity
        };
      }
      if (t.kind === 'seg') {
        const dx = t.x2 - t.x1, dy = t.y2 - t.y1;
        const len = Math.max(1, Math.hypot(dx, dy));
        return {
          t, len, ux: dx / len, uy: dy / len,
          hitTol: Math.max(12, S * 0.055),
          allowTol: Math.max(18, S * 0.095),
          buckets: [0, 0, 0, 0, 0, 0]
        };
      }
      // rect
      const padH = S * 0.025, padA = S * 0.06;
      return {
        t,
        hx0: t.x - padH, hy0: t.y - padH, hx1: t.x + t.w + padH, hy1: t.y + t.h + padH,
        ax0: t.x - padA, ay0: t.y - padA, ax1: t.x + t.w + padA, ay1: t.y + t.h + padA,
        insideTotal: 0, insideHits: 0,
        cells: [0, 0, 0, 0, 0, 0, 0, 0, 0]
      };
    });

    let totalPainted = 0, inZonePainted = 0;
    for (let y = 0; y < H; y += step) {
      const rowOff = y * W * 4;
      for (let x = 0; x < W; x += step) {
        const alpha = data[rowOff + x * 4 + 3];
        const painted = alpha > 20;
        let inAny = false;
        if (painted) totalPainted++;

        for (let i = 0; i < states.length; i++) {
          const st = states[i];
          const t = st.t;
          if (t.kind === 'circle') {
            const dx = x - t.x, dy = y - t.y;
            const d2 = dx * dx + dy * dy;
            if (d2 <= st.rHit2) {
              st.insideTotal++;
              if (painted) {
                st.insideHits++;
                if (x < st.minX) st.minX = x;
                if (x > st.maxX) st.maxX = x;
                if (y < st.minY) st.minY = y;
                if (y > st.maxY) st.maxY = y;
                inAny = true;
              }
            } else if (painted && d2 <= st.rAllow2) {
              inAny = true;
            }
          } else if (t.kind === 'seg') {
            if (painted) {
              const rx = x - t.x1, ry = y - t.y1;
              const proj = rx * st.ux + ry * st.uy;
              if (proj >= -0.08 * st.len && proj <= 1.08 * st.len) {
                const perp = Math.abs(rx * st.uy - ry * st.ux);
                if (perp <= st.hitTol) {
                  const bi = Math.max(0, Math.min(5, Math.floor((proj / st.len) * 6)));
                  st.buckets[bi] = 1;
                  inAny = true;
                } else if (perp <= st.allowTol) {
                  inAny = true;
                }
              }
            }
          } else {
            // rect
            if (x >= st.hx0 && x <= st.hx1 && y >= st.hy0 && y <= st.hy1) {
              st.insideTotal++;
              if (painted) {
                st.insideHits++;
                const cx = Math.max(0, Math.min(2, Math.floor(((x - st.hx0) / Math.max(1, st.hx1 - st.hx0)) * 3)));
                const cy = Math.max(0, Math.min(2, Math.floor(((y - st.hy0) / Math.max(1, st.hy1 - st.hy0)) * 3)));
                st.cells[cy * 3 + cx] = 1;
                inAny = true;
              }
            } else if (painted && x >= st.ax0 && x <= st.ax1 && y >= st.ay0 && y <= st.ay1) {
              inAny = true;
            }
          }
        }
        if (painted && inAny) inZonePainted++;
      }
    }

    const doneFlags = states.map(st => {
      const t = st.t;
      if (t.kind === 'circle') {
        if (st.insideTotal <= 0 || st.insideHits <= 0) return false;
        const spread = Math.hypot(st.maxX - st.minX, st.maxY - st.minY);
        return (st.insideHits / st.insideTotal) >= 0.11 && spread >= t.r * 0.65;
      }
      if (t.kind === 'seg') {
        let cnt = 0;
        for (let b = 0; b < 6; b++) cnt += st.buckets[b];
        return cnt >= 3;
      }
      if (st.insideTotal <= 0) return false;
      let hitCells = 0;
      for (let c = 0; c < 9; c++) hitCells += st.cells[c];
      return (st.insideHits / st.insideTotal) >= 0.11 && hitCells >= 4;
    });

    let doneCount = 0;
    for (let i = 0; i < doneFlags.length; i++) if (doneFlags[i]) doneCount++;
    const inRatio = totalPainted > 0 ? inZonePainted / totalPainted : 0;

    let status;
    if (totalPainted < 10) {
      status = 'empty';
    } else if (doneCount < minNeed) {
      status = (inRatio < 0.42 && totalPainted > 35) ? 'messy' : 'incomplete';
    } else if (inRatio < 0.45) {
      status = 'messy';
    } else {
      status = 'ok';
    }
    const qualityPen = (status === 'ok' && doneCount >= fullNeed && inRatio >= 0.60) ? 0 : 1;
    return { status, doneFlags, doneCount, totalCount: targets.length, minNeed, fullNeed, inRatio, qualityPen, targets, S };
  }

  /* ---------- УРОК «ДОРИСУЙ КАРТИНКУ» (встроен в тропинку motor, на весь экран) ---------- */
  function runFinishDraw(stage, L, api, ctx) {
    const { curProfile, store, sfx, RATE, h } = ctx;
    const p = curProfile();
    const ids = (Array.isArray(L.scenes) && L.scenes.length) ? L.scenes : ['sun', 'cloud'];
    const scenes = ids.map(id => SCENE_MAP[id]).filter(Boolean);
    if (!scenes.length) scenes.push(SCENES[0]);

    const lessonEl = stage.closest ? stage.closest('.lesson') : null;
    if (lessonEl) lessonEl.classList.add('lesson-draw');

    const wrap = h(`<div class="fd-wrap">
      <div class="fd-board">
        <div class="fd-pill" id="fdLbl"></div>
        <canvas class="fd-cv" width="800" height="800"></canvas>
      </div>
      <div class="fd-bar">
        <div class="fd-colors">${FD_SWATCHES.map(c => `<button type="button" class="draw-swatch sm" data-c="${c}" style="background:${c}" aria-label="Цвет"></button>`).join('')}</div>
        <div class="fd-right">
          <button type="button" class="sz-btn on" data-fbs="0" aria-label="Тонкая кисть"><i style="width:9px;height:9px"></i></button>
          <button type="button" class="sz-btn" data-fbs="1" aria-label="Толстая кисть"><i style="width:17px;height:17px"></i></button>
          <button type="button" class="draw-act-btn" id="fdUndo" aria-label="Назад">↩️</button>
          <button type="button" class="draw-act-btn" id="fdClear" aria-label="Очистить">🗑️</button>
          <button type="button" class="draw-act-btn save" id="fdSave" aria-label="Сохранить">💾</button>
          <button type="button" class="fd-done" id="fdDone">Готово! ✨</button>
        </div>
      </div>
    </div>`);
    stage.appendChild(wrap);

    const board = wrap.querySelector('.fd-board');
    const lbl = wrap.querySelector('#fdLbl');
    const cv = wrap.querySelector('.fd-cv');
    const vctx = cv.getContext('2d');
    const drawCv = document.createElement('canvas');
    drawCv.width = 800; drawCv.height = 800;
    const dctx = drawCv.getContext('2d');

    const doneBtn = wrap.querySelector('#fdDone');
    const clearBtn = wrap.querySelector('#fdClear');
    let si = 0, scene = scenes[0], curColor = FD_SWATCHES[0], fdSizeIdx = 0, drawnLen = 0, undo = [], busy = false, alive = true, sparkRaf = 0;
    let sparks = [];
    let lastEval = null, prevDoneCount = 0, scenePen = 0, hintPulseUntil = 0, evalThrottle = 0, clearPulseTimer = 0;

    function recheck(playChime = false) {
      lastEval = evaluateFinishDraw(drawCv, scene);
      if (playChime && lastEval.doneCount > prevDoneCount && sfx && sfx.tap) {
        try { sfx.tap(); } catch (e) {}
      }
      prevDoneCount = lastEval.doneCount;
      if (lastEval.status === 'messy') {
        lbl.textContent = `Рисуй по пунктиру! · ${lastEval.doneCount}/${lastEval.totalCount}`;
        lbl.classList.add('warn');
        lbl.classList.remove('ok');
      } else if (lastEval.status === 'ok') {
        lbl.textContent = `${scene.title} · ${lastEval.doneCount}/${lastEval.totalCount} ✓`;
        lbl.classList.add('ok');
        lbl.classList.remove('warn');
      } else {
        lbl.textContent = `${scene.title} · ${lastEval.doneCount}/${lastEval.totalCount}`;
        lbl.classList.remove('ok', 'warn');
      }
      doneBtn.classList.toggle('ready', lastEval.status === 'ok');
      return lastEval;
    }

    function flashClear() {
      clearBtn.classList.remove('pulse-hint');
      void clearBtn.offsetWidth;
      clearBtn.classList.add('pulse-hint');
      if (clearPulseTimer) clearTimeout(clearPulseTimer);
      clearPulseTimer = setTimeout(() => { clearBtn.classList.remove('pulse-hint'); }, 1650);
    }

    function triggerHintPulse() {
      hintPulseUntil = performance.now() + 1600;
      if (!sparkRaf && alive) sparkRaf = requestAnimationFrame(render);
      else render();
    }

    function render(now, forSave = false) {
      const W = cv.width, H = cv.height;
      if (!W || !H) return;
      const tNow = now || performance.now();
      vctx.clearRect(0, 0, W, H);
      scene.drawScene(vctx, W, H);
      vctx.drawImage(drawCv, 0, 0);

      if (!forSave && lastEval && lastEval.targets && lastEval.targets.length) {
        const S = lastEval.S || Math.min(W, H);
        const pulsing = tNow < hintPulseUntil;
        const pulseAlpha = pulsing ? (0.45 + 0.5 * Math.abs(Math.sin(tNow / 130))) : 0;
        const badgeR = Math.max(12, S * 0.032);

        for (let i = 0; i < lastEval.targets.length; i++) {
          const tg = lastEval.targets[i];
          const done = lastEval.doneFlags[i];
          if (done) {
            let bx, by;
            if (tg.kind === 'circle') {
              bx = tg.x + tg.r * 0.72;
              by = tg.y - tg.r * 0.72;
            } else if (tg.kind === 'seg') {
              bx = (tg.x1 + tg.x2) / 2;
              by = (tg.y1 + tg.y2) / 2;
            } else {
              bx = tg.x + tg.w;
              by = tg.y;
            }
            vctx.save();
            vctx.fillStyle = '#22C55E';
            vctx.strokeStyle = '#FFFFFF';
            vctx.lineWidth = Math.max(2.5, badgeR * 0.2);
            vctx.beginPath();
            vctx.arc(bx, by, badgeR, 0, Math.PI * 2);
            vctx.fill();
            vctx.stroke();
            vctx.strokeStyle = '#FFFFFF';
            vctx.lineWidth = Math.max(2.5, badgeR * 0.22);
            vctx.lineCap = 'round';
            vctx.lineJoin = 'round';
            vctx.beginPath();
            vctx.moveTo(bx - badgeR * 0.42, by + badgeR * 0.04);
            vctx.lineTo(bx - badgeR * 0.10, by + badgeR * 0.36);
            vctx.lineTo(bx + badgeR * 0.44, by - badgeR * 0.32);
            vctx.stroke();
            vctx.restore();
          } else if (pulsing) {
            vctx.save();
            vctx.strokeStyle = `rgba(249,115,22,${pulseAlpha.toFixed(2)})`;
            vctx.lineWidth = Math.max(5.5, S * 0.015);
            vctx.setLineDash([S * 0.022, S * 0.018]);
            vctx.lineCap = 'round';
            vctx.beginPath();
            if (tg.kind === 'circle') {
              vctx.arc(tg.x, tg.y, tg.r * 1.04, 0, Math.PI * 2);
            } else if (tg.kind === 'seg') {
              vctx.moveTo(tg.x1, tg.y1);
              vctx.lineTo(tg.x2, tg.y2);
            } else {
              vctx.rect(tg.x - 4, tg.y - 4, tg.w + 8, tg.h + 8);
            }
            vctx.stroke();
            vctx.restore();
          }
        }
      }

      if (sparks.length) {
        sparks = sparks.filter(sp => (tNow - sp.start) < sp.dur);
        sparks.forEach(sp => {
          const k = (tNow - sp.start) / sp.dur;
          vctx.save();
          vctx.globalAlpha = Math.max(0, 1 - k);
          vctx.font = `${sp.size}px serif`;
          vctx.textAlign = 'center';
          vctx.textBaseline = 'middle';
          vctx.fillText(sp.e, sp.x + sp.vx * k, sp.y + sp.vy * k);
          vctx.restore();
        });
      }

      if (!forSave && (sparks.length || tNow < hintPulseUntil) && alive) {
        sparkRaf = requestAnimationFrame(render);
      } else {
        sparkRaf = 0;
      }
    }

    function fitBoard(preserve) {
      const r = board.getBoundingClientRect();
      if (r.width < 40 || r.height < 40) return;
      const scale = Math.min(2, Math.max(1.5, window.devicePixelRatio || 1));
      const newW = Math.max(320, Math.round(r.width * scale));
      const newH = Math.max(240, Math.round(r.height * scale));
      if (preserve && Math.abs(newW - cv.width) <= 8 && Math.abs(newH - cv.height) <= 8) return;
      let copy = null;
      if (preserve && drawCv.width > 0 && drawCv.height > 0 && drawnLen > 0) {
        copy = document.createElement('canvas');
        copy.width = drawCv.width; copy.height = drawCv.height;
        copy.getContext('2d').drawImage(drawCv, 0, 0);
      }
      cv.width = newW; cv.height = newH;
      drawCv.width = newW; drawCv.height = newH;
      if (copy) {
        const s = Math.min(newW / copy.width, newH / copy.height);
        const dw = copy.width * s, dh = copy.height * s;
        dctx.drawImage(copy, (newW - dw) / 2, (newH - dh) / 2, dw, dh);
        undo = [];
      }
      recheck(false);
      render();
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
      prevDoneCount = 0;
      hintPulseUntil = 0;
      clearBtn.classList.remove('pulse-hint');
      dctx.clearRect(0, 0, drawCv.width, drawCv.height);
      syncColors();
      recheck(false);
      api.dots(scenes.length, si);
      api.say(scene.prompt, { rate: RATE ? RATE.hint : 0.78 });
      render();
    }
    function burstSparks() {
      const emojis = ['✨', '⭐', '🌟', '🎉', '💛'];
      const now = performance.now();
      const W = cv.width, H = cv.height;
      const base = Math.min(W, H);
      for (let i = 0; i < 22; i++) {
        const a = Math.random() * Math.PI * 2;
        const dist = base * (0.16 + Math.random() * 0.34);
        sparks.push({
          x: W / 2, y: H / 2,
          vx: Math.cos(a) * dist, vy: Math.sin(a) * dist - base * 0.06,
          e: emojis[i % emojis.length],
          size: Math.round(base * (0.045 + Math.random() * 0.035)),
          start: now, dur: 720 + Math.random() * 260
        });
      }
      if (!sparkRaf) sparkRaf = requestAnimationFrame(render);
    }

    const pushUndo = () => {
      try {
        undo.push({ img: dctx.getImageData(0, 0, drawCv.width, drawCv.height), len: drawnLen });
        if (undo.length > MAX_UNDO) undo.shift();
      } catch (e) {}
    };

    let activeId = null, lastX = 0, lastY = 0;
    const strokeSeg = (x0, y0, x1, y1) => {
      const S = Math.min(cv.width, cv.height);
      dctx.save();
      dctx.strokeStyle = curColor;
      dctx.lineWidth = Math.max(10, S * (fdSizeIdx === 1 ? 0.038 : 0.022));
      dctx.lineCap = 'round';
      dctx.lineJoin = 'round';
      dctx.beginPath();
      dctx.moveTo(x0, y0);
      dctx.lineTo(x1, y1);
      dctx.stroke();
      dctx.restore();
      drawnLen += Math.hypot(x1 - x0, y1 - y0);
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
      const now = performance.now();
      if (now - evalThrottle >= 120) {
        evalThrottle = now;
        recheck(true);
      }
      render();
    });
    const endPtr = e => {
      if (activeId === e.pointerId) {
        activeId = null;
        recheck(true);
        render();
      }
    };
    cv.addEventListener('pointerup', endPtr);
    cv.addEventListener('pointercancel', endPtr);
    cv.addEventListener('lostpointercapture', endPtr);

    wrap.querySelectorAll('.draw-swatch').forEach(b => b.onclick = () => {
      curColor = b.dataset.c;
      syncColors();
      if (sfx && sfx.tap) sfx.tap();
    });
    wrap.querySelectorAll('[data-fbs]').forEach(b => b.onclick = () => {
      fdSizeIdx = +b.dataset.fbs;
      wrap.querySelectorAll('[data-fbs]').forEach(x => x.classList.toggle('on', +x.dataset.fbs === fdSizeIdx));
      if (sfx && sfx.tap) sfx.tap();
    });
    wrap.querySelector('#fdUndo').onclick = () => {
      if (busy || !undo.length) return;
      const prev = undo.pop();
      if (prev.img.width === drawCv.width && prev.img.height === drawCv.height) {
        dctx.putImageData(prev.img, 0, 0);
        drawnLen = prev.len;
        recheck(false);
        render();
      }
      if (sfx && sfx.tap) sfx.tap();
    };
    clearBtn.onclick = () => {
      if (busy) return;
      pushUndo();
      dctx.clearRect(0, 0, drawCv.width, drawCv.height);
      drawnLen = 0;
      clearBtn.classList.remove('pulse-hint');
      hintPulseUntil = 0;
      recheck(false);
      render();
      if (sfx && sfx.tap) sfx.tap();
    };
    wrap.querySelector('#fdSave').onclick = () => {
      render(0, true);
      if (saveDrawing(cv, scene.title, p, store, sfx)) {
        showToast(stage, 'Сохранено в галерею! 🖼️');
      }
      render();
    };
    doneBtn.onclick = async () => {
      if (busy) return;
      const ev = recheck(false);
      if (ev.status === 'empty') {
        triggerHintPulse();
        api.say('Сначала нарисуй немного пальчиком!', { rate: RATE ? RATE.hint : 0.78 });
        return;
      }
      if (ev.status === 'messy') {
        triggerHintPulse();
        flashClear();
        api.bad('Слишком много линий мимо! Нажми 🗑️ и рисуй по пунктиру.', { speak: 'Почти! Попробуй ещё!', rate: RATE ? RATE.hint : 0.78 });
        return;
      }
      if (ev.status === 'incomplete') {
        triggerHintPulse();
        api.bad('Дорисуй ещё по пунктиру!', { speak: 'Почти! Попробуй ещё!', rate: RATE ? RATE.hint : 0.78 });
        return;
      }
      busy = true;
      scenePen += ev.qualityPen;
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
        api.done(0, scenePen);
      }
    };

    const ro = typeof ResizeObserver === 'function' ? new ResizeObserver(() => fitBoard(true)) : null;
    if (ro) ro.observe(board);
    const onWinResize = () => fitBoard(true);
    window.addEventListener('resize', onWinResize);

    api.onHint(() => {
      triggerHintPulse();
      api.say(scene.prompt, { rate: RATE ? RATE.hint : 0.78 });
    });
    fitBoard(false);
    loadScene();
    requestAnimationFrame(() => { if (alive) fitBoard(true); });
    return () => {
      alive = false;
      if (sparkRaf) cancelAnimationFrame(sparkRaf);
      if (clearPulseTimer) clearTimeout(clearPulseTimer);
      if (ro) ro.disconnect();
      window.removeEventListener('resize', onWinResize);
      if (lessonEl) lessonEl.classList.remove('lesson-draw');
    };
  }

  global.KBDrawing = {
    SCENES,
    COLORING_PAGES,
    countDrawings,
    openStudio,
    runFinishDraw
  };
})(window);
