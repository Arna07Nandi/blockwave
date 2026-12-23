(() => {
  'use strict';

  const canvas = document.getElementById('game');
  const ctx = canvas.getContext('2d');
  const scoreEl = document.getElementById('score');
  const bestEl = document.getElementById('best');
  const comboEl = document.getElementById('combo');

  const ROWS = 8;
  const COLS = 8;

  const COLORS = [
    ['#2dd4bf', '#0f766e'],
    ['#818cf8', '#4338ca'],
    ['#fb7185', '#be123c'],
    ['#fbbf24', '#b45309'],
    ['#34d399', '#047857'],
    ['#38bdf8', '#0369a1'],
    ['#a78bfa', '#6d28d9']
  ];

  const SHAPES = [
    [[1]],
    [[1, 1]],
    [[1], [1]],
    [[1, 1, 1]],
    [[1], [1], [1]],
    [[1, 1, 1, 1]],
    [[1], [1], [1], [1]],
    [[1, 1], [1, 1]],
    [[1, 1, 1], [1, 1, 1], [1, 1, 1]],
    [[1, 0], [1, 1]],
    [[0, 1], [1, 1]],
    [[1, 1], [1, 0]],
    [[1, 1], [0, 1]],
    [[1, 0], [1, 0], [1, 1]],
    [[0, 1], [0, 1], [1, 1]],
    [[1, 1], [1, 0], [1, 0]],
    [[1, 1], [0, 1], [0, 1]],
    [[1, 1, 1], [1, 0, 0]],
    [[1, 1, 1], [0, 0, 1]],
    [[1, 0, 0], [1, 1, 1]],
    [[0, 0, 1], [1, 1, 1]],
    [[1, 1, 1], [0, 1, 0]],
    [[0, 1, 0], [1, 1, 1]],
    [[1, 0], [1, 1], [0, 1]],
    [[0, 1], [1, 1], [1, 0]],
    [[1, 1, 1], [1, 0, 1]],
    [[1, 0, 1], [1, 1, 1]],
    [[1, 1, 0], [0, 1, 1]],
    [[0, 1, 1], [1, 1, 0]]
  ];

  let board = [];
  let pieces = [null, null, null];
  let score = 0;
  let best = Number(localStorage.getItem('blockwave_best') || 0);
  let gameOver = false;
  let drag = null;
  let particles = [];
  let flashes = [];
  let shake = 0;
  let revivesLeft = 1;
  let adOpen = false;
  let overButtons = null;
  let combo = 0;
  let comboTimer = 0;
  let bestCombo = Number(localStorage.getItem('blockwave_bestcombo') || 0);

  let W = 0, H = 0, cell = 0, boardX = 0, boardY = 0, boardSize = 0;
  let trayY = 0, trayH = 0, trayCell = 0, slotW = 0;
  let lastT = 0;

  const Sound = (() => {
    let ac = null;
    let on = true;
    try { on = localStorage.getItem('blockwave_sound') !== 'off'; } catch (_) {}

    function ctx() {
      if (!ac) {
        const AC = window.AudioContext || window.webkitAudioContext;
        if (!AC) return null;
        ac = new AC();
      }
      if (ac.state === 'suspended') ac.resume();
      return ac;
    }

    function tone(freq, dur, opt) {
      if (!on) return;
      const a = ctx();
      if (!a) return;
      opt = opt || {};
      const t0 = a.currentTime + (opt.delay || 0);
      const osc = a.createOscillator();
      const gain = a.createGain();
      osc.type = opt.type || 'triangle';
      osc.frequency.setValueAtTime(freq, t0);
      if (opt.to) osc.frequency.exponentialRampToValueAtTime(opt.to, t0 + dur);
      const vol = opt.vol == null ? 0.1 : opt.vol;
      gain.gain.setValueAtTime(0.0001, t0);
      gain.gain.exponentialRampToValueAtTime(vol, t0 + 0.012);
      gain.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
      osc.connect(gain);
      gain.connect(a.destination);
      osc.start(t0);
      osc.stop(t0 + dur + 0.03);
    }

    return {
      unlock() { ctx(); },
      isOn() { return on; },
      toggle() {
        on = !on;
        try { localStorage.setItem('blockwave_sound', on ? 'on' : 'off'); } catch (_) {}
        if (on) tone(520, 0.1, { to: 700, vol: 0.08 });
        return on;
      },
      place() {
        tone(420, 0.08, { to: 560, vol: 0.07 });
      },
      clear(lines) {
        const notes = [392, 523.25, 659.25, 783.99];
        const n = Math.min(notes.length, lines + 1);
        for (let i = 0; i < n; i++) {
          tone(notes[i], 0.14, { vol: 0.07, delay: i * 0.05 });
        }
      },
      gameOver() {
        tone(330, 0.22, { to: 250, type: 'sawtooth', vol: 0.06 });
        tone(220, 0.45, { to: 110, type: 'sawtooth', vol: 0.06, delay: 0.2 });
      }
    };
  })();

  function showRewardedAd(done) {
    const custom = window.BlockwaveAds;
    if (custom && typeof custom.show === 'function') {
      custom.show(done);
      return;
    }
    const el = document.getElementById('ad');
    const countEl = document.getElementById('ad-count');
    if (!el || !countEl) { done(true); return; }
    let left = 3;
    adOpen = true;
    el.hidden = false;
    countEl.textContent = String(left);
    const timer = setInterval(() => {
      left -= 1;
      if (left <= 0) {
        clearInterval(timer);
        el.hidden = true;
        adOpen = false;
        done(true);
        return;
      }
      countEl.textContent = String(left);
    }, 1000);
  }

  function requestRevive() {
    if (revivesLeft <= 0 || adOpen) return;
    showRewardedAd((ok) => {
      if (!ok || revivesLeft <= 0) return;
      revive();
    });
  }

  function revive() {
    revivesLeft -= 1;
    for (let r = ROWS - 3; r < ROWS; r++) {
      for (let c = 0; c < COLS; c++) board[r][c] = -1;
    }
    shake = 10;
    drag = null;
    lockScroll(false);
    gameOver = false;
    overButtons = null;
    refill();
    if (!pieces.some(fitsAnywhere)) {
      newBoard();
      refill();
    }
  }

  function newBoard() {
    board = [];
    for (let r = 0; r < ROWS; r++) board.push(new Array(COLS).fill(-1));
  }

  function randPiece() {
    const shape = SHAPES[(Math.random() * SHAPES.length) | 0];
    const color = (Math.random() * COLORS.length) | 0;
    return { shape, color, born: performance.now() };
  }

  function fitsAnywhere(p) {
    const h = p.shape.length;
    const w = p.shape[0].length;
    for (let r = 0; r <= ROWS - h; r++) {
      for (let c = 0; c <= COLS - w; c++) {
        if (canPlace(p.shape, r, c)) return true;
      }
    }
    return false;
  }

  function refill() {
    let tries = 0;
    do {
      pieces = [randPiece(), randPiece(), randPiece()];
      tries++;
    } while (!pieces.some(fitsAnywhere) && tries < 60);
  }

  function reset() {
    newBoard();
    score = 0;
    gameOver = false;
    drag = null;
    lockScroll(false);
    particles = [];
    flashes = [];
    shake = 0;
    revivesLeft = 1;
    overButtons = null;
    combo = 0;
    comboTimer = 0;
    scoreEl.textContent = '0';
    bestEl.textContent = String(best);
    refill();
  }

  function viewportH() {
    const vv = window.visualViewport;
    return Math.round((vv && vv.height) || window.innerHeight);
  }

  function heightFor(w) {
    const c = Math.floor(w / COLS);
    const tc = Math.max(12, Math.floor(c * 0.5));
    return c * COLS + 20 + tc * 4 + 10;
  }

  function layout() {
    const hud = document.querySelector('.hud');
    const hint = document.querySelector('.hint');
    const hudH = hud ? hud.offsetHeight : 44;
    const hintH = hint ? hint.offsetHeight : 0;
    const chrome = hudH + hintH + 14 + 18 + 24 + 2;
    const maxW = Math.min(window.innerWidth - 24, 460);
    const availH = Math.max(200, viewportH() - chrome);

    let w = maxW;
    for (let i = 0; i < 4 && heightFor(w) > availH; i++) {
      w = Math.floor(w * (availH / heightFor(w)));
    }
    w = Math.max(180, w);

    W = Math.floor(w);
    cell = Math.floor(W / COLS);
    boardSize = cell * COLS;
    boardX = Math.floor((W - boardSize) / 2);
    boardY = 0;

    trayCell = Math.max(12, Math.floor(cell * 0.5));
    trayH = trayCell * 4 + 10;
    trayY = boardSize + 20;
    H = trayY + trayH;
    slotW = W / 3;

    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.style.width = W + 'px';
    canvas.style.height = H + 'px';
    canvas.width = Math.round(W * dpr);
    canvas.height = Math.round(H * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  function pieceRect(i) {
    const p = pieces[i];
    if (!p) return null;
    const w = p.shape[0].length;
    const h = p.shape.length;
    const pw = w * trayCell;
    const ph = h * trayCell;
    const cx = slotW * i + slotW / 2;
    const cy = trayY + trayH / 2;
    return { x: cx - pw / 2, y: cy - ph / 2, w: pw, h: ph };
  }

  function canPlace(shape, row, col) {
    for (let y = 0; y < shape.length; y++) {
      for (let x = 0; x < shape[y].length; x++) {
        if (!shape[y][x]) continue;
        const r = row + y;
        const c = col + x;
        if (r < 0 || r >= ROWS || c < 0 || c >= COLS) return false;
        if (board[r][c] !== -1) return false;
      }
    }
    return true;
  }

  function dragTarget() {
    if (!drag) return null;
    const shape = drag.piece.shape;
    const col = Math.round((drag.x - drag.offX - boardX) / cell);
    const row = Math.round((drag.y - drag.offY - drag.lift - boardY) / cell);
    return { shape, color: drag.piece.color, row, col, valid: canPlace(shape, row, col) };
  }

  function buzz(pattern) {
    if (!navigator.vibrate) return;
    try { navigator.vibrate(pattern); } catch (_) {}
  }

  function lockScroll(on) {
    document.body.classList.toggle('dragging', on);
  }

  document.addEventListener('touchmove', (e) => {
    if (drag || document.body.classList.contains('dragging')) e.preventDefault();
  }, { passive: false });

  function toLocal(e) {
    const r = canvas.getBoundingClientRect();
    return { x: e.clientX - r.left, y: e.clientY - r.top };
  }

  function hit(p, r) {
    return p.x >= r.x && p.x <= r.x + r.w && p.y >= r.y && p.y <= r.y + r.h;
  }

  canvas.addEventListener('pointerdown', (e) => {
    e.preventDefault();
    Sound.unlock();
    if (adOpen) return;
    const p = toLocal(e);

    if (gameOver) {
      const b = overButtons;
      if (b && b.revive && hit(p, b.revive)) requestRevive();
      else if (b && b.restart && hit(p, b.restart)) reset();
      return;
    }

    for (let i = 0; i < 3; i++) {
      const pr = pieceRect(i);
      if (!pr) continue;
      if (p.x < pr.x - 12 || p.x > pr.x + pr.w + 12) continue;
      if (p.y < pr.y - 14 || p.y > pr.y + pr.h + 14) continue;

      const piece = pieces[i];
      const cols = piece.shape[0].length;
      const rows = piece.shape.length;
      drag = {
        index: i,
        piece,
        offX: ((p.x - pr.x) / pr.w) * cols * cell,
        offY: ((p.y - pr.y) / pr.h) * rows * cell,
        lift: e.pointerType === 'touch' ? cell * 1.1 : 0,
        x: p.x,
        y: p.y
      };
      lockScroll(true);
      try { canvas.setPointerCapture(e.pointerId); } catch (_) {}
      return;
    }
  });

  canvas.addEventListener('pointermove', (e) => {
    if (!drag) return;
    e.preventDefault();
    const p = toLocal(e);
    drag.x = p.x;
    drag.y = p.y;
  });

  function drop() {
    if (!drag) return;
    const t = dragTarget();
    if (t && t.valid) {
      place(t);
    } else {
      drag = null;
    }
    lockScroll(false);
  }

  canvas.addEventListener('pointerup', (e) => {
    e.preventDefault();
    drop();
  });

  canvas.addEventListener('pointercancel', () => {
    drag = null;
    lockScroll(false);
  });

  function place(t) {
    const shape = t.shape;
    let placed = 0;

    for (let y = 0; y < shape.length; y++) {
      for (let x = 0; x < shape[y].length; x++) {
        if (!shape[y][x]) continue;
        const r = t.row + y;
        const c = t.col + x;
        board[r][c] = t.color;
        placed++;
        burst(cellX(c) + cell / 2, cellY(r) + cell / 2, t.color, 3);
      }
    }

    score += placed;
    pieces[drag.index] = null;
    drag = null;
    Sound.place();
    buzz(8);

    const lines = clearLines();
    if (lines > 0) {
      combo += 1;
      comboTimer = 2200;
      const mult = Math.min(4, 1 + (combo - 1) * 0.5);
      score += Math.round(lines * lines * 100 * mult);
      shake = Math.min(16, 5 + lines * 4);
      Sound.clear(lines);
      buzz(lines > 1 ? [12, 30, 20] : 14);
      showCombo(combo, mult);
      if (combo > bestCombo) {
        bestCombo = combo;
        try { localStorage.setItem('blockwave_bestcombo', String(bestCombo)); } catch (_) {}
      }
    } else {
      combo = 0;
      comboTimer = 0;
      hideCombo();
    }

    if (score > best) {
      best = score;
      try { localStorage.setItem('blockwave_best', String(best)); } catch (_) {}
    }
    bestEl.textContent = String(best);
    scoreEl.textContent = String(score);
    bump(scoreEl);

    if (pieces.every((p) => p === null)) refill();

    if (!pieces.some((p) => p !== null && fitsAnywhere(p))) {
      gameOver = true;
      drag = null;
      Sound.gameOver();
    }
  }

  function clearLines() {
    const rows = [];
    const cols = [];

    for (let r = 0; r < ROWS; r++) {
      let full = true;
      for (let c = 0; c < COLS; c++) if (board[r][c] === -1) { full = false; break; }
      if (full) rows.push(r);
    }

    for (let c = 0; c < COLS; c++) {
      let full = true;
      for (let r = 0; r < ROWS; r++) if (board[r][c] === -1) { full = false; break; }
      if (full) cols.push(c);
    }

    const lines = rows.length + cols.length;
    if (!lines) return 0;

    const seen = new Set();

    for (const r of rows) {
      for (let c = 0; c < COLS; c++) {
        const key = r + ',' + c;
        if (seen.has(key)) continue;
        seen.add(key);
        removed(r, c);
      }
    }
    for (const c of cols) {
      for (let r = 0; r < ROWS; r++) {
        const key = r + ',' + c;
        if (seen.has(key)) continue;
        seen.add(key);
        removed(r, c);
      }
    }
    return lines;
  }

  function removed(r, c) {
    const color = board[r][c];
    if (color === -1) return;
    board[r][c] = -1;
    flashes.push({ r, c, t: 0, color });
    for (let i = 0; i < 5; i++) {
      burst(cellX(c) + cell / 2, cellY(r) + cell / 2, color, 1);
    }
  }

  function burst(x, y, color, count) {
    for (let i = 0; i < count; i++) {
      const a = Math.random() * Math.PI * 2;
      const speed = 0.05 + Math.random() * 0.18;
      particles.push({
        x, y,
        vx: Math.cos(a) * speed,
        vy: Math.sin(a) * speed - 0.05,
        life: 0,
        max: 420 + Math.random() * 320,
        size: 2 + Math.random() * 3.5,
        color: COLORS[color][0]
      });
    }
  }

  function bump(el) {
    el.classList.remove('bump');
    void el.offsetWidth;
    el.classList.add('bump');
  }

  function showCombo(n, mult) {
    if (!comboEl) return;
    comboEl.textContent = n > 1 ? (n + 'x COMBO  x' + mult.toFixed(1)) : '';
    if (n > 1) {
      comboEl.classList.remove('show');
      void comboEl.offsetWidth;
      comboEl.classList.add('show');
    } else {
      comboEl.classList.remove('show');
    }
  }

  function hideCombo() {
    if (!comboEl) return;
    comboEl.classList.remove('show');
  }

  function cellX(c) { return boardX + c * cell; }
  function cellY(r) { return boardY + r * cell; }

  function roundRect(x, y, w, h, r) {
    r = Math.min(r, w / 2, h / 2);
    ctx.beginPath();
    if (typeof ctx.roundRect === 'function') {
      ctx.roundRect(x, y, w, h, r);
      return;
    }
    ctx.moveTo(x + r, y);
    ctx.arcTo(x + w, y, x + w, y + h, r);
    ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r);
    ctx.arcTo(x, y, x + w, y, r);
    ctx.closePath();
  }

  function drawBlock(x, y, size, colorIndex, alpha, scale) {
    alpha = alpha === undefined ? 1 : alpha;
    scale = scale === undefined ? 1 : scale;

    const pair = COLORS[colorIndex];
    const gap = size * 0.055;
    const s = (size - gap * 2) * scale;
    if (s <= 0) return;
    const bx = x + size / 2 - s / 2;
    const by = y + size / 2 - s / 2;

    const g = ctx.createLinearGradient(bx, by, bx, by + s);
    g.addColorStop(0, pair[0]);
    g.addColorStop(1, pair[1]);

    ctx.globalAlpha = alpha;
    roundRect(bx, by, s, s, s * 0.26);
    ctx.fillStyle = g;
    ctx.fill();

    ctx.globalAlpha = alpha * 0.32;
    roundRect(bx + s * 0.14, by + s * 0.12, s * 0.72, s * 0.22, s * 0.1);
    ctx.fillStyle = '#ffffff';
    ctx.fill();

    ctx.globalAlpha = alpha * 0.35;
    roundRect(bx + s * 0.06, by + s * 0.78, s * 0.88, s * 0.16, s * 0.08);
    ctx.fillStyle = '#000000';
    ctx.fill();

    ctx.globalAlpha = 1;
  }

  function drawEmpty(x, y, size) {
    const gap = size * 0.055;
    const s = size - gap * 2;
    roundRect(x + gap, y + gap, s, s, s * 0.26);
    ctx.fillStyle = 'rgba(255,255,255,0.05)';
    ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,0.045)';
    ctx.lineWidth = 1;
    ctx.stroke();
  }

  function drawBoard() {
    for (let r = 0; r < ROWS; r++) {
      for (let c = 0; c < COLS; c++) {
        const x = cellX(c);
        const y = cellY(r);
        if (board[r][c] === -1) drawEmpty(x, y, cell);
        else drawBlock(x, y, cell, board[r][c]);
      }
    }
  }

  function drawNearMiss() {
    ctx.globalAlpha = 0.16;
    ctx.fillStyle = '#f59e0b';
    for (let r = 0; r < ROWS; r++) {
      let empty = 0;
      for (let c = 0; c < COLS; c++) if (board[r][c] === -1) empty++;
      if (empty === 1) {
        roundRect(cellX(0), cellY(r) + cell * 0.04, boardSize, cell * 0.92, cell * 0.18);
        ctx.fill();
      }
    }
    for (let c = 0; c < COLS; c++) {
      let empty = 0;
      for (let r = 0; r < ROWS; r++) if (board[r][c] === -1) empty++;
      if (empty === 1) {
        roundRect(cellX(c) + cell * 0.04, cellY(0), cell * 0.92, boardSize, cell * 0.18);
        ctx.fill();
      }
    }
    ctx.globalAlpha = 1;
  }

  function drawGhost() {
    const t = dragTarget();
    if (!t || !t.valid) return;

    const shape = t.shape;

    ctx.globalAlpha = 0.09;
    ctx.fillStyle = '#ffffff';
    for (let r = 0; r < ROWS; r++) {
      let full = true;
      for (let c = 0; c < COLS; c++) {
        const gy = r - t.row;
        const gx = c - t.col;
        const ghost = gy >= 0 && gy < shape.length && gx >= 0 && gx < shape[0].length && shape[gy][gx] === 1;
        if (board[r][c] === -1 && !ghost) { full = false; break; }
      }
      if (full) {
        roundRect(cellX(0), cellY(r) + cell * 0.03, boardSize, cell * 0.94, cell * 0.2);
        ctx.fill();
      }
    }
    for (let c = 0; c < COLS; c++) {
      let full = true;
      for (let r = 0; r < ROWS; r++) {
        const gy = r - t.row;
        const gx = c - t.col;
        const ghost = gy >= 0 && gy < shape.length && gx >= 0 && gx < shape[0].length && shape[gy][gx] === 1;
        if (board[r][c] === -1 && !ghost) { full = false; break; }
      }
      if (full) {
        roundRect(cellX(c) + cell * 0.03, cellY(0), cell * 0.94, boardSize, cell * 0.2);
        ctx.fill();
      }
    }
    ctx.globalAlpha = 1;

    for (let y = 0; y < shape.length; y++) {
      for (let x = 0; x < shape[y].length; x++) {
        if (!shape[y][x]) continue;
        drawBlock(cellX(t.col + x), cellY(t.row + y), cell, t.color, 0.4, 0.92);
      }
    }
  }

  function drawTray(now) {
    for (let i = 0; i < 3; i++) {
      const p = pieces[i];
      if (!p) continue;
      if (drag && drag.index === i) continue;

      const pr = pieceRect(i);
      const k = Math.min(1, (now - p.born) / 260);
      const ease = 1 + 2.2 * Math.pow(1 - k, 3) - 2.2 * Math.pow(1 - k, 2);
      const scale = 0.72 + 0.28 * (k < 1 ? ease : 1);
      const shape = p.shape;

      for (let y = 0; y < shape.length; y++) {
        for (let x = 0; x < shape[y].length; x++) {
          if (!shape[y][x]) continue;
          drawBlock(pr.x + x * trayCell, pr.y + y * trayCell, trayCell, p.color, 1, scale);
        }
      }
    }
  }

  function drawDrag() {
    if (!drag) return;
    const shape = drag.piece.shape;
    const x0 = drag.x - drag.offX;
    const y0 = drag.y - drag.offY - drag.lift;

    ctx.save();
    ctx.shadowColor = 'rgba(0,0,0,0.45)';
    ctx.shadowBlur = 18;
    ctx.shadowOffsetY = 8;
    for (let y = 0; y < shape.length; y++) {
      for (let x = 0; x < shape[y].length; x++) {
        if (!shape[y][x]) continue;
        drawBlock(x0 + x * cell, y0 + y * cell, cell, drag.piece.color, 1, 1.02);
      }
    }
    ctx.restore();
  }

  function update(dt) {
    for (let i = particles.length - 1; i >= 0; i--) {
      const p = particles[i];
      p.life += dt;
      if (p.life >= p.max) { particles.splice(i, 1); continue; }
      p.vy += 0.00075 * dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
    }

    for (let i = flashes.length - 1; i >= 0; i--) {
      flashes[i].t += dt;
      if (flashes[i].t > 380) flashes.splice(i, 1);
    }

    if (shake > 0) shake = Math.max(0, shake - dt * 0.035);

    if (comboTimer > 0) {
      comboTimer -= dt;
      if (comboTimer <= 0) {
        combo = 0;
        hideCombo();
      }
    }
  }

  function drawParticles() {
    for (const p of particles) {
      const a = 1 - p.life / p.max;
      ctx.globalAlpha = Math.max(0, a);
      ctx.fillStyle = p.color;
      const s = p.size * (0.4 + a * 0.6);
      roundRect(p.x - s / 2, p.y - s / 2, s, s, s * 0.3);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
  }

  function drawFlashes() {
    for (const f of flashes) {
      const k = 1 - f.t / 380;
      ctx.globalAlpha = Math.max(0, k) * 0.85;
      ctx.fillStyle = '#ffffff';
      roundRect(cellX(f.c) + cell * 0.05, cellY(f.r) + cell * 0.05, cell * 0.9, cell * 0.9, cell * 0.24);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
  }

  function drawGameOver() {
    ctx.fillStyle = 'rgba(5,8,16,0.84)';
    ctx.fillRect(0, 0, W, H);
    ctx.textAlign = 'center';

    const mid = boardSize / 2;

    ctx.fillStyle = '#7e8cae';
    ctx.font = '700 11px ui-sans-serif, system-ui, sans-serif';
    ctx.fillText('NO MORE MOVES', W / 2, mid - 52);

    ctx.fillStyle = '#e8eefc';
    ctx.font = '800 30px ui-sans-serif, system-ui, sans-serif';
    ctx.fillText('GAME OVER', W / 2, mid - 16);

    ctx.fillStyle = '#7e8cae';
    ctx.font = '700 10px ui-sans-serif, system-ui, sans-serif';
    ctx.fillText('SCORE', W / 2, mid + 18);

    ctx.fillStyle = '#2dd4bf';
    ctx.font = '800 42px ui-sans-serif, system-ui, sans-serif';
    ctx.fillText(String(score), W / 2, mid + 58);

    ctx.fillStyle = '#94a3b8';
    ctx.font = '600 11px ui-sans-serif, system-ui, sans-serif';
    if (score >= best && score > 0) {
      ctx.fillText('NEW BEST', W / 2, mid + 74);
    } else if (best > score) {
      ctx.fillText((best - score) + ' TO BEAT BEST', W / 2, mid + 74);
    }

    const bw = Math.min(220, W - 40);
    const bh = 44;
    const bx = (W - bw) / 2;
    let by = mid + 80;
    const buttons = { revive: null, restart: null };

    if (revivesLeft > 0) {
      buttons.revive = drawButton(bx, by, bw, bh, 'REVIVE  (WATCH AD)', true);
      by += bh + 10;
    }
    buttons.restart = drawButton(bx, by, bw, bh, 'PLAY AGAIN', revivesLeft <= 0);

    overButtons = buttons;
  }

  function drawButton(x, y, w, h, label, primary) {
    roundRect(x, y, w, h, h / 2);
    ctx.fillStyle = primary ? '#f59e0b' : 'rgba(255,255,255,0.10)';
    ctx.fill();
    ctx.fillStyle = primary ? '#1a1200' : '#e8eefc';
    ctx.font = '800 13px ui-sans-serif, system-ui, sans-serif';
    ctx.fillText(label, x + w / 2, y + h / 2 + 4.6);
    return { x, y, w, h };
  }

  function draw(now) {
    ctx.clearRect(0, 0, W, H);
    ctx.save();
    if (shake > 0.15) {
      ctx.translate((Math.random() - 0.5) * shake, (Math.random() - 0.5) * shake);
    }
    drawBoard();
    drawNearMiss();
    drawGhost();
    drawTray(now);
    drawDrag();
    drawFlashes();
    drawParticles();
    ctx.restore();
    if (gameOver) drawGameOver();
  }

  function frame(now) {
    const dt = lastT ? Math.min(48, now - lastT) : 16;
    lastT = now;
    update(dt);
    draw(now);
    requestAnimationFrame(frame);
  }

  const soundBtn = document.getElementById('sound');

  function syncSoundBtn() {
    if (!soundBtn) return;
    const on = Sound.isOn();
    soundBtn.textContent = on ? '🔊' : '🔇';
    soundBtn.setAttribute('aria-pressed', on ? 'true' : 'false');
    soundBtn.classList.toggle('off', !on);
  }

  if (soundBtn) {
    soundBtn.addEventListener('click', (e) => {
      e.preventDefault();
      e.stopPropagation();
      Sound.toggle();
      syncSoundBtn();
    });
  }
  syncSoundBtn();

  reset();
  bestEl.textContent = String(best);
  layout();
  requestAnimationFrame(frame);

  window.addEventListener('resize', () => {
    layout();
  });

  if (window.visualViewport) {
    window.visualViewport.addEventListener('resize', () => {
      layout();
    });
  }

  window.addEventListener('orientationchange', () => {
    setTimeout(layout, 150);
  });
})();
