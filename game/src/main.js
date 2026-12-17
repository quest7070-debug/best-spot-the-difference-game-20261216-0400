// ALIBI — The Right Picture Is Lying
// A spot-the-difference detective game. The left panel is the scene as the
// night watchman photographed it. The right panel is the suspect's alibi
// photo, supposedly taken one hour later from the same tripod. It was not.
// Every difference is a lie, and every lie is evidence: click it, log it,
// and break the alibi before the trail goes cold.
//
// Three cases (observatory roof, rainy bookshop, harbour cafe), seven lies
// each. Mouse or touch to accuse, arrow keys + Enter for the magnifier,
// H for a hint (costs score), R to restart the case, N for the next case
// once the alibi is broken. Wrong accusations cost five seconds.
// ?shot=title|play|hint|complete stages a screenshot; &scene=0|1|2 picks
// the case. No network, no assets: every pixel is drawn here.

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const statusEl = document.getElementById('status');
const W = 1280, H = 720;
canvas.width = W; canvas.height = H;

const params = new URLSearchParams(location.search);
const shot = params.get('shot');

// Each lie: normalised centre in the panel, radius, and the evidence line
// that goes into the case log when it is found.
const CASES = [
  {
    name: 'CASE 1 · THE OBSERVATORY ROOF', place: 'Kite Hill Observatory, 23:04',
    sky: ['#101a3d', '#2b3a6e'], hill: '#1d2b4a', roof: '#31457a', wall: '#3d548f',
    accent: '#ffd166', sign: 'OBSERVATORY',
    lies: [
      { x: .845, y: .17, r: .055, log: 'The moon gained a crater — or a thumbprint.' },
      { x: .155, y: .30, r: .05, log: 'A star in the kite constellation is missing.' },
      { x: .50, y: .42, r: .06, log: 'The telescope swung from Venus to the harbour.' },
      { x: .40, y: .69, r: .05, log: 'The third window went dark. Someone left.' },
      { x: .81, y: .62, r: .055, log: 'The cat changed roofs. Cats do not teleport.' },
      { x: .17, y: .80, r: .05, log: 'One lantern of five is out — recently.' },
      { x: .90, y: .82, r: .05, log: 'The weather vane points against the wind.' },
    ],
  },
  {
    name: 'CASE 2 · THE RAINY BOOKSHOP', place: 'Puddle Lane Books, 18:47',
    sky: ['#1c2b3a', '#3d5a6b'], hill: '#24384a', roof: '#5b3a4a', wall: '#7a4a52',
    accent: '#ffb4a2', sign: 'PUDDLE LANE BOOKS',
    lies: [
      { x: .20, y: .22, r: .05, log: 'The clock lost eleven minutes. Convenient.' },
      { x: .50, y: .55, r: .055, log: 'The awning stripe turned from red to teal.' },
      { x: .82, y: .38, r: .05, log: 'A book in the window changed its title.' },
      { x: .36, y: .74, r: .05, log: 'The umbrella by the door is dripping upward.' },
      { x: .66, y: .68, r: .055, log: 'The cat is dry. It has rained for hours.' },
      { x: .13, y: .82, r: .05, log: 'A puddle reflects a moon that is not out.' },
      { x: .90, y: .84, r: .05, log: 'The bicycle bell moved to the other handlebar.' },
    ],
  },
  {
    name: 'CASE 3 · THE HARBOUR CAFE', place: 'Gull & Anchor Cafe, 06:12',
    sky: ['#f2a65a', '#f7d08a'], hill: '#2e5e6b', roof: '#8a4b3a', wall: '#c97b4a',
    accent: '#fff3d6', sign: 'GULL & ANCHOR',
    lies: [
      { x: .16, y: .18, r: .05, log: 'A gull is flying with its shadow ahead of it.' },
      { x: .50, y: .47, r: .055, log: 'The cafe sign lost its ampersand.' },
      { x: .78, y: .28, r: .05, log: 'The lighthouse lamp is lit at breakfast.' },
      { x: .28, y: .72, r: .05, log: 'Three cups became four. A guest was erased.' },
      { x: .72, y: .80, r: .055, log: 'The cat wears a collar it did not own.' },
      { x: .88, y: .74, r: .05, log: 'The boat\'s name reads backwards.' },
      { x: .10, y: .84, r: .05, log: 'The tide left footprints going into the sea.' },
    ],
  },
];

