/* FLODA boat: 6-DOF rigid body on real buoyancy, planing lift, prop thrust, slamming; spray particles */
'use strict';
F.boat = (() => {
  const B = { pos: F.V3(0, .1, 40), vel: F.V3(), q: new THREE.Quaternion(), w: F.V3(), throttle: 0, steer: 0, fuel: 1, boost: 1, rpm: 0, air: 0, wet: 1, shake: 0, flip: 0, spin: 0, roll: 0, maxAir: 0 };
  const WA = F.water, L = 6.6, OY = 2.55, MASS = 1250, Ix = 3300, Iy = 3500, Iz = 900, RHO = 1000, G = 9.81, V = () => F.V3();
  // the same hull lines the Blender model is lofted from
  const Bt = t => t < .42 ? 1.13 - .15 * ((.42 - t) / .42) ** 2 : 1.13 * Math.max(0, 1 - ((t - .42) / .58) ** 2.35) ** .72;
  const Ct = t => t < .36 ? 1 - .09 * ((.36 - t) / .36) ** 2 : t < .98 ? Math.max(0, 1 - ((t - .36) / .62) ** 2) ** .92 : 0;
  const Kt = t => -.40 + (t < .48 ? 0 : 1.02 * ((t - .48) / .52) ** 2.7), CZ = t => -.12 + .70 * Math.max(0, (t - .30) / .70) ** 2.1, St = t => .60 + .05 * Math.sin(t * 3) + .24 * t ** 1.7;
  const P = []; const NT = 8;
  for (let i = 0; i < NT; i++) { const t = (i + .5) / NT, c = Math.max(.05, Ct(t)), k = Kt(t), z = Math.max(CZ(t), k + .02), dk = (Kt(t + .02) - Kt(t - .02)) / .04 / L, dead = (z - k) / c; for (const s of [-1, 0, 1]) { const x = s * c * .62, y = s ? k + (z - k) * .62 : k + (z - k) * .16; P.push({ r: F.V3(x, y, OY - t * L), n: F.V3(-s * dead, 1, dk).normalize(), a: (s ? .69 : .62) * c * L / NT, top: St(t) - y, t, s, h: 0, d: 0 }); } }
  // trim the model so it floats level at its marked waterline
  let sv = 0, sm = 0; for (const p of P) { const d = Math.max(0, -p.r.y); sv += p.a * d; sm += p.a * d * p.r.z; } const CB = MASS / (RHO * sv), COM = F.V3(0, -.02, sm / sv); for (const p of P) p.r.sub(COM); B.COM = COM;
  const PROP = F.V3(0, -.55, 3.0).sub(COM), fwd = V(), up = V(), right = V(), f = V(), tq = V(), a = V(), b = V(), c = V(), vp = V(), n = V(), wl = V(), qi = new THREE.Quaternion(), dq = new THREE.Quaternion(); B.fwd = fwd; B.up = up; B.right = right;
  const addF = (F_, r) => { f.add(F_); tq.add(c.crossVectors(r, F_)); };
  B.toWorld = (x, y, z, o) => (o || V()).set(x, y, z).sub(COM).applyQuaternion(B.q).add(B.pos);
  B.speed = () => Math.hypot(B.vel.x, B.vel.z);
  B.reset = (x, z, yaw) => { B.pos.set(x, WA.height(x, z) + .2, z); B.vel.set(0, 0, 0); B.w.set(0, 0, 0); B.q.setFromAxisAngle(F.V3(0, 1, 0), yaw || 0); B.air = 0; B.rescue = 0; };
  let nb = [], nr = [], good = { x: 0, z: 40, y: 0 }, goodT = 0, jumpT = 0, wasAir = 0;
  B.unstick = () => { const e = new THREE.Euler().setFromQuaternion(B.q, 'YXZ'); B.reset(good.x, good.z, e.y); };
  B.jump = () => { if (jumpT > 0 || B.wet < .12 || B.speed() < 4) return false; const k = F.clamp((B.speed() - 4) / 16, .25, 1); B.vel.y += 3.4 + 3.6 * k; B.w.addScaledVector(right, .75 + .35 * k); jumpT = 1.3; B.onSplash(B.pos.x - fwd.x * 1.5, B.pos.z - fwd.z * 1.5, .5 + .4 * k); return true; };
  B.onSplash = () => {}; B.onLand = () => {}; B.onHit = () => {};
  const hitImpulse = (px, py, pz, nx, nz, e) => {
    a.set(px - B.pos.x, py - B.pos.y, pz - B.pos.z); vp.crossVectors(B.w, a).add(B.vel); const vn = vp.x * nx + vp.z * nz; if (vn > 0) return 0; const rn = a.z * nx - a.x * nz, j = -(1 + e) * vn / (1 / MASS + rn * rn / Iy); B.vel.x += nx * j / MASS; B.vel.z += nz * j / MASS; B.w.y += rn * j / Iy;
    const tx = -nz, tz = nx, vt = vp.x * tx + vp.z * tz, jt = -vt * .12 * MASS * .5; B.vel.x += tx * jt / MASS; B.vel.z += tz * jt / MASS; return -vn;
  };
  const CIR = [[-2.75, .62], [-1.2, .98], [.5, 1.08], [2.0, 1.05]];
  const statics = () => {
    let hit = 0, hx = 0, hz = 0; const by = B.pos.y;
    for (const [cz, r] of CIR) {
      const p = B.toWorld(0, .25, cz, b); let x = p.x, z = p.z;
      F.world.near(x, z, q => { if (q.y1 < by - .15 || q.y0 > by + .9) return; const dx = x - q.x, dz = z - q.z, d = Math.hypot(dx, dz), m = r + q.r; if (d >= m || d < 1e-4) return; const nx = dx / d, nz = dz / d, k = hitImpulse(q.x + nx * q.r, by, q.z + nz * q.r, nx, nz, .25); B.pos.x += nx * (m - d); B.pos.z += nz * (m - d); x += nx * (m - d); z += nz * (m - d); if (k > hit) { hit = k; hx = q.x + nx * q.r; hz = q.z + nz * q.r; } });
      for (const q of nb) { if (q.y1 < by - .10 + (q.y1 - q.y0 < .6 ? 0 : 0) || q.y0 > by + .85) continue; const [lx, lz] = F.world.toLocal(q, x, z), px = F.clamp(lx, q.x0, q.x1), pz = F.clamp(lz, q.z0, q.z1); let dx = lx - px, dz = lz - pz, d = Math.hypot(dx, dz); if (d >= r) continue; if (d < 1e-4) { const e = [[lx - q.x0, -1, 0], [q.x1 - lx, 1, 0], [lz - q.z0, 0, -1], [q.z1 - lz, 0, 1]].sort((i, j) => i[0] - j[0])[0]; dx = e[1]; dz = e[2]; d = -e[0]; } else { dx /= d; dz /= d; }
        const nx = dx * q.c + dz * q.s, nz = -dx * q.s + dz * q.c, k = hitImpulse(x - nx * r, by, z - nz * r, nx, nz, .2), m = Math.min(r - d, .6); B.pos.x += nx * m; B.pos.z += nz * m; x += nx * m; z += nz * m; if (k > hit) { hit = k; hx = x - nx * r; hz = z - nz * r; } }
      for (const q of F.world.buoys) { const dx = x - q.x, dz = z - q.z, d = Math.hypot(dx, dz), m = r + .95; if (d < m && d > .01) { const nx = dx / d, nz = dz / d; const vn = (B.vel.x - q.vx) * nx + (B.vel.z - q.vz) * nz; if (vn < 0) { B.vel.x -= nx * vn * .09; B.vel.z -= nz * vn * .09; q.vx += nx * vn * 1.15; q.vz += nz * vn * 1.15; if (vn < -2.5) { hit = Math.max(hit, -vn * .35); hx = q.x; hz = q.z; } } q.x -= nx * (m - d); q.z -= nz * (m - d); } }
    }
    if (hit > 1.2) B.onHit(hit, hx, hz);
  };
  const sub = (dt, inp) => {
    up.set(0, 1, 0).applyQuaternion(B.q); fwd.set(0, 0, -1).applyQuaternion(B.q); right.set(1, 0, 0).applyQuaternion(B.q);
    f.set(0, -MASS * G, 0); tq.set(0, 0, 0); let wet = 0, ground = 0; const spd = B.vel.length(), vh = Math.hypot(B.vel.x, B.vel.z);
    for (const p of P) {
      a.copy(p.r).applyQuaternion(B.q); const x = B.pos.x + a.x, y = B.pos.y + a.y, z = B.pos.z + a.z; vp.crossVectors(B.w, a).add(B.vel); const h = WA.swell(x, z) + F.clamp(WA.simH(x, z), -.5, .5) * .28, hd = p.init ? F.clamp((h - p.h) / dt, -9, 9) : 0; p.h = h; p.init = true; let d = h - y; p.d = d;
      n.copy(p.n).applyQuaternion(B.q);
      if (d > 0) {
        const dc = Math.min(d, p.top + .15), k = Math.min(1, d / .09) * (d > 2 ? .35 : 1); wet += k * p.a; b.set(0, RHO * G * p.a * CB * dc, 0); addF(b, a);                                           // displaced water
        const rel = -(vp.x * n.x + (vp.y - hd) * n.y + vp.z * n.z); let F_ = rel > 0 ? RHO * p.a * k * (.62 * rel * vh + .85 * rel * rel) : RHO * p.a * k * (.10 * rel * vh + .55 * rel); F_ = F.clamp(F_, -2600, 21000); b.copy(n).multiplyScalar(F_); addF(b, a);  // planing lift + slam
        const vf = vp.dot(fwd), vs = vp.dot(right); b.copy(fwd).multiplyScalar(-RHO * p.a * k * ((.0033 * vf * Math.abs(vf) + .020 * vf))); b.addScaledVector(right, F.clamp(-RHO * p.a * k * vs * (.10 * vh + .42), -5200, 5200)); wl.copy(a); wl.y += .36; addF(b, wl);                // skin drag, keel grip (acts high: the boat banks into turns)
        b.set(0, -RHO * p.a * k * .55 * (vp.y - hd), 0); addF(b, a);
      }
      let gy = F.terrainH(x, z), sl = 0, r = null; for (const q of nb) if (q.y1 > gy && y > q.y1 - .42) { const [lx, lz] = F.world.toLocal(q, x, z); if (lx > q.x0 && lx < q.x1 && lz > q.z0 && lz < q.z1) gy = q.y1; }
      for (const q of nr) { const s = F.world.rampAt(q, x, z, .1); if (s !== null && s > gy) { if (s - y > .75) { b.set(-q.s, 0, -q.c).multiplyScalar(5200); f.add(b); } else { gy = s; r = q; sl = (F.world.rampAt(q, x - q.s * .2, z - q.c * .2, .3) - F.world.rampAt(q, x + q.s * .2, z + q.c * .2, .3)) / .4 || 0; } } }
      if (y < gy) { const pen = Math.min(gy - y, .5); if (r) n.set(q0(r, sl, 0), 1, q0(r, sl, 1)).normalize(); else F.terrainN(x, z, n); const vn = vp.dot(n), N = F.clamp(52000 * pen - 3600 * vn, 0, 42000); ground += N; b.copy(n).multiplyScalar(N); vp.addScaledVector(n, -vn); const vt = vp.length(); if (vt > .05) b.addScaledVector(vp, -Math.min((r ? .05 : .42) * N, MASS * vt / dt / 24) / vt); addF(b, a); }
    }
    B.wet = wet / 6.2; B.ground = ground;
    // outboard: only bites while the prop is under water
    a.copy(PROP).applyQuaternion(B.q); const pw = WA.swell(B.pos.x + a.x, B.pos.z + a.z) - (B.pos.y + a.y), bite = F.clamp(pw / .28 + .3, 0, 1); B.bite = bite; const boost = inp.boost && B.boost > .02 && B.throttle > .3; B.boosting = boost;
    const st = B.steer * .16, vf = B.vel.dot(fwd), lim = B.fuel > 0 ? 1 : .16, T = (B.throttle > 0 ? B.throttle * (boost ? 15500 : 9400) : B.throttle * 4200) * bite * lim; b.copy(fwd).multiplyScalar(Math.cos(st) * T).addScaledVector(right, -Math.sin(-st) * -T); n.copy(a); n.y += .17; addF(b, n);
    b.copy(right).multiplyScalar(-Math.sin(st) * 6 * vf * Math.abs(vf) * bite); addF(b, a);
    if (B.wet > .05 && vh > 2) { const vs = B.vel.dot(right), k = Math.min(1, dt * 3.4 * Math.min(1, B.wet * 4)); const m0 = vh; B.vel.x -= right.x * vs * k; B.vel.z -= right.z * vs * k; const m1 = Math.hypot(B.vel.x, B.vel.z) || 1, r_ = 1 + (m0 / m1 - 1) * .85; B.vel.x *= r_; B.vel.z *= r_; }
    // air
    f.addScaledVector(B.vel, -.42 * spd); wl.copy(tq).applyQuaternion(qi.copy(B.q).invert()); const wa = c.copy(B.w).applyQuaternion(qi);
    if (B.wet < .02 && ground < 1) { B.air += dt; const lev = Math.asin(F.clamp(up.dot(n.set(0, 1, 0)), -1, 1)); const pc = B.freeP ? inp.pitch : 0; wl.x += -pc * 9800 - wa.x * 900; wl.z += -inp.steer * 3600 - wa.z * 420; wl.y += -inp.steer * 900 - wa.y * 500; if (!pc && !inp.steer && up.y > .2) { const want = Math.atan2(B.vel.y, Math.max(4, vh)) * .55, cur = Math.asin(F.clamp(fwd.y, -1, 1)); wl.x += (want - cur) * 9000 - wa.x * 1800; wl.z += -right.y * 2600 - wa.z * 700; } B.flip += wa.x * dt; B.roll += wa.z * dt; B.spin += wa.y * dt; void lev; }
    else { const k = Math.min(1, B.wet * 2); wl.x -= wa.x * (5200 * k + 300); { const rate = Math.min(1.25, .5 * Math.abs(B.throttle) + vh * .10), rv = vf < -.5 ? -1 : 1; wl.y += (-B.steer * rate * rv - wa.y) * Iy * 5.5 * k; } wl.z -= wa.z * (2100 * k + 100); wl.z += -right.y * 2200 * k; if (up.y < .35 && B.wet > .05) { wl.z += (right.y > 0 ? -1 : 1) * 9500 * (1 - up.y); } }
    wa.x += wl.x / Ix * dt; wa.y += wl.y / Iy * dt; wa.z += wl.z / Iz * dt; const wm = wa.length(); if (wm > 5.2) wa.multiplyScalar(5.2 / wm); B.w.copy(wa).applyQuaternion(B.q);
    B.vel.addScaledVector(f, dt / MASS); const sp = B.vel.length(); if (sp > 48) B.vel.multiplyScalar(48 / sp); B.pos.addScaledVector(B.vel, dt);
    const wl_ = B.w.length(); if (wl_ > 1e-5) { dq.setFromAxisAngle(n.copy(B.w).divideScalar(wl_), wl_ * dt); B.q.premultiply(dq).normalize(); }
  };
  const q0 = (r, sl, ax) => ax ? r.c * sl : r.s * sl;     // ramp rises toward local -z, so its normal leans to +z
  let acc = 0;
  B.update = (dt, inp) => {
    B.throttle = F.damp(B.throttle, inp.throttle, inp.throttle ? 3.2 : 4.5, dt); B.steer = F.damp(B.steer, inp.steer * (1 - .52 * F.ss(8, 30, B.speed())), 6, dt); jumpT -= dt;
    nb = F.world.boxes.filter(q => Math.abs(q.x - B.pos.x) < q.r + 6 && Math.abs(q.z - B.pos.z) < q.r + 6); nr = F.world.ramps.filter(q => Math.hypot(q.x - B.pos.x, q.z - B.pos.z) < 13);
    const vy = B.vel.y; acc = Math.min(acc + dt, .1); const s = 1 / 120; if (B.air < .05) B.freeP = false, B.tkP = Math.sign(inp.pitch); else if (Math.sign(inp.pitch) !== B.tkP) B.freeP = true; while (acc >= s) { const pre = B.air; sub(s, inp); if (B.wet > .05 || B.ground > 1) { if (pre > .28) { const imp = Math.min(vy, B.vel.y); B.onLand({ air: pre, impact: -imp, flips: Math.round(Math.abs(B.flip) / 6.283 + .12), rolls: Math.round(Math.abs(B.roll) / 6.283 + .12), spin: Math.abs(B.spin), clean: up.y > .5 }); } B.air = 0; B.flip = B.roll = B.spin = 0; } acc -= s; }
    statics();
    if (B.boosting) B.boost = Math.max(0, B.boost - dt / 5.5); else B.boost = Math.min(1, B.boost + dt / 9);
    B.fuel = Math.max(0, B.fuel - dt * Math.abs(B.throttle) * (B.boosting ? 1.9 : 1) / 420); const load = Math.abs(B.throttle) * (B.bite < .5 ? 1.25 : .55 + .45 * F.clamp(B.speed() / 24, 0, 1)); B.rpm = F.damp(B.rpm, .13 + load * (B.boosting ? 1.15 : 1), B.bite < .5 ? 9 : 4, dt);
    goodT -= dt; if (goodT < 0 && B.wet > .15 && up.y > .8 && F.terrainH(B.pos.x, B.pos.z) < -1.8 && !nb.length) { good = { x: B.pos.x, z: B.pos.z }; goodT = 1.5; }
    B.rescue = (up.y < .15 && B.air === 0) || (B.ground > 4000 && B.speed() < .8 && B.wet < .06) ? (B.rescue || 0) + dt : 0; if (B.rescue > 5) B.unstick();
    if (Math.hypot(B.pos.x, B.pos.z) > 735 || B.pos.y < -14) B.unstick();
    wake(dt);
  };
  /* water reaction: displacement, prop wash, foam, spray */
  const E = new THREE.Euler(); let em = 0;
  const wake = dt => {
    const sp = B.speed(), vf = B.vel.dot(fwd); qi.copy(B.q).invert(); const cy = B.pos.y;
    WA.displace(B.pos.x, B.pos.z, 4.2, (x, z) => { a.set(x - B.pos.x, 0, z - B.pos.z); const hl = Math.hypot(fwd.x, fwd.z) || 1, lz = -(a.x * fwd.x + a.z * fwd.z) / hl + COM.z, lx = (-a.x * fwd.z + a.z * fwd.x) / hl, t = (OY - lz) / L; if (t < 0 || t > .97) return 0; const c_ = Ct(t); if (Math.abs(lx) > c_ || up.y < .3) return 0; const yb = Kt(t) + (CZ(t) - Kt(t)) * Math.abs(lx) / c_; b.set(lx, yb, lz).sub(COM).applyQuaternion(B.q); return F.clamp(WA.swell(x, z) - (cy + b.y), 0, .55); }, .60);
    const s = B.toWorld(0, -.1, 3.0, b), sx = s.x, sz = s.z, clr = s.y - WA.swell(sx, sz), near = up.y > .3 && clr < .5; if (B.wet > .02 || near) {
      const k = F.clamp(sp / 14, 0, 1);
      if (B.bite > .2 || near) { const w = Math.abs(B.throttle); WA.push(sx, sz, 1.0, -(w * 1.2 + k * 3.4) * dt * 9); for (let i = 0; i < 2; i++) { const o = (Math.random() - .5) * 1.5, l = Math.random() * Math.max(1.2, sp * dt * 1.6); WA.foam(sx + right.x * o - fwd.x * l, sz + right.z * o - fwd.z * l, .55 + Math.random() * .6, (w * .7 + k * 1.3) * dt * 8, .50 + k * .30); } }
      if (sp > 3) for (const q of P) if (q.s && q.d > 0 && q.d < .34 && q.t < .82) { a.copy(q.r).applyQuaternion(B.q); const x = B.pos.x + a.x + right.x * q.s * .55, z = B.pos.z + a.z + right.z * q.s * .55; WA.push(x, z, .9, k * 2.2 * dt * 9); if (Math.random() < .6) WA.foam(x, z, .45 + Math.random() * .4, k * 1.2 * dt * 9, .72); }
      em += dt * F.clamp((sp - 4) / 18, 0, 1.4) * (F.Q.spray * .62); const drift = Math.abs(B.vel.dot(right));
      while (em > 1) { em -= 1; const r = Math.random();
        if (r < .62) { // chine spray sheets thrown sideways from where the hull first meets the water
          const side = Math.random() < .5 ? -1 : 1; let bt = .35; for (const q of P) if (q.s === side && q.d > 0 && q.d < .5) bt = Math.max(bt, q.t); const t = bt - Math.random() * .34, x = side * (Ct(Math.max(.02, t)) + .04); B.toWorld(x, CZ(t) + .02, OY - t * L, a); a.y = Math.max(WA.height(a.x, a.z), a.y - .15) + .03; const o = (1.6 + Math.random() * 3.6) * (.4 + sp / 17) + drift * .4, u_ = (.8 + Math.random() * 2.6) * (.35 + sp / 18);
          F.spray.add(a.x, a.y, a.z, B.vel.x * .42 + right.x * side * o, u_, B.vel.z * .42 + right.z * side * o, .05 + Math.random() * Math.random() * .30, .50 + Math.random() * .5, .55);
        } else if (B.bite > .15 || near) { B.toWorld((Math.random() - .5) * .5, -.25, 3.15, a); a.y = Math.max(WA.height(a.x, a.z), a.y) + .02; const j = 1.2 + Math.random() * (2.2 + sp * .13 + (B.boosting ? 2.4 : 0)); F.spray.add(a.x, a.y, a.z, B.vel.x * .30 - fwd.x * 1.5 + (Math.random() - .5) * 2.4, j, B.vel.z * .30 - fwd.z * 1.5 + (Math.random() - .5) * 2.4, .14 + Math.random() * .30, .55 + Math.random() * .55, .55); } }
    } else em = 0;
    if (B.air > .05 && B.air < 1.4 && Math.random() < dt * 60) { const t = Math.random(); B.toWorld((Math.random() - .5) * 1.6, -.35, OY - t * L * .6, a); F.spray.add(a.x, a.y, a.z, B.vel.x * .8, B.vel.y * .4, B.vel.z * .8, .10 + Math.random() * .14, .8, .5); }
  };
  B.burst = (x, z, amp) => { const y = WA.height(x, z), n_ = Math.min(F.Q.spray * .45, 60 + amp * 260) | 0; WA.splash(x, z, 1.8 + amp * 2.2, amp * .75); WA.foam(x, z, 1.8 + amp * 2.2, .9, 1.05); for (let i = 0; i < 9; i++) { const g = Math.random() * 6.283, r = 2 + Math.random() * (2 + amp * 3); WA.foam(x + Math.cos(g) * r, z + Math.sin(g) * r, .6 + Math.random(), .7, .9); } for (let i = 0; i < n_; i++) { const g = Math.random() * 6.283, r = Math.random(), o = (1.2 + r * 5.5) * (.45 + amp * .6); F.spray.add(x + Math.cos(g) * (1 + r), y + .05, z + Math.sin(g) * (1.2 + r), Math.cos(g) * o + B.vel.x * .35, (1.6 + Math.random() * 6.4) * (.40 + amp * .55), Math.sin(g) * o + B.vel.z * .35, .20 + Math.random() * .55, .8 + Math.random() * .8, .6); } };
  B.build = scene => {
    const ps = Object.fromEntries(F.models.boat.map(p => [p.name, p])), g = B.group = new THREE.Group(), mat = F.uberMaterial(true), inner = B.inner = new THREE.Group(); inner.position.copy(COM).negate(); g.add(inner); B.parts = {};
    for (const k of ['hull', 'wheel', 'motor', 'prop']) { const m = B.parts[k] = new THREE.Mesh(ps[k].geo, mat); m.position.fromArray(ps[k].piv); m.castShadow = m.receiveShadow = true; m.frustumCulled = false; inner.add(m); }
    B.parts.motor.attach ? (inner.remove(B.parts.prop), B.parts.motor.add(B.parts.prop), B.parts.prop.position.sub(B.parts.motor.position)) : 0;
    const gl = new THREE.Mesh(ps.glass.geo, F.patch(new THREE.MeshStandardMaterial({ color: 0x0b141c, roughness: .04, metalness: 0, transparent: true, opacity: .34, side: THREE.DoubleSide, envMapIntensity: 1.6, depthWrite: false }), 'glass', {})); gl.layers.set(1); gl.renderOrder = 4; inner.add(gl); B.glass = gl;
    const mk = new THREE.Mesh(ps.mask.geo, new THREE.MeshBasicMaterial({ colorWrite: false, side: THREE.DoubleSide })); mk.layers.set(1); mk.renderOrder = -5; inner.add(mk); scene.add(g);
  };
  B.sync = dt => { B.group.position.copy(B.pos); B.group.quaternion.copy(B.q); B.parts.motor.rotation.y = B.steer * .56; B.parts.wheel.quaternion.setFromAxisAngle(F.V3(0, .469, .883), -B.steer * 2.6); B.parts.prop.rotation.z += dt * (6 + B.rpm * 60) * (B.throttle < 0 ? -1 : 1); };
  return B;
})();

