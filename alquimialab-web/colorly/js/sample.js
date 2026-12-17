/* Colorly · páginas de ejemplo dibujadas con código (1200 × 1600) */
window.ColorlySample = (function () {
  'use strict';
  const W = 1200, H = 1600, TAU = Math.PI * 2;
  const INK = '#14141c';

  function pen(ctx, width) {
    ctx.strokeStyle = INK;
    ctx.lineWidth = width || 5;
    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';
  }
  function circle(ctx, x, y, r) {
    ctx.beginPath();
    ctx.arc(x, y, r, 0, TAU);
    ctx.stroke();
  }
  function petal(ctx, cx, cy, angle, r0, len, wid) {
    const ox = cx + Math.cos(angle) * r0;
    const oy = cy + Math.sin(angle) * r0;
    ctx.save();
    ctx.translate(ox, oy);
    ctx.rotate(angle);
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.bezierCurveTo(wid, -len * 0.26, wid * 0.92, -len * 0.76, 0, -len);
    ctx.bezierCurveTo(-wid * 0.92, -len * 0.76, -wid, -len * 0.26, 0, 0);
    ctx.closePath();
    ctx.stroke();
    ctx.restore();
  }
  function leaf(ctx, bx, by, angle, len, wid) {
    ctx.save();
    ctx.translate(bx, by);
    ctx.rotate(angle);
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.bezierCurveTo(wid, -len * 0.3, wid * 0.75, -len * 0.8, 0, -len);
    ctx.bezierCurveTo(-wid * 0.75, -len * 0.8, -wid, -len * 0.3, 0, 0);
    ctx.closePath();
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(0, -4);
    ctx.lineTo(0, -len * 0.86);
    ctx.stroke();
    ctx.restore();
  }
  function star(ctx, cx, cy, R, r, rot) {
    ctx.beginPath();
    for (let i = 0; i < 10; i++) {
      const a = (rot || -Math.PI / 2) + i * Math.PI / 5;
      const rad = i % 2 ? r : R;
      const x = cx + Math.cos(a) * rad;
      const y = cy + Math.sin(a) * rad;
      if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
    }
    ctx.closePath();
    ctx.stroke();
  }
  function cloudPath(ctx, cx, cy, s) {
    ctx.beginPath();
    ctx.moveTo(cx - 150 * s, cy + 55 * s);
    ctx.bezierCurveTo(cx - 210 * s, cy + 55 * s, cx - 210 * s, cy - 15 * s, cx - 145 * s, cy - 15 * s);
    ctx.bezierCurveTo(cx - 140 * s, cy - 95 * s, cx - 35 * s, cy - 100 * s, cx - 15 * s, cy - 45 * s);
    ctx.bezierCurveTo(cx + 15 * s, cy - 130 * s, cx + 135 * s, cy - 105 * s, cx + 125 * s, cy - 35 * s);
    ctx.bezierCurveTo(cx + 195 * s, cy - 35 * s, cx + 200 * s, cy + 55 * s, cx + 140 * s, cy + 55 * s);
    ctx.closePath();
    ctx.stroke();
  }

  /* 1 · Mandala */
  function drawMandala(ctx) {
    pen(ctx, 5);
    const cx = 600, cy = 800;
    for (let i = 0; i < 8; i++) petal(ctx, cx, cy, i * TAU / 8 + TAU / 16, 66, 140, 46);
    circle(ctx, cx, cy, 64);
    circle(ctx, cx, cy, 22);
    for (let i = 0; i < 12; i++) petal(ctx, cx, cy, i * TAU / 12, 210, 150, 40);
    circle(ctx, cx, cy, 206);
    for (let i = 0; i < 16; i++) petal(ctx, cx, cy, i * TAU / 16 + TAU / 32, 366, 156, 36);
    circle(ctx, cx, cy, 362);
    const R = 540, bumps = 28;
    circle(ctx, cx, cy, 520);
    for (let i = 0; i < bumps; i++) {
      const a0 = i * TAU / bumps, a1 = (i + 1) * TAU / bumps, am = (a0 + a1) / 2;
      ctx.beginPath();
      ctx.moveTo(cx + Math.cos(a0) * R, cy + Math.sin(a0) * R);
      ctx.quadraticCurveTo(cx + Math.cos(am) * (R + 62), cy + Math.sin(am) * (R + 62), cx + Math.cos(a1) * R, cy + Math.sin(a1) * R);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(cx + Math.cos(a0) * R, cy + Math.sin(a0) * R);
      ctx.quadraticCurveTo(cx + Math.cos(am) * (R - 42), cy + Math.sin(am) * (R - 42), cx + Math.cos(a1) * R, cy + Math.sin(a1) * R);
      ctx.stroke();
    }
    for (let i = 0; i < 20; i++) {
      const a = i * TAU / 20 + TAU / 40;
      circle(ctx, cx + Math.cos(a) * 458, cy + Math.sin(a) * 458, 14);
    }
  }

  /* 2 · Flor */
  function drawFlower(ctx) {
    pen(ctx, 5);
    const cx = 600, cy = 560;
    for (let i = 0; i < 10; i++) petal(ctx, cx, cy, i * TAU / 10 + TAU / 20, 118, 228, 64);
    circle(ctx, cx, cy, 118);
    circle(ctx, cx, cy, 58);
    for (let i = 0; i < 8; i++) {
      const a = i * TAU / 8;
      circle(ctx, cx + Math.cos(a) * 88, cy + Math.sin(a) * 88, 8.5);
    }
    // tallo (doble línea cerrada abajo)
    ctx.beginPath();
    ctx.moveTo(576, 690);
    ctx.bezierCurveTo(566, 880, 574, 1080, 582, 1262);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(624, 690);
    ctx.bezierCurveTo(634, 880, 626, 1080, 618, 1262);
    ctx.stroke();
    ctx.beginPath();
    ctx.ellipse(600, 1264, 22, 12, 0, 0, TAU);
    ctx.stroke();
    // hojas
    leaf(ctx, 594, 1000, Math.PI - 0.42, 250, 86);
    leaf(ctx, 606, 1090, 0.4, 240, 84);
    // flores pequeñas
    const spots = [[176, 250, 6, 42, 112, 34], [1024, 304, 7, 40, 104, 32]];
    spots.forEach(sp => {
      const [fx, fy, n, r0, len, wid] = sp;
      for (let i = 0; i < n; i++) petal(ctx, fx, fy, i * TAU / n, r0, len, wid);
      circle(ctx, fx, fy, r0);
      circle(ctx, fx, fy, r0 * 0.42);
    });
    // puntitos decorativos
    [[330, 150], [870, 140], [180, 700], [1040, 660], [260, 1260], [960, 1180]].forEach(p => {
      circle(ctx, p[0], p[1], 16);
    });
    [[420, 240], [790, 230], [150, 980], [1050, 940]].forEach(p => {
      star(ctx, p[0], p[1], 30, 13);
    });
  }

  /* 3 · Luna, estrellas y nubes */
  function drawMoon(ctx) {
    pen(ctx, 5);
    const mx = 600, my = 600;
    circle(ctx, mx, my, 255);
    [[520, 520, 70], [690, 556, 48], [552, 700, 54], [684, 704, 30], [468, 634, 26], [612, 432, 30]].forEach(c => {
      circle(ctx, c[0], c[1], c[2]);
    });
    star(ctx, 950, 300, 100, 42);
    star(ctx, 245, 300, 62, 26, -Math.PI / 2 + 0.25);
    star(ctx, 810, 150, 50, 21, -Math.PI / 2 - 0.2);
    star(ctx, 150, 770, 54, 23);
    star(ctx, 1055, 800, 56, 24, -Math.PI / 2 + 0.3);
    star(ctx, 420, 1120, 48, 20, -Math.PI / 2 + 0.2);
    star(ctx, 760, 1130, 42, 18);
    cloudPath(ctx, 300, 1330, 1.05);
    cloudPath(ctx, 880, 1390, 0.85);
    cloudPath(ctx, 600, 1180, 0.52);
    [[120, 470], [1080, 520], [330, 950], [900, 980], [520, 1040], [700, 1030]].forEach(p => {
      circle(ctx, p[0], p[1], 9);
    });
  }

  const pages = [drawMandala, drawFlower, drawMoon];

  function draw(ctx, index) {
    const fn = pages[index % pages.length] || pages[0];
    fn(ctx);
  }

  return { count: pages.length, draw: draw, width: W, height: H };
})();