let scene = Math.min(2, Math.max(0, Number(params.get('scene') || 0) | 0));
let found = new Set(), wrong = [], hintAt = -1, hintUntil = 0;
let score = 0, seconds = 0, running = false, over = false, started = false;
let cursor = { x: .5, y: .5, panel: 1 }, lastTick = performance.now(), shake = 0;
let audio = null;

function beep(freq, dur = .09, type = 'sine', gain = .05) {
  try {
    audio = audio || new (window.AudioContext || window.webkitAudioContext)();
    const o = audio.createOscillator(), g = audio.createGain();
    o.type = type; o.frequency.value = freq;
    g.gain.setValueAtTime(gain, audio.currentTime);
    g.gain.exponentialRampToValueAtTime(.0001, audio.currentTime + dur);
    o.connect(g).connect(audio.destination); o.start(); o.stop(audio.currentTime + dur);
  } catch (e) { /* silence is also evidence */ }
}

function reset(next) {
  if (next !== undefined) scene = next;
  found = new Set(); wrong = []; hintAt = -1; seconds = 0;
  over = false; running = true; started = true;
  statusEl.textContent = CASES[scene].name + ': find seven lies.';
}

// ---- drawing -------------------------------------------------------------
function rr(x, y, w, h, r) { ctx.beginPath(); ctx.roundRect(x, y, w, h, r); }
function circle(x, y, r, fill) { ctx.beginPath(); ctx.arc(x, y, r, 0, 7); ctx.fillStyle = fill; ctx.fill(); }
function line(x1, y1, x2, y2, col, w = 2) {
  ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x2, y2);
  ctx.strokeStyle = col; ctx.lineWidth = w; ctx.stroke();
}
function text(s, x, y, size, col, align = 'left', weight = '700', font = 'Georgia, serif') {
  ctx.font = `${weight} ${size}px ${font}`; ctx.fillStyle = col; ctx.textAlign = align;
  ctx.fillText(s, x, y);
}
// Deterministic scatter so both panels agree except where the suspect lied.
function scatter(seed, n) {
  const out = []; let s = seed;
  for (let i = 0; i < n; i++) { s = (s * 1103515245 + 12345) % 2147483648; out.push(s / 2147483648); }
  return out;
}

function drawCat(x, y, s, col, collar) {
  ctx.fillStyle = col;
  ctx.beginPath(); ctx.ellipse(x, y, 26 * s, 15 * s, 0, 0, 7); ctx.fill();
  circle(x + 24 * s, y - 13 * s, 13 * s, col);
  for (const d of [-9, 7]) {
    ctx.beginPath(); ctx.moveTo(x + (24 + d) * s, y - 22 * s);
    ctx.lineTo(x + (28 + d) * s, y - 36 * s); ctx.lineTo(x + (34 + d) * s, y - 20 * s); ctx.fill();
  }
  ctx.strokeStyle = col; ctx.lineWidth = 6 * s; ctx.beginPath();
  ctx.arc(x - 30 * s, y - 8 * s, 16 * s, .4, 2.4); ctx.stroke();
  circle(x + 28 * s, y - 15 * s, 2.4 * s, '#ffd166');
  if (collar) { ctx.strokeStyle = '#e63946'; ctx.lineWidth = 4 * s; ctx.beginPath();
    ctx.arc(x + 22 * s, y - 8 * s, 11 * s, .3, 2.6); ctx.stroke(); }
}