/* ------------------------------------------------------------------ spray */
F.spray = (() => {
  const S = {}; let n, A, Bf, vel, life, max, g, head = 0;
  S.init = scene => {
    n = F.Q.spray; A = new Float32Array(n * 4); Bf = new Float32Array(n * 4); vel = new Float32Array(n * 3); life = new Float32Array(n); max = new Float32Array(n).fill(1); g = new THREE.InstancedBufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3)); g.setIndex([0, 1, 2, 0, 2, 3]); S.a = new THREE.InstancedBufferAttribute(A, 4); S.b = new THREE.InstancedBufferAttribute(Bf, 4); S.a.setUsage(THREE.DynamicDrawUsage); S.b.setUsage(THREE.DynamicDrawUsage); g.setAttribute('iA', S.a); g.setAttribute('iB', S.b); g.instanceCount = n;
    const m = new THREE.Mesh(g, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: Object.assign({ tS: { value: F.tex.splash } }, F.U),
      vertexShader: `attribute vec4 iA, iB; varying float vM, vY; varying vec2 vU; varying float vA; varying vec3 vW; void main(){ vec4 v=viewMatrix*vec4(iA.xyz,1.); vec3 vv=(viewMatrix*vec4(iB.xyz,0.)).xyz; float sp=length(vv.xy); vec2 d=sp>.2?vv.xy/sp:vec2(0.,1.); float st=1.+min(sp*.075,1.1); float id=float(gl_InstanceID); float a=id*2.4; vec2 q=position.xy; q=mat2(cos(a),-sin(a),sin(a),cos(a))*q; v.xy+=(vec2(d.y,-d.x)*q.x+d*q.y*mix(st,1.,step(mod(id,5.),1.5)))*iA.w*mix(1.,2.6,step(mod(id,5.),1.5)); float mi=step(mod(id,5.),1.5); float c=mi>.5?3.:mod(id,3.); vM=mi; vU=position.xy*.248+.25+vec2(mod(c,2.),floor(c/2.))*.5; vA=iB.w*smoothstep(.8,3.2,-v.z); vW=iA.xyz; vY=dot(vec3(viewMatrix[1].xyz),v.xyz)+cameraPosition.y; gl_Position=iB.w<=0.?vec4(2.,2.,2.,1.):projectionMatrix*v; }`,
      fragmentShader: `varying float vM, vY; varying vec2 vU; varying float vA; varying vec3 vW; uniform sampler2D tS;` + F.GLSL + `void main(){ float t=texture(tS,vU).r; float e=(1.-clamp(vA*2.,0.,1.))*.88; float a=mix(smoothstep(e,e+.80,t)*min(vA*1.6,.60),t*vA*.34*smoothstep(-.05,.75,vY),vM); if(a<.004) discard; vec3 V=normalize(vW-cameraPosition); float b=pow(max(dot(V,uSunDir),0.),6.); vec3 c=uAmb*(.50+.42*t)+uSunCol*(.07+.15*t+.50*b); gl_FragColor=vec4(applyFog(c,vW),a); }` })); m.frustumCulled = false; m.layers.set(1); m.renderOrder = 7; scene.add(m);
  };
  S.add = (x, y, z, vx, vy, vz, size, t, al) => { const i = head; head = (head + 1) % n; A[i * 4] = x; A[i * 4 + 1] = y; A[i * 4 + 2] = z; A[i * 4 + 3] = size; vel[i * 3] = vx; vel[i * 3 + 1] = vy; vel[i * 3 + 2] = vz; life[i] = max[i] = t * 1.25; Bf[i * 4 + 3] = al; S.al = al; };
  S.update = dt => {
    const wd = F.sky.cur.w.wind * .5; for (let i = 0; i < n; i++) { if (life[i] <= 0) { Bf[i * 4 + 3] = 0; continue; } const o = i * 4, v = i * 3; life[i] -= dt; const k = 1 - dt * 1.15; vel[v] = (vel[v] + wd * dt) * k; vel[v + 1] = vel[v + 1] * (1 - dt * .5) - 9.3 * dt; vel[v + 2] *= k; A[o] += vel[v] * dt; A[o + 1] += vel[v + 1] * dt; A[o + 2] += vel[v + 2] * dt; A[o + 3] += dt * (.26 + A[o + 3] * .45); Bf[o] = vel[v]; Bf[o + 1] = vel[v + 1]; Bf[o + 2] = vel[v + 2]; const q = life[i] / max[i]; Bf[o + 3] = Math.min(1, q * 1.7) * Math.min(1, (1 - q) * 12 + .25) * .50;
      if (vel[v + 1] < 0 && (i + (S.k | 0)) % 3 === 0) { const h = F.water.height(A[o], A[o + 2]); if (A[o + 1] < h) { if (A[o + 3] > .28) F.water.foam(A[o], A[o + 2], .5, .22); life[i] = 0; Bf[o + 3] = 0; } } }
    S.k = (S.k | 0) + 1; S.a.needsUpdate = S.b.needsUpdate = true;
  };
  return S;
})();

