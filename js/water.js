/* FLODA water.
   1. SWELL    seven dispersive waves, evaluated by the same formula on the CPU (physics) and GPU (picture)
   2. SIM      a live 256x256 wave-equation grid that follows the boat: hull displacement makes the wake, waves bounce off shores
   3. RIPPLES  a looping FFT ocean spectrum (3D texture) for the small stuff that catches the sun
   4. SHADING  planar reflection + refraction with depth absorption + GGX sun glitter + foam */
'use strict';
F.water = (() => {
  const G = 9.81, W = { sea: 1, chop: 1, waves: [] }, TAU = Math.PI * 2;
  // wavelength, relative amplitude, direction offset (rad)
  [[47, .30, .15], [29, .24, -.45], [19, .17, .62], [13.3, .115, -.95], [9.1, .075, 1.25], [6.7, .050, -.25], [5.1, .034, .85]].forEach(([l, a, d], i) => {
    const k = TAU / l, dir = 2.35 + d; W.waves.push({ k, a, w: Math.sqrt(G * k), x: Math.cos(dir), z: Math.sin(dir), p: i * 1.7 });
  });
  const waveU = W.waves.map(w => new THREE.Vector4(w.x * w.k, w.z * w.k, w.a, 0)), M0 = .46576;   // mean of exp(sin-1)
  W.att = d => F.ss(-.15, 5, d) * .93 + .07;
  /* swell height at x,z (t = shared water clock) */
  W.swell = (x, z) => { let h = 0; const t = W.t; for (const w of W.waves) h += w.a * (Math.exp(Math.sin(w.k * (w.x * x + w.z * z) - w.w * t + w.p) - 1) - M0); return h * W.sea * W.att(-F.terrainH(x, z)); };
  W.t = 0;

  /* ------------------------------------------------ interactive simulation */
  const N = 256, DX = .45, SIZE = N * DX, NN = N * N; W.SIZE = SIZE;
  let h = new Float32Array(NN), v = new Float32Array(NN), f = new Float32Array(NN), cf = new Float32Array(NN), tmp = new Float32Array(NN), prev = new Map(), next = new Map();
  let ox = 0, oz = 0, ready = false;                        // world position of cell (0,0) in cells
  const nativeHalf = typeof Float16Array !== 'undefined'; let px, tex;
  const depthCell = (i, j) => { const d = -F.terrainH((ox + i + .5) * DX, (oz + j + .5) * DX); return d < .03 ? 0 : F.clamp(.25 + d * .22, .25, 1); };
  W.initSim = floatLinear => {
    const type = nativeHalf ? THREE.HalfFloatType : floatLinear ? THREE.FloatType : THREE.HalfFloatType;
    px = nativeHalf ? new Float16Array(NN * 4) : floatLinear ? new Float32Array(NN * 4) : new Uint16Array(NN * 4);
    W.conv = !nativeHalf && !floatLinear; tex = new THREE.DataTexture(nativeHalf ? new Uint16Array(px.buffer) : px, N, N, THREE.RGBAFormat, type); tex.magFilter = tex.minFilter = THREE.LinearFilter; tex.needsUpdate = true; W.U.tSim.value = tex;
  };
  W.recenter = (x, z) => {
    const nx = Math.round(x / DX - N / 2), nz = Math.round(z / DX - N / 2), dx = nx - ox, dz = nz - oz;
    if (ready && Math.abs(dx) < 10 && Math.abs(dz) < 10) return;
    const far = !ready || Math.abs(dx) >= N || Math.abs(dz) >= N; ready = true;
    if (far) { h.fill(0); v.fill(0); f.fill(0); ox = nx; oz = nz; prev.clear(); for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) cf[j * N + i] = depthCell(i, j); return; }
    const shift = a => { tmp.fill(-9); for (let j = 0; j < N; j++) { const sj = j + dz; if (sj < 0 || sj >= N) continue; const i0 = Math.max(0, -dx), i1 = Math.min(N, N - dx); tmp.set(a.subarray(sj * N + i0 + dx, sj * N + i1 + dx), j * N + i0); } const r = tmp; tmp = a; return r; };
    ox = nx; oz = nz; h = shift(h); for (let i = 0; i < NN; i++) if (h[i] === -9) h[i] = 0; v = shift(v); for (let i = 0; i < NN; i++) if (v[i] === -9) v[i] = 0; f = shift(f); for (let i = 0; i < NN; i++) if (f[i] === -9) f[i] = 0;
    cf = shift(cf); for (let j = 0, q = 0; j < N; j++) for (let i = 0; i < N; i++, q++) if (cf[q] === -9) cf[q] = depthCell(i, j);
    const m = new Map(); for (const [q, d] of prev) { const i = (q % N) - dx, j = ((q / N) | 0) - dz; if (i > 0 && j > 0 && i < N && j < N) m.set(j * N + i, d); } prev = m;
  };
  W.simH = (x, z) => { const fx = x / DX - ox - .5, fz = z / DX - oz - .5, i = Math.floor(fx), j = Math.floor(fz); if (i < 1 || j < 1 || i > N - 3 || j > N - 3) return 0; const a = fx - i, b = fz - j, q = j * N + i; return (h[q] * (1 - a) + h[q + 1] * a) * (1 - b) + (h[q + N] * (1 - a) + h[q + N + 1] * a) * b; };
  W.height = (x, z) => W.swell(x, z) + W.simH(x, z);
  /* the hull pushes water out of the cells it occupies: fn(x,z,waterY) -> submerged depth */
  W.displace = (cx, cz, r, fn, k) => {
    next.clear(); const i0 = Math.max(2, Math.floor((cx - r) / DX - ox)), i1 = Math.min(N - 3, Math.ceil((cx + r) / DX - ox)), j0 = Math.max(2, Math.floor((cz - r) / DX - oz)), j1 = Math.min(N - 3, Math.ceil((cz + r) / DX - oz));
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) { const d = fn((ox + i + .5) * DX, (oz + j + .5) * DX); if (d > 0) next.set(j * N + i, d); }
    for (const [q, d] of next) h[q] = F.clamp(h[q] - (d - (prev.get(q) || 0)) * k, -1.6, 1.6); for (const [q, d] of prev) if (!next.has(q)) h[q] = F.clamp(h[q] + d * k, -1.6, 1.6);
    const t = prev; prev = next; next = t;
  };
  const each = (x, z, r, fn) => { const ci = x / DX - ox - .5, cj = z / DX - oz - .5, R = r / DX; if (ci < 0 || cj < 0 || ci > N || cj > N) return; for (let j = Math.max(1, Math.floor(cj - R)); j <= Math.min(N - 2, cj + R); j++) for (let i = Math.max(1, Math.floor(ci - R)); i <= Math.min(N - 2, ci + R); i++) { const d = Math.hypot(i - ci, j - cj) / R; if (d < 1 && cf[j * N + i] > 0) fn(j * N + i, d); } };
  W.foam = (x, z, r, a, cap) => { cap = cap || 1; each(x, z, r, (q, d) => { if (f[q] < cap) f[q] = Math.min(cap, f[q] + a * (1 - d * d)); }); };
  W.push = (x, z, r, a) => each(x, z, r, (q, d) => { v[q] += a * (1 - d * d); });
  W.splash = (x, z, r, a) => { each(x, z, r, (q, d) => { h[q] += a * (1 - 6 * d * d + 5 * d * d * d) * -1; f[q] = Math.min(1.1, f[q] + Math.min(.8, a * 1.3) * (1 - d * d)); }); };
  let acc = 0, fc = 0;
  const C2 = 6.4 * 6.4;
  W.step = dt => {
    W.t += dt; acc = Math.min(acc + dt, .05); const s = 1 / 60, K = C2 * s / (DX * DX), damp = Math.exp(-.30 * s);
    while (acc >= s) {
      acc -= s; fc++;
      for (let j = 1; j < N - 1; j++) { let q = j * N + 1; for (let i = 1; i < N - 1; i++, q++) { const c = cf[q]; if (c === 0) { v[q] = 0; continue; } const H = h[q], a = cf[q - 1] ? h[q - 1] : H, b = cf[q + 1] ? h[q + 1] : H, d = cf[q - N] ? h[q - N] : H, e = cf[q + N] ? h[q + N] : H; v[q] = (v[q] + K * c * (a + b + d + e - 4 * H)) * damp; } }
      const fd = Math.exp(-s / 5.5);
      for (let q = 0; q < NN; q++) { h[q] += v[q] * s; f[q] *= fd; }
      // light smoothing kills grid noise, spreads foam, and the border swallows outgoing waves
      if (fc & 1) for (let j = 1; j < N - 1; j++) { let q = j * N + 1; for (let i = 1; i < N - 1; i++, q++) { h[q] += .035 * (h[q - 1] + h[q + 1] + h[q - N] + h[q + N] - 4 * h[q]); f[q] += .030 * (f[q - 1] + f[q + 1] + f[q - N] + f[q + N] - 4 * f[q]); } }
      for (let b = 0; b < 10; b++) { const k = .90 + b * .009; for (let i = 0; i < N; i++) { for (const q of [b * N + i, (N - 1 - b) * N + i, i * N + b, i * N + N - 1 - b]) { h[q] *= k; v[q] *= k; } } }
    }
    const I = .5 / DX, conv = W.conv, HF = THREE.DataUtils.toHalfFloat;
    for (let j = 1; j < N - 1; j++) for (let i = 1, q = j * N + 1; i < N - 1; i++, q++) { const o = q * 4, sx = (h[q + 1] - h[q - 1]) * I, sz = (h[q + N] - h[q - N]) * I, foam = f[q]; if (conv) { px[o] = HF(h[q]); px[o + 1] = HF(foam); px[o + 2] = HF(sx); px[o + 3] = HF(sz); } else { px[o] = h[q]; px[o + 1] = foam; px[o + 2] = sx; px[o + 3] = sz; } }
    tex.needsUpdate = true; W.U.uSim.value.set((ox) * DX, (oz) * DX, 1 / SIZE, 1);
    W.waves.forEach((w, i) => { waveU[i].z = w.a * W.sea; waveU[i].w = (w.p - w.w * W.t) % TAU; });
    W.U.uT.value = W.t;
  };

  /* --------------------------------------------------- FFT ripple spectrum */
  W.spectrum = (n, frames) => {
    const L = 9, P = 4, rnd = (() => { let s = 12345; return () => (s = (s * 16807) % 2147483647) / 2147483647; })(), ga = () => Math.sqrt(-2 * Math.log(rnd() + 1e-9)) * Math.cos(TAU * rnd());
    const a0 = new Float32Array(n * n * 2), kx = new Float32Array(n * n), kz = new Float32Array(n * n), om = new Float32Array(n * n), wd = [Math.cos(2.35), Math.sin(2.35)];
    for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
      const q = j * n + i, x = (i < n / 2 ? i : i - n) * TAU / L, z = (j < n / 2 ? j : j - n) * TAU / L, k = Math.hypot(x, z); kx[q] = x; kz[q] = z; om[q] = Math.max(1, Math.round(Math.sqrt(G * k + 7.4e-5 * k * k * k) / (TAU / P))) * TAU / P;
      if (k < .1 || k > n * .42 * TAU / L) continue; const c = (x * wd[0] + z * wd[1]) / k, A = Math.pow(k, -1.72) * (.30 + .70 * c * c) * (c < 0 ? .45 : 1) * Math.exp(-.0009 * k * k); a0[q * 2] = ga() * A; a0[q * 2 + 1] = ga() * A;
    }
    const bits = Math.log2(n), rev = new Uint16Array(n); for (let i = 0; i < n; i++) { let r = 0; for (let b = 0; b < bits; b++) if (i >> b & 1) r |= 1 << (bits - 1 - b); rev[i] = r; }
    const cs = new Float32Array(n / 2), sn = new Float32Array(n / 2); for (let i = 0; i < n / 2; i++) { cs[i] = Math.cos(TAU * i / n); sn[i] = Math.sin(TAU * i / n); }
    const re = new Float32Array(n * n), im = new Float32Array(n * n);
    const fft = (o, st) => { for (let i = 0; i < n; i++) { const r = rev[i]; if (r > i) { const a = o + i * st, b = o + r * st; let t = re[a]; re[a] = re[b]; re[b] = t; t = im[a]; im[a] = im[b]; im[b] = t; } } for (let s = 1; s < n; s <<= 1) { const stp = n / (2 * s); for (let g = 0; g < n; g += 2 * s) for (let k = 0; k < s; k++) { const c = cs[k * stp], d = sn[k * stp], a = o + (g + k) * st, b = a + s * st, tr = re[b] * c - im[b] * d, ti = re[b] * d + im[b] * c; re[b] = re[a] - tr; im[b] = im[a] - ti; re[a] += tr; im[a] += ti; } } };
    const out = new Uint8Array(n * n * frames * 2); let gain = 0;
    for (let t = 0; t < frames; t++) {
      const T = t / frames * P;
      for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { const q = j * n + i, m = ((n - j) % n) * n + (n - i) % n, c = Math.cos(om[q] * T), s = Math.sin(om[q] * T), hr = a0[q * 2] * c - a0[q * 2 + 1] * s + a0[m * 2] * c - a0[m * 2 + 1] * s, hi = a0[q * 2] * s + a0[q * 2 + 1] * c - a0[m * 2] * s - a0[m * 2 + 1] * c; /* slope: i*kx*h + i*(i*kz*h) */ re[q] = -kx[q] * hi - kz[q] * hr; im[q] = kx[q] * hr - kz[q] * hi; }
      for (let j = 0; j < n; j++) fft(j * n, 1); for (let i = 0; i < n; i++) fft(i, n);
      if (!gain) { let e = 0; for (let q = 0; q < n * n; q++) e += re[q] * re[q] + im[q] * im[q]; gain = 1 / Math.sqrt(e / (2 * n * n)); }
      for (let q = 0; q < n * n; q++) { const o = (t * n * n + q) * 2; out[o] = F.clamp(127.5 + re[q] * gain * 32, 0, 255); out[o + 1] = F.clamp(127.5 + im[q] * gain * 32, 0, 255); }
    }
    const x = new THREE.Data3DTexture(out, n, n, frames); x.format = THREE.RGFormat; x.type = THREE.UnsignedByteType; x.unpackAlignment = 1; x.wrapS = x.wrapT = x.wrapR = THREE.RepeatWrapping; x.magFilter = THREE.LinearFilter; x.minFilter = THREE.LinearMipmapLinearFilter; x.generateMipmaps = true; x.needsUpdate = true; return x;
  };

  /* ---------------------------------------------------------------- shading */
  W.U = { tSim: { value: null }, uSim: { value: new THREE.Vector4() }, tRip: { value: null }, uT: { value: 0 }, uWave: { value: waveU }, uC: { value: new THREE.Vector3() }, tRefl: { value: null }, uReflM: { value: new THREE.Matrix4() }, tScene: { value: null }, tSceneD: { value: null }, uRes: { value: new THREE.Vector2() }, uNF: { value: new THREE.Vector2() }, uChop: { value: 1 }, uDeep: { value: new THREE.Color(.006, .030, .052) }, uShal: { value: new THREE.Color(.03, .16, .17) }, uSky: { value: new THREE.Color() }, uRain: { value: 0 }, uFall: { value: new THREE.Vector4(0, 0, 1, 0) }, uCrest: { value: 0 } };
  const COMMON = /* glsl */`
    uniform vec4 uWave[7]; uniform vec4 uSim; uniform sampler2D tSim, tDepthMap; uniform vec3 uC; varying vec3 vW; varying float vAtt;
    float lakeDepth(vec2 p){ return -texture(tDepthMap,(p+768.)/1536.).r; }
    float attOf(float d){ return smoothstep(-.15,5.,d)*.93+.07; }`;
  W.material = () => new THREE.ShaderMaterial({
    side: THREE.DoubleSide, uniforms: Object.assign({}, F.U, W.U), defines: { TAPS: F.Q.taps },
    vertexShader: COMMON + `
    void main(){ vec2 p=position.xz+uC.xz; float d=lakeDepth(p); vAtt=attOf(d); float h=0.;
      for(int i=0;i<7;i++){ h+=uWave[i].z*(exp(sin(dot(uWave[i].xy,p)+uWave[i].w)-1.)-.46576); }
      h*=vAtt; vec2 s=(p-uSim.xy)*uSim.z; vec2 e=min(s,1.-s); float in_=smoothstep(0.,.05,min(e.x,e.y)); if(in_>0.) h+=textureLod(tSim,s,0.).r*in_;
      float R=length(position.xz); h*=1.-smoothstep(300.,900.,R); vW=vec3(p.x,h,p.y); gl_Position=projectionMatrix*viewMatrix*vec4(vW,1.); }`,
    fragmentShader: COMMON + F.GLSL + F.GLSL_ENV + /* glsl */`
    uniform mediump sampler3D tRip; uniform sampler2D tRefl, tScene, uCaus; uniform highp sampler2D tSceneD; uniform mat4 uReflM; uniform vec2 uRes, uNF; uniform float uT, uChop, uRain, uCrest, uUnder; uniform vec3 uDeep, uShal, uSky; uniform vec4 uFall;
    float linZ(float d){ float z=d*2.-1.; return 2.*uNF.x*uNF.y/(uNF.y+uNF.x-z*(uNF.y-uNF.x)); }
    vec2 rip(vec2 p, float s, float t){ return texture(tRip,vec3(p/(9.*s),uT*t/4.)).rg*2.-1.; }
    vec3 rings(vec2 p, float t){ vec2 c=floor(p), f=fract(p)-.5; vec3 h=fract(sin(vec3(dot(c,vec2(127.1,311.7)),dot(c,vec2(269.5,183.3)),dot(c,vec2(419.2,371.9))))*43758.5); float a=fract(t+h.z); vec2 d=f-(h.xy-.5)*.5; float r=length(d); float w=sin((r-a*.42)*70.)*exp(-pow((r-a*.42)*22.,2.))*(1.-a); return vec3(d/max(r,.01)*w,w); }
    void main(){
      vec3 toC=cameraPosition-vW; float dist=length(toC); vec3 V=toC/dist; vec2 p=vW.xz; float depth0=lakeDepth(p);
      /* ---- surface slope from all wave sources */
      vec2 s=vec2(0.); float crest=0.;
      for(int i=0;i<7;i++){ float a=dot(uWave[i].xy,p)+uWave[i].w; float e=exp(sin(a)-1.)*uWave[i].z; s+=uWave[i].xy*(e*cos(a)); crest+=e; }
      s*=vAtt; crest*=vAtt; vec2 su=(p-uSim.xy)*uSim.z; vec2 eg=min(su,1.-su); float in_=smoothstep(0.,.05,min(eg.x,eg.y)); vec4 sm=in_>0.?texture(tSim,su)*in_:vec4(0.); s+=sm.zw;
      float patchy=.45+1.1*texture(tNoise,p*.0042+uT*.0016).b; float ch=uChop*patchy*(.35+.65*vAtt);
      float f1=1.-smoothstep(25.,95.,dist), f2=1.-smoothstep(120.,420.,dist);
      vec2 r1=rip(p,.42,1.52), r2=rip(p.yx*vec2(1.,-1.)+3.1,1.45,.84), r3=rip(p+17.,5.2,.44); r2=vec2(-r2.y,r2.x);
      s+=ch*(r1*.21*f1+r2*.24*f2+r3*.155);
      if(uRain>.01&&dist<45.){ vec3 k=rings(p*2.3,uT*1.3)+rings(p*3.7+7.3,uT*1.7+.4)+rings(p*1.4+3.3,uT*1.1+.7); s+=k.xy*uRain*.55*(1.-dist/45.); }
      vec3 N=normalize(vec3(-s.x,1.,-s.y)); 
      vec2 suv=gl_FragCoord.xy/uRes;
      if(cameraPosition.y<vW.y){ /* from below: Snell's window */
        vec3 n=-N; float c=clamp(dot(n,V),0.,1.); float k=smoothstep(.60,.80,c); vec2 o=suv+N.xz*.10; vec3 up=texture(tScene,clamp(o,.002,.998)).rgb; vec3 w=uShal*(uAmb+uSunCol*max(uSunDir.y,.1))*.55; gl_FragColor=vec4(mix(w,up*vec3(.75,.95,1.),k),1.); return; }
      float nv=max(dot(N,V),0.); vec3 Vh=normalize(vec3(V.x,0.,V.z)); float fres=.02+.98*pow(1.-max(nv,.03),5.); 
      float rough=clamp(.055+.10*smoothstep(8.,260.,dist)*uChop+.02*uRain,.05,.24); fres*=mix(1.,.80,smoothstep(20.,400.,dist));
      /* ---- reflection: slope along the view stretches vertically, across it horizontally */
      vec4 rp=uReflM*vec4(vW.x,vW.y*.35,vW.z,1.); vec2 ruv=rp.xy/rp.w; vec2 sd=vec2(dot(s,vec2(Vh.z,-Vh.x)),dot(s,Vh.xz)); float sc=mix(1.,.55,smoothstep(10.,160.,dist));
      vec2 off=vec2(clamp(sd.x,-.6,.6)*(.10+.55*V.y),clamp(sd.y,-.6,.10)*.62)*sc; vec3 refl;
      #if TAPS==3
        float bl=(.012+.045*smoothstep(15.,250.,dist))*uChop; refl=(texture(tRefl,clamp(ruv+off,.002,.998)).rgb*2.+texture(tRefl,clamp(ruv+off*.8+vec2(.0,bl),.002,.998)).rgb+texture(tRefl,clamp(ruv+off*1.2-vec2(0.,bl*.6),.002,.998)).rgb)*.25;
      #else
        refl=texture(tRefl,clamp(ruv+off,.002,.998)).rgb;
      #endif
      vec3 R=reflect(-V,N); R.y=abs(R.y); vec3 skyR=skyBase(normalize(R+vec3(0.,.02,0.))); float hi_=smoothstep(.55,.95,R.y); refl=mix(refl,skyR,hi_*.8);
      /* ---- refraction with depth absorption */
      float zW=1./gl_FragCoord.w; float zS=linZ(texture(tSceneD,suv).r); float thick0=max(zS-zW,0.); vec2 ro=vec2(sd.x,-sd.y)*.12*clamp(thick0*.6,0.,1.)/(1.+zW*.05); vec2 o=clamp(suv+ro,.001,.999); float zR=linZ(texture(tSceneD,o).r); if(zR<zW+.02){ o=suv; zR=zS; }
      float th=max(zR-zW,0.)*dist/zW; float vert=max(0.,min(th*max(V.y,.05),14.)); float path=mix(th,vert*1.6,.5); vec3 T=exp(-path*vec3(.62,.205,.150)); vec3 below=min(texture(tScene,o).rgb,vec3(30.))*T;
      float sunUp=max(uSunDir.y,0.); vec3 lit=uAmb*.85+uSunCol*(.10+.55*sunUp); vec3 body=mix(uShal,uDeep,1.-exp(-path*.28))*lit;
      float sss=pow(max(dot(-V,normalize(uSunDir+N*.35)),0.),4.)*clamp(crest*1.4+sm.r*1.3+.10,0.,1.4); body+=mix(uShal,vec3(.05,.14,.12),.5)*uSunCol*sss*.26;
      vec3 col=below+body*(1.-T*.85);
      col=mix(col,refl,fres);
      /* ---- sun glitter */
      vec3 H=normalize(V+uSunDir); float nh=max(dot(N,H),0.), nl=max(dot(N,uSunDir),0.); float a2=rough*rough; a2*=a2; a2=max(a2,2e-5); float D=a2/(3.14159*pow(nh*nh*(a2-1.)+1.,2.)); float fs=.02+.98*pow(1.-max(dot(H,V),0.),5.); vec3 spec=uSunCol*D*fs*nl*.25/max(.12,nl+nv*.5); col+=min(spec,vec3(26.));
      /* ---- foam: sim wake, whitecaps, shore wash, waterfall pool */
      vec2 q=p+N.xz*.5; vec3 fa=texture(uCaus,q*.16+vec2(uT*.012,0.)).rgb, fb=texture(uCaus,q*.43-vec2(0.,uT*.02)).rgb; float lace=max(fa.r,fb.r*.85), bub=fb.g*.5+fa.g*.5;
      float fm=sm.g; fm+=uCrest*smoothstep(.50,.95,crest/(1.02*max(uCrest,.6))*(.65+.7*fa.b))*.8;
      float wash=sin(depth0*5.5-uT*1.15+fa.b*5.)*.5+.5; fm+=(1.-smoothstep(.02,.55,depth0+vW.y*.4))*(.35+.55*wash)*smoothstep(-.35,.0,depth0)*.75;
      fm+=(1.-smoothstep(.0,.14,thick0))*.30*(1.-smoothstep(20.,60.,dist));
      float fd=distance(p,uFall.xy); fm+=1.25*(1.-smoothstep(uFall.z*.35,uFall.z,fd))*(.6+.6*texture(tNoise,p*.05-vec2(uT*.09,-uT*.07)).r);
      fm=clamp(fm,0.,1.25); float big=texture(tNoise,q*.10+vec2(0.,uT*.01)).b, fine=texture(uCaus,q*1.05+.2).r; float pat=lace*.50+bub*.24+big*.30+fine*.16; float fth=mix(1.02,.22,pow(min(fm,1.1)/1.1,.75)); float foam=smoothstep(fth,fth+.26,pat)*smoothstep(.02,.22,fm);
      vec3 fcol=vec3(.84,.90,.94)*(uAmb*.60+uSunCol*(.12+.50*max(dot(normalize(N+vec3(0.,.35,0.)),uSunDir),0.)))*(.42+.95*smoothstep(.15,.95,pat)); col=mix(col,(uShal*1.6+vec3(.02,.05,.055))*lit,smoothstep(.15,.95,fm)*.38*(1.-fres)); col=mix(col,fcol,clamp(foam,0.,1.)*.92);
      col=applyFog(col,vW); gl_FragColor=vec4(col,1.); }`
  });
  W.mesh = () => {
    const [R, A] = F.Q.grid, pos = new Float32Array((R * A + 1) * 3), idx = []; let r = .35; const g = Math.pow(2200 / .35, 1 / (R - 1));
    for (let i = 0; i < R; i++) { const t = i / (R - 1); r = t < .80 ? .3 + 95 * Math.pow(t / .8, 1.9) : 95.3 * Math.pow(2300 / 95.3, (t - .8) / .2); for (let j = 0; j < A; j++) { const a = (j + (i & 1) * .5) / A * TAU, o = (i * A + j) * 3; pos[o] = Math.cos(a) * r; pos[o + 2] = Math.sin(a) * r; } }
    const c = R * A; for (let j = 0; j < A; j++) idx.push(c, (j + 1) % A, j);
    for (let i = 0; i < R - 1; i++) for (let j = 0; j < A; j++) { const a = i * A + j, b = i * A + (j + 1) % A, d = a + A, e = b + A; if (i & 1) idx.push(a, b, e, a, e, d); else idx.push(a, b, d, b, e, d); }
    const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.BufferAttribute(pos, 3)); geo.setIndex(idx); const m = new THREE.Mesh(geo, W.material()); m.frustumCulled = false; m.layers.set(1); m.renderOrder = 0; return m;
  };
  return W;
})();