function drawPanel(c, px, py, pw, ph, v) {
  const X = u => px + u * pw, Y = u => py + u * ph;
  ctx.save(); rr(px, py, pw, ph, 10); ctx.clip();
  const g = ctx.createLinearGradient(0, py, 0, py + ph);
  g.addColorStop(0, c.sky[0]); g.addColorStop(1, c.sky[1]);
  ctx.fillStyle = g; ctx.fillRect(px, py, pw, ph);
  const rnd = scatter(1234 + scene * 777, 220);
  if (scene === 2) { // dawn sun + gulls
    circle(X(.86), Y(.16), 34, '#fff3d6'); circle(X(.86), Y(.16), 48, 'rgba(255,243,214,.25)');
    for (let i = 0; i < 7; i++) {
      const gx = X(.08 + rnd[i * 2] * .8), gy = Y(.07 + rnd[i * 2 + 1] * .2);
      ctx.strokeStyle = '#5b3a2e'; ctx.lineWidth = 2.4; ctx.beginPath();
      ctx.arc(gx - 8, gy, 8, 3.4, 5.8); ctx.arc(gx + 8, gy, 8, 3.6, 6); ctx.stroke();
    }
    // lie 0: one gull, shadow ahead of it in the alibi
    const gx = X(c.lies[0].x), gy = Y(c.lies[0].y);
    circle(gx + (v ? 34 : 0), gy + 26, 7, 'rgba(60,40,30,.45)');
    ctx.strokeStyle = '#3a2a22'; ctx.lineWidth = 3.4; ctx.beginPath();
    ctx.arc(gx - 11, gy, 11, 3.4, 5.8); ctx.arc(gx + 11, gy, 11, 3.6, 6); ctx.stroke();
  } else {
    for (let i = 0; i < 90; i++) circle(X(rnd[i * 2]), Y(rnd[i * 2 + 1] * .55), 1.4, 'rgba(255,255,255,.75)');
    // moon (case 1 lie 0: extra crater) / shop clock (case 2 lie 0)
    const mx = X(c.lies[0].x), my = Y(c.lies[0].y);
    if (scene === 0) {
      circle(mx, my, 30, '#f4ead2'); circle(mx - 10, my - 6, 6, '#ddd0ae'); circle(mx + 8, my + 12, 4.5, '#ddd0ae');
      if (v) circle(mx + 13, my - 13, 7, '#cbbd92');
      circle(mx, my, 44, 'rgba(244,234,210,.14)');
    } else {
      circle(mx, my, 27, '#f4ead2'); ctx.strokeStyle = '#2b2118'; ctx.lineWidth = 4;
      ctx.beginPath(); ctx.arc(mx, my, 27, 0, 7); ctx.stroke();
      const mins = v ? 36 : 47;
      line(mx, my, mx + 15 * Math.sin(mins / 60 * 6.28), my - 15 * Math.cos(mins / 60 * 6.28), '#2b2118', 3.4);
      line(mx, my, mx + 10, my - 8, '#2b2118', 4.4);
    }
    if (scene === 1) { // rain
      ctx.strokeStyle = 'rgba(210,230,245,.5)'; ctx.lineWidth = 1.6;
      for (let i = 0; i < 70; i++) { const rx = X(rnd[i * 3]), ry = Y(rnd[i * 3 + 1]); line(rx, ry, rx - 5, ry + 15, 'rgba(210,230,245,.5)', 1.6); }
    }
  }
  // kite constellation (case 1 lie 1) / distant rooftops
  if (scene === 0) {
    const pts = [[.10, .22], [.155, .30], [.21, .24], [.18, .38], [.12, .36]];
    ctx.strokeStyle = 'rgba(255,209,102,.65)'; ctx.lineWidth = 1.6; ctx.beginPath();
    pts.forEach((p, i) => i ? ctx.lineTo(X(p[0]), Y(p[1])) : ctx.moveTo(X(p[0]), Y(p[1])));
    ctx.closePath(); ctx.stroke();
    pts.forEach((p, i) => { if (!(v && i === 1)) circle(X(p[0]), Y(p[1]), 3.6, '#ffd166'); });
  }
  // hills / harbour
  ctx.fillStyle = c.hill; ctx.beginPath(); ctx.moveTo(px, Y(.72));
  for (let i = 0; i <= 10; i++) ctx.lineTo(X(i / 10), Y(.72 - Math.sin(i * 1.7 + scene) * .035));
  ctx.lineTo(px + pw, py + ph); ctx.lineTo(px, py + ph); ctx.fill();
  if (scene === 2) { ctx.fillStyle = 'rgba(255,255,255,.18)';
    for (let i = 0; i < 26; i++) ctx.fillRect(X(rnd[i * 4]), Y(.78 + rnd[i * 4 + 1] * .18), 26, 2.4); }
  // main building
  const bx = X(.24), bw = pw * .52, by = Y(.40), bh = ph * .42;
  ctx.fillStyle = c.wall; rr(bx, by, bw, bh, 6); ctx.fill();
  ctx.fillStyle = c.roof; ctx.beginPath();
  ctx.moveTo(bx - 16, by + 6); ctx.lineTo(bx + bw / 2, by - ph * .13); ctx.lineTo(bx + bw + 16, by + 6); ctx.fill();
  if (scene === 0) { ctx.fillStyle = '#26365e'; ctx.beginPath(); ctx.arc(bx + bw / 2, by - ph * .045, bw * .30, Math.PI, 0); ctx.fill();
    ctx.fillRect(bx + bw / 2 - 4, by - ph * .17, 8, ph * .05); }
  // sign (case 3 lie 1: ampersand gone; case 2 lie 1 is the awning below)
  ctx.fillStyle = 'rgba(10,12,24,.72)'; rr(bx + 26, by + 14, bw - 52, 34, 6); ctx.fill();
  text(v && scene === 2 ? c.sign.replace(' & ', '  ') : c.sign, bx + bw / 2, by + 38, 21, c.accent, 'center');
  // awning stripes (case 2 lie 1: one stripe recoloured)
  for (let i = 0; i < 9; i++) {
    ctx.fillStyle = i % 2 ? '#f4ead2' : (v && scene === 1 && i === 4 ? '#2a9d8f' : '#c1443c');
    ctx.beginPath(); const ax = bx + 12 + i * (bw - 24) / 9;
    ctx.moveTo(ax, by + 58); ctx.lineTo(ax + (bw - 24) / 9, by + 58);
    ctx.lineTo(ax + (bw - 24) / 9 - 5, by + 84); ctx.lineTo(ax + 5, by + 84); ctx.fill();
  }
  // windows; the third is lie 3 in case 1, books in case 2, cups in case 3
  for (let i = 0; i < 4; i++) {
    const wx = bx + 30 + i * (bw - 60) / 4, wy = by + 104;
    const dark = v && scene === 0 && i === 1;
    ctx.fillStyle = dark ? '#141c30' : '#ffe9a8'; rr(wx, wy, 46, 62, 4); ctx.fill();
    ctx.strokeStyle = 'rgba(20,16,10,.55)'; ctx.lineWidth = 3; rr(wx, wy, 46, 62, 4); ctx.stroke();
    line(wx + 23, wy, wx + 23, wy + 62, 'rgba(20,16,10,.45)', 2.4);
    if (scene === 1) for (let b = 0; b < 4; b++) {
      ctx.fillStyle = ['#7a4a52', '#2a6b5e', '#b07d3c', '#3d548f'][b];
      ctx.fillRect(wx + 5 + b * 10, wy + 30, 7, 28);
    }
  }
  // door + step
  ctx.fillStyle = '#241a12'; rr(bx + bw / 2 - 26, by + bh - 92, 52, 92, 5); ctx.fill();
  circle(bx + bw / 2 + 16, by + bh - 46, 4, c.accent);
  // lie 2 prop: telescope / window book / lighthouse
  const lx = X(c.lies[2].x), ly = Y(c.lies[2].y);
  if (scene === 0) {
    ctx.save(); ctx.translate(lx, ly); ctx.rotate(v ? .55 : -.62);
    ctx.fillStyle = '#c9a24b'; rr(-52, -9, 104, 18, 8); ctx.fill();
    ctx.fillStyle = '#8a6a2a'; rr(34, -12, 22, 24, 5); ctx.fill(); ctx.restore();
    line(lx, ly + 8, lx - 26, ly + 58, '#1a2238', 5); line(lx, ly + 8, lx + 26, ly + 58, '#1a2238', 5);
  } else if (scene === 1) {
    ctx.fillStyle = v ? '#2a6b5e' : '#7a2e3a'; rr(lx - 24, ly - 32, 48, 64, 4); ctx.fill();
    text(v ? 'TIDES' : 'STARS', lx, ly + 4, 13, '#f4ead2', 'center', '700', 'Georgia, serif');
  } else {
    ctx.fillStyle = '#f4ead2'; ctx.beginPath();
    ctx.moveTo(lx - 17, ly + 66); ctx.lineTo(lx - 10, ly - 34); ctx.lineTo(lx + 10, ly - 34); ctx.lineTo(lx + 17, ly + 66); ctx.fill();
    ctx.fillStyle = '#c1443c'; ctx.fillRect(lx - 14, ly - 6, 28, 15); ctx.fillRect(lx - 12, ly + 30, 24, 14);
    if (v) { circle(lx, ly - 44, 11, '#ffe9a8'); circle(lx, ly - 44, 26, 'rgba(255,233,168,.35)'); }
    else circle(lx, ly - 44, 10, '#5b6b7a');
  }
  // lie 3 prop for cases 2/3 (umbrella / cups) sits by the door
  const ux = X(c.lies[3].x), uy = Y(c.lies[3].y);
  if (scene === 1) {
    ctx.fillStyle = '#2a6b8f'; ctx.beginPath(); ctx.arc(ux, uy, 34, Math.PI, 0); ctx.fill();
    line(ux, uy, ux, uy + 52, '#1a2238', 4);
    ctx.strokeStyle = 'rgba(190,220,245,.9)'; ctx.lineWidth = 2.4;
    for (let i = -2; i <= 2; i++) { const dx = ux + i * 13;
      if (v) line(dx, uy + 34, dx, uy + 12, 'rgba(190,220,245,.9)', 2.4);
      else line(dx, uy + 4, dx, uy + 26, 'rgba(190,220,245,.9)', 2.4); }
  } else if (scene === 2) {
    ctx.fillStyle = '#6b4630'; rr(ux - 52, uy + 16, 104, 10, 4); ctx.fill();
    line(ux - 40, uy + 26, ux - 40, uy + 58, '#6b4630', 5); line(ux + 40, uy + 26, ux + 40, uy + 58, '#6b4630', 5);
    const cups = v ? 4 : 3;
    for (let i = 0; i < cups; i++) { ctx.fillStyle = '#fff8ea'; rr(ux - 42 + i * 27, uy - 2, 19, 17, 3); ctx.fill();
      ctx.strokeStyle = '#8a6a4a'; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(ux - 21 + i * 27, uy + 6, 6, -1.2, 1.2); ctx.stroke(); }
  }
  // the cat (lie 4): moved, dry, or newly collared
  const cx = X(c.lies[4].x), cy = Y(c.lies[4].y);
  if (scene === 0 && v) { // paw prints where the cat sat
    ctx.fillStyle = 'rgba(244,234,210,.8)';
    for (let i = 0; i < 4; i++) circle(cx - 26 + i * 17, cy + 12 + (i % 2) * 9, 4.5, 'rgba(244,234,210,.8)');
    drawCat(X(.85), Y(.40), .8, '#141c30', false);
  } else {
    drawCat(cx, cy, 1, scene === 2 ? '#3a2a22' : '#141c30', v && scene === 2);
    if (scene === 1 && !v) { ctx.strokeStyle = 'rgba(190,220,245,.85)'; ctx.lineWidth = 2.2;
      for (let i = 0; i < 6; i++) line(cx - 26 + i * 11, cy - 30, cx - 30 + i * 11, cy - 12, 'rgba(190,220,245,.85)', 2.2); }
  }
  // lie 5: lanterns / puddle moon / boat name; lie 6: vane / bicycle / footprints
  const fx = X(c.lies[5].x), fy = Y(c.lies[5].y);
  if (scene === 0) {
    for (let i = 0; i < 5; i++) { const lx2 = fx - 44 + i * 22;
      const out = v && i === 2;
      ctx.fillStyle = out ? '#39445e' : '#ffd166'; rr(lx2 - 6, fy - 12, 12, 20, 4); ctx.fill();
      if (!out) circle(lx2, fy - 2, 17, 'rgba(255,209,102,.20)'); }
    line(fx - 58, fy - 26, fx + 58, fy - 26, 'rgba(244,234,210,.6)', 2);
  } else if (scene === 1) {
    ctx.fillStyle = 'rgba(160,195,225,.55)'; ctx.beginPath(); ctx.ellipse(fx, fy, 52, 15, 0, 0, 7); ctx.fill();
    if (v) circle(fx + 16, fy - 2, 9, 'rgba(244,234,210,.95)');
  } else {
    ctx.fillStyle = '#7a3a2e'; ctx.beginPath();
    ctx.moveTo(fx - 58, fy); ctx.lineTo(fx + 58, fy); ctx.lineTo(fx + 38, fy + 26); ctx.lineTo(fx - 38, fy + 26); ctx.fill();
    text(v ? 'HTUA' : 'AUTH', fx, fy + 18, 15, '#fff3d6', 'center');
    line(fx, fy, fx, fy - 62, '#4a3226', 4);
    ctx.fillStyle = '#fff8ea'; ctx.beginPath(); ctx.moveTo(fx + 3, fy - 60); ctx.lineTo(fx + 3, fy - 6); ctx.lineTo(fx + 40, fy - 6); ctx.fill();
  }
  const vx = X(c.lies[6].x), vy = Y(c.lies[6].y);
  if (scene === 0) {
    line(vx, vy + 30, vx, vy - 26, '#d8c9a0', 3.4);
    const d = v ? -1 : 1;
    line(vx - 30 * d, vy - 20, vx + 30 * d, vy - 20, '#d8c9a0', 3.4);
    ctx.fillStyle = '#ffd166'; ctx.beginPath();
    ctx.moveTo(vx + 42 * d, vy - 20); ctx.lineTo(vx + 26 * d, vy - 29); ctx.lineTo(vx + 26 * d, vy - 11); ctx.fill();
    circle(vx - 32 * d, vy - 20, 7, '#d8c9a0');
  } else if (scene === 1) {
    ctx.strokeStyle = '#d8dee8'; ctx.lineWidth = 3.4;
    for (const dx of [-30, 30]) { ctx.beginPath(); ctx.arc(vx + dx, vy + 22, 19, 0, 7); ctx.stroke(); }
    line(vx - 30, vy + 22, vx - 4, vy - 12, '#d8dee8', 3.4); line(vx - 4, vy - 12, vx + 24, vy - 14, '#d8dee8', 3.4);
    line(vx + 24, vy - 14, vx + 30, vy + 22, '#d8dee8', 3.4); line(vx - 4, vy - 12, vx + 6, vy + 22, '#d8dee8', 3.4);
    circle(vx + (v ? 30 : 18), vy - 20, 6, '#ffd166');
  } else {
    ctx.fillStyle = 'rgba(90,60,40,.75)';
    for (let i = 0; i < 5; i++) { const s = v ? 1 : -1;
      ctx.save(); ctx.translate(vx + s * i * 15, vy + (i % 2) * 13); ctx.rotate(s * 1.35);
      ctx.beginPath(); ctx.ellipse(0, 0, 5, 10, 0, 0, 7); ctx.fill(); ctx.restore(); }
  }
  // foreground trees / posts for depth
  for (const tx of [.045, .955]) {
    ctx.fillStyle = scene === 2 ? '#4a5e46' : '#101a30';
    ctx.beginPath(); ctx.moveTo(X(tx), Y(.98)); ctx.lineTo(X(tx) - 24, Y(.62)); ctx.lineTo(X(tx) + 24, Y(.62)); ctx.fill();
    ctx.beginPath(); ctx.moveTo(X(tx), Y(.80)); ctx.lineTo(X(tx) - 32, Y(.44)); ctx.lineTo(X(tx) + 32, Y(.44)); ctx.fill();
  }
  ctx.restore();
  ctx.strokeStyle = 'rgba(244,234,210,.5)'; ctx.lineWidth = 2; rr(px, py, pw, ph, 10); ctx.stroke();
}