/* ------------------------------------------ on foot: walk, climb, swim, dive */
F.walker = (() => {
  const K = { pos: F.V3(), vel: F.V3(), yaw: 0, pitch: 0, eye: 1.62, on: false, swim: false, bob: 0, fall: 0 };
  K.start = (x, y, z, yaw) => { K.pos.set(x, y, z); K.vel.set(0, 0, 0); K.yaw = yaw; K.pitch = 0; K.on = true; };
  K.update = (dt, inp) => {
    const W = F.world, wh = F.water.height(K.pos.x, K.pos.z), p = K.pos, v = K.vel, dep = wh - p.y; K.swim = dep > 1.12; const s = Math.sin(K.yaw), c = Math.cos(K.yaw); let mx = inp.mx, mz = inp.mz; const l = Math.hypot(mx, mz); if (l > 1) { mx /= l; mz /= l; } let wx = -s * mz + c * mx, wz = -c * mz - s * mx;
    for (const q of W.ladders) if (Math.hypot(p.x - q.x, p.z - q.z) < 1.15 && p.y < q.y1 - .1 && mz > .2) { v.set(0, 2.9, 0); p.y += 2.9 * dt; p.x = F.damp(p.x, q.x, 5, dt); p.z = F.damp(p.z, q.z, 5, dt); K.climb = true; if (p.y > q.y1 - .15) { p.set(q.tx, q.y1 + .02, q.tz); } return; } K.climb = false;
    if (K.swim) {
      const sp = inp.run ? 3.3 : 2.2, look = Math.sin(K.pitch) * mz, under = wh - (p.y + K.eye) > .05; v.x = F.damp(v.x, wx * sp, 3, dt); v.z = F.damp(v.z, wz * sp, 3, dt); let vy = (dep - 1.42) * 2.6; if (under || look < -.45) vy = look * sp * 1.15 + (under ? .35 : 0); if (inp.jump) vy = 2.6; if (inp.down) vy = -2.2; v.y = F.damp(v.y, vy, 3.5, dt); if (l > .1 && !under) { F.water.foam(p.x, p.z, .55, dt * 1.2); F.water.push(p.x, p.z, .6, -dt * 3); }
    } else {
      const g = W.floor(p.x, p.y, p.z, .5), grounded = p.y <= g + .06, sp = (inp.run ? 6.2 : 3.7) * (dep > .2 ? 1 - .45 * Math.min(1, dep) : 1); K.grounded = grounded; const k = grounded ? 11 : 1.6; v.x = F.damp(v.x, wx * sp, k, dt); v.z = F.damp(v.z, wz * sp, k, dt); if (grounded) { if (inp.jump) { v.y = 5.1; K.jumped = .2; } else if (v.y < 0) v.y = 0; } v.y -= 13.5 * dt * (dep > .4 ? .6 : 1); if (grounded) K.bob += Math.hypot(v.x, v.z) * dt; if (grounded && dep > .05 && l > .1) F.water.push(p.x, p.z, .5, -dt * 4);
    }
    const wasAbove = p.y + .9 > wh, py = p.y; p.x += v.x * dt; p.y += v.y * dt; p.z += v.z * dt; const g = W.floor(p.x, Math.max(py, p.y), p.z, .5); if (p.y < g) { p.y = py > g - .5 ? (g - p.y > .1 && !K.swim ? F.damp(p.y, g, 16, dt) : g) : py; if (v.y < 0) v.y = 0; }
    if (v.y < -4 && wasAbove && p.y + .9 < wh) { const a = F.clamp(-v.y / 13, .2, 1); F.boat.burstAt(p.x, p.z, a * .55); F.audio.splash(a); v.y *= .42; }
    const R = .32; W.near(p.x, p.z, q => { if (q.y1 < p.y + .45 || q.y0 > p.y + 1.7) return; const dx = p.x - q.x, dz = p.z - q.z, d = Math.hypot(dx, dz), m = R + q.r * (q.t < 5 ? .8 : 1); if (d < m && d > 1e-3) { p.x += dx / d * (m - d); p.z += dz / d * (m - d); } });
    for (const q of W.boxes) { if (Math.abs(p.x - q.x) > q.r + 1 || Math.abs(p.z - q.z) > q.r + 1 || q.y1 < p.y + .5 || q.y0 > p.y + 1.6) continue; const [lx, lz] = W.toLocal(q, p.x, p.z), cx = F.clamp(lx, q.x0, q.x1), cz = F.clamp(lz, q.z0, q.z1); let dx = lx - cx, dz = lz - cz, d = Math.hypot(dx, dz); if (d >= R) continue; if (d < 1e-4) { const e = [[lx - q.x0, -1, 0], [q.x1 - lx, 1, 0], [lz - q.z0, 0, -1], [q.z1 - lz, 0, 1]].sort((i, j) => i[0] - j[0])[0]; dx = e[1]; dz = e[2]; d = -e[0]; } else { dx /= d; dz /= d; } const m = R - d; p.x += (dx * q.c + dz * q.s) * m; p.z += (-dx * q.s + dz * q.c) * m; }
    const sl = F.terrainN(p.x, p.z, F.V3()); if (K.grounded && sl.y < .62 && p.y < F.terrainH(p.x, p.z) + .1) { p.x += sl.x * 5 * dt; p.z += sl.z * 5 * dt; } const rr = Math.hypot(p.x, p.z); if (rr > 740) { p.x *= 740 / rr; p.z *= 740 / rr; }
  };
  return K;
})();
F.boat.burstAt = (x, z, a) => { const v = F.boat.vel, sx = v.x, sz = v.z; v.x = v.z = 0; F.boat.burst(x, z, a); v.x = sx; v.z = sz; };