const PANELS = [{ x: 36, y: 124, w: 590, h: 452 }, { x: 654, y: 124, w: 590, h: 452 }];
function fmt(s) { return Math.floor(s / 60) + ':' + String(Math.floor(s % 60)).padStart(2, '0'); }

function draw() {
  const c = CASES[scene];
  ctx.fillStyle = '#0b0e1a'; ctx.fillRect(0, 0, W, H);
  ctx.save();
  if (shake > 0) ctx.translate((Math.random() - .5) * shake, (Math.random() - .5) * shake);
  // header: case file strip
  ctx.fillStyle = '#141a30'; ctx.fillRect(0, 0, W, 104);
  ctx.fillStyle = '#e63946'; ctx.fillRect(0, 100, W, 4);
  text('ALIBI', 36, 52, 44, '#f4ead2', 'left', '800');
  text('the right picture is lying', 196, 50, 19, '#ffd166', 'left', '400', 'Georgia, serif');
  text(c.name, 36, 86, 19, '#aebadd');
  text(c.place, 505, 86, 17, '#7e8cb3', 'left', '400');
  const remain = c.lies.length - found.size;
  ctx.fillStyle = remain ? '#e63946' : '#2a9d8f'; rr(880, 20, 196, 62, 10); ctx.fill();
  text(remain + ' LIE' + (remain === 1 ? '' : 'S') + ' REMAIN', 978, 60, 25, '#ffffff', 'center', '800', 'Arial, sans-serif');
  text('TIME ' + fmt(seconds), 1104, 44, 20, '#f4ead2', 'left', '700', 'Arial, sans-serif');
  text('SCORE ' + score, 1104, 74, 20, '#ffd166', 'left', '700', 'Arial, sans-serif');
  // panels with evidence captions
  text('EXHIBIT A — THE SCENE', PANELS[0].x + 4, 118, 16, '#aebadd', 'left', '700', 'Arial, sans-serif');
  text('EXHIBIT B — THE ALIBI PHOTO', PANELS[1].x + 4, 118, 16, '#ffb4a2', 'left', '700', 'Arial, sans-serif');
  drawPanel(c, PANELS[0].x, PANELS[0].y, PANELS[0].w, PANELS[0].h, 0);
  drawPanel(c, PANELS[1].x, PANELS[1].y, PANELS[1].w, PANELS[1].h, 1);
  // found rings + numbers on both exhibits, wrong marks, hint pulse
  for (const p of PANELS) {
    c.lies.forEach((lie, i) => {
      const x = p.x + lie.x * p.w, y = p.y + lie.y * p.h;
      if (found.has(i)) {
        ctx.strokeStyle = '#2ee6a8'; ctx.lineWidth = 4;
        ctx.beginPath(); ctx.arc(x, y, lie.r * p.w, 0, 7); ctx.stroke();
        circle(x + lie.r * p.w * .72, y - lie.r * p.w * .72, 13, '#2ee6a8');
        text(String(i + 1), x + lie.r * p.w * .72, y - lie.r * p.w * .72 + 6, 16, '#06251b', 'center', '800', 'Arial, sans-serif');
      } else if (i === hintAt && performance.now() < hintUntil) {
        const pulse = 1 + Math.sin(performance.now() / 140) * .18;
        ctx.strokeStyle = '#ffd166'; ctx.lineWidth = 3.4; ctx.setLineDash([8, 7]);
        ctx.beginPath(); ctx.arc(x, y, lie.r * p.w * 1.5 * pulse, 0, 7); ctx.stroke(); ctx.setLineDash([]);
      }
    });
    for (const w of wrong) if (w.panel === PANELS.indexOf(p)) {
      const x = p.x + w.x * p.w, y = p.y + w.y * p.h;
      line(x - 11, y - 11, x + 11, y + 11, '#e63946', 4.4); line(x + 11, y - 11, x - 11, y + 11, '#e63946', 4.4);
    }
  }
  // magnifier cursor (keyboard)
  const cp = PANELS[cursor.panel];
  ctx.strokeStyle = 'rgba(255,209,102,.9)'; ctx.lineWidth = 2.6;
  ctx.beginPath(); ctx.arc(cp.x + cursor.x * cp.w, cp.y + cursor.y * cp.h, 21, 0, 7); ctx.stroke();
  line(cp.x + cursor.x * cp.w + 15, cp.y + cursor.y * cp.h + 15,
       cp.x + cursor.x * cp.w + 30, cp.y + cursor.y * cp.h + 30, 'rgba(255,209,102,.9)', 5);
  // case log footer
  ctx.fillStyle = '#141a30'; ctx.fillRect(0, 592, W, H - 592);
  text('CASE LOG', 36, 622, 16, '#ffd166', 'left', '800', 'Arial, sans-serif');
  const logs = [...found].sort((a, b) => a - b).map(i => (i + 1) + '. ' + c.lies[i].log);
  if (!logs.length) text('No lies logged yet. The suspect is smiling. Click a difference in either exhibit.',
    150, 622, 18, '#aebadd', 'left', '400');
  logs.slice(-3).forEach((s, i) => text(s, 150, 622 + i * 27, 18, '#e8e2d0', 'left', '400'));
  text('H hint · R restart · arrows + Enter magnifier', 1244, 622, 15, '#7e8cb3', 'right', '400', 'Arial, sans-serif');
  if (over) {
    ctx.fillStyle = 'rgba(6,8,18,.78)'; ctx.fillRect(0, 104, W, 488);
    text('ALIBI BROKEN', W / 2, 300, 72, '#2ee6a8', 'center', '800');
    text('Seven lies, one suspect, nowhere left to stand.', W / 2, 348, 24, '#f4ead2', 'center', '400');
    text('Time ' + fmt(seconds) + '   ·   Score ' + score, W / 2, 396, 26, '#ffd166', 'center', '700', 'Arial, sans-serif');
    text(scene < 2 ? 'Press N for the next case' : 'All three cases closed. Press R to reopen this one.',
      W / 2, 448, 21, '#aebadd', 'center', '400', 'Arial, sans-serif');
  }
  if (!started) {
    ctx.fillStyle = 'rgba(6,8,18,.72)'; ctx.fillRect(0, 104, W, 488);
    text('THE RIGHT PICTURE IS LYING', W / 2, 282, 54, '#f4ead2', 'center', '800');
    text('Exhibit B was supposedly taken one hour after Exhibit A, from the same tripod.', W / 2, 330, 22, '#e8e2d0', 'center', '400');
    text('It was not. Find the seven lies and break the alibi.', W / 2, 364, 22, '#e8e2d0', 'center', '400');
    ctx.fillStyle = '#e63946'; rr(W / 2 - 150, 404, 300, 58, 12); ctx.fill();
    text('OPEN THE CASE FILE', W / 2, 442, 23, '#ffffff', 'center', '800', 'Arial, sans-serif');
  }
  ctx.restore();
}

function accuse(panel, u, v) {
  if (!started) { reset(scene); return; }
  if (over) return;
  const c = CASES[scene];
  let best = -1, bestD = 1e9;
  c.lies.forEach((lie, i) => {
    const d = Math.hypot((u - lie.x) * 1.31, v - lie.y);
    if (d < bestD) { bestD = d; best = i; }
  });
  if (best >= 0 && bestD < c.lies[best].r * 1.25 && !found.has(best)) {
    found.add(best); score += 100; beep(660 + found.size * 70, .12, 'triangle', .06);
    statusEl.textContent = 'Lie found: ' + c.lies[best].log;
    if (found.size === c.lies.length) {
      over = true; running = false; score += Math.max(0, 300 - Math.floor(seconds) * 2);
      beep(880, .3, 'triangle', .07); setTimeout(() => beep(1174, .4, 'triangle', .07), 160);
      statusEl.textContent = 'Alibi broken in ' + fmt(seconds) + '.';
    }
  } else if (best >= 0 && found.has(best) && bestD < c.lies[best].r * 1.25) {
    beep(440, .07, 'sine', .03);
  } else {
    wrong.push({ panel, x: u, y: v }); seconds += 5; score = Math.max(0, score - 25);
    shake = 7; beep(150, .16, 'sawtooth', .045);
    statusEl.textContent = 'Not a lie. Five seconds lost.';
  }
}

function toPanel(e) {
  const r = canvas.getBoundingClientRect();
  const x = (e.clientX - r.left) / r.width * W, y = (e.clientY - r.top) / r.height * H;
  for (let i = 0; i < 2; i++) { const p = PANELS[i];
    if (x >= p.x && x <= p.x + p.w && y >= p.y && y <= p.y + p.h)
      return { panel: i, u: (x - p.x) / p.w, v: (y - p.y) / p.h }; }
  return null;
}
canvas.addEventListener('pointerdown', e => {
  const hit = toPanel(e);
  if (!started) { reset(scene); return; }
  if (hit) { cursor = { x: hit.u, y: hit.v, panel: hit.panel }; accuse(hit.panel, hit.u, hit.v); }
});
addEventListener('keydown', e => {
  const k = e.key.toLowerCase();
  if (!started && (k === 'enter' || k === ' ')) { reset(scene); return; }
  if (k === 'r') reset(scene);
  else if (k === 'n' && over && scene < 2) reset(scene + 1);
  else if (k === 'h' && started && !over) {
    const left = CASES[scene].lies.map((_, i) => i).filter(i => !found.has(i));
    if (left.length) { hintAt = left[0]; hintUntil = performance.now() + 2600; score = Math.max(0, score - 40); beep(990, .1, 'sine', .04); }
  }
  else if (k === 'tab') { cursor.panel = 1 - cursor.panel; e.preventDefault(); }
  else if (k.startsWith('arrow')) {
    const d = .035;
    if (k === 'arrowleft') cursor.x = Math.max(0, cursor.x - d);
    if (k === 'arrowright') cursor.x = Math.min(1, cursor.x + d);
    if (k === 'arrowup') cursor.y = Math.max(0, cursor.y - d);
    if (k === 'arrowdown') cursor.y = Math.min(1, cursor.y + d);
    e.preventDefault();
  }
  else if (k === 'enter') accuse(cursor.panel, cursor.x, cursor.y);
});

// staged screenshots: real game state, pre-accused lies
if (shot) {
  started = true; running = false;
  if (shot === 'title') { started = false; }
  if (shot === 'play') { [0, 2, 4].forEach(i => found.add(i)); score = 300; seconds = 74; }
  if (shot === 'hint') { [1, 3].forEach(i => found.add(i)); score = 160; seconds = 121; hintAt = 5; hintUntil = performance.now() + 1e9; }
  if (shot === 'complete') { CASES[scene].lies.forEach((_, i) => found.add(i)); score = 940; seconds = 168; over = true; }
}
function frame(now) {
  const dt = Math.min(.1, (now - lastTick) / 1000); lastTick = now;
  if (running && !over && !shot) seconds += dt;
  if (shake > 0) shake = Math.max(0, shake - dt * 26);
  draw();
  requestAnimationFrame(frame);
}
draw();
requestAnimationFrame(frame);
