/* FLODA world: terrain, forest, ground cover, structures, waterfall, colliders */
'use strict';
F.world = (() => {
  const W = { cols: new Map(), boxes: [], ramps: [], fires: [], structs: [], ladders: [] }, N = 1024, C = 1.5, H0 = 768; let H, HN;
  const T = { PINE: 0, CEDAR: 1, OAK: 2, BIRCH: 3, DEAD: 4, BUSH: 5, RL: 6, RM: 7, RS: 8, CLIFF: 9, STUMP: 10, LOG: 11, LILY: 12 };
  F.terrainH = (x, z) => { let fx = (x + H0) / C - .5, fz = (z + H0) / C - .5; fx = fx < 0 ? 0 : fx > N - 1.001 ? N - 1.001 : fx; fz = fz < 0 ? 0 : fz > N - 1.001 ? N - 1.001 : fz; const i = fx | 0, j = fz | 0, a = fx - i, b = fz - j, q = j * N + i; return (H[q] * (1 - a) + H[q + 1] * a) * (1 - b) + (H[q + N] * (1 - a) + H[q + N + 1] * a) * b; };
  F.terrainN = (x, z, o) => { const e = .8; return o.set(F.terrainH(x - e, z) - F.terrainH(x + e, z), 2 * e, F.terrainH(x, z - e) - F.terrainH(x, z + e)).normalize(); };
  let can;
  W.decode = async () => {
    const b = await F.inflate(FA.height); FA.height = null; const n2 = N * N; H = new Float32Array(n2); let c0 = 0;
    for (let j = 0; j < N; j++) { let v = 0; for (let i = 0; i < N; i++) { const q = j * N + i; let d = b[q] | b[q + n2] << 8; if (d > 32767) d -= 65536; if (i === 0) { c0 = j ? c0 + d : d; v = c0; } else v += d; H[q] = v / 100 - 20; } }
    can = F.pixels(await F.image(FA.canopy), 512, 512);
    HN = new Uint8Array(n2 * 4); const half = new Uint16Array(n2), hf = THREE.DataUtils.toHalfFloat;
    for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) { const q = j * N + i, l = H[i ? q - 1 : q], r = H[i < N - 1 ? q + 1 : q], u = H[j ? q - N : q], d = H[j < N - 1 ? q + N : q]; let nx = (l - r) / (2 * C), nz = (u - d) / (2 * C); const k = 1 / Math.sqrt(nx * nx + nz * nz + 1); HN[q * 4] = 127.5 + nx * k * 127.5; HN[q * 4 + 1] = 127.5 + nz * k * 127.5; HN[q * 4 + 2] = can[((j >> 1) * 512 + (i >> 1)) * 4]; const cv = F.clamp(((l + r + u + d) / 4 - H[q]) * .5 + .5, 0, 1); HN[q * 4 + 3] = cv * 255; half[q] = hf(F.clamp(H[q], -14, 6)); }
    const mk = (d, f, t, lin, mip) => { const x = new THREE.DataTexture(d, N, N, f, t); x.magFilter = lin ? THREE.LinearFilter : THREE.NearestFilter; x.minFilter = mip ? THREE.LinearMipmapLinearFilter : x.magFilter; x.generateMipmaps = !!mip; x.needsUpdate = true; return x; };
    W.tH = mk(H, THREE.RedFormat, THREE.FloatType, false); F.U.tHN.value = mk(HN, THREE.RGBAFormat, THREE.UnsignedByteType, true, true); F.U.tDepthMap.value = mk(half, THREE.RedFormat, THREE.HalfFloatType, true);
  };
  const canAt = (x, z) => can[((F.clamp((z + H0) / 3, 0, 511) | 0) * 512 + (F.clamp((x + H0) / 3, 0, 511) | 0)) * 4] / 255;

  /* ------------------------------------------------------------- terrain */
  const terrain = scene => {
    const mat = F.patch(new THREE.MeshStandardMaterial({ envMapIntensity: .55 }), 'terrain', {
      uniforms: { tHgt: { value: W.tH } }, vHead: `attribute vec2 iCh; uniform highp sampler2D tHgt; uniform sampler2D tHN;`,
      vNormal: `ivec2 tc=clamp(ivec2(iCh+position.xz+.5),ivec2(0),ivec2(1023)); vec2 hn=texelFetch(tHN,tc,0).rg*2.-1.; vec3 objectNormal=vec3(hn.x,sqrt(max(0.,1.-dot(hn,hn))),hn.y);`,
      vBegin: `vec3 transformed=vec3((float(tc.x)+.5)*1.5-768.,texelFetch(tHgt,tc,0).r-position.y,(float(tc.y)+.5)*1.5-768.);`,
      fHead: `uniform sampler2D tHN;` + F.GLSL_TRI + F.GLSL_WETCAUS + 'vec3 gWN; float gR,gAO;',
      f: {
        map_fragment: `vec3 wp=vFW; vec4 hn=texture(tHN,(wp.xz+768.)/1536.); hn.rg=hn.rg*2.-1.; vec3 bN=normalize(vec3(hn.r,sqrt(max(.0,1.-dot(hn.rg,hn.rg))),hn.g)); vec3 m1=texture(tNoise,wp.xz*.013).rgb, m2=texture(tNoise,wp.xz*.071).rgb;
          float slope=1.-bN.y; float wRock=smoothstep(.24,.42,slope+(m2.r-.5)*.16+(m1.b-.5)*.12); float wSh=1.-smoothstep(.25,1.15,wp.y+(m2.b-.5)*1.3); wSh*=1.-wRock;
          vec3 alb=vec3(0.),nn=vec3(0.); gR=0.; float wG=(1.-wRock)*(1.-wSh); vec2 gx=dFdx(wp.xz),gy=dFdy(wp.xz);
          if(wG>.01){ vec2 q=wp.xz*.42; vec3 a=textureGrad(tAlb,vec3(q,1.),gx*.42,gy*.42).rgb; vec3 a2=textureGrad(tAlb,vec3(wp.zx*.083,1.),gx.yx*.083,gy.yx*.083).rgb; vec3 n=textureGrad(tNrm,vec3(q,1.),gx*.42,gy*.42).xyz; float lush=smoothstep(.35,.7,m1.r+(m2.b-.5)*.4); vec3 g=(a*.65+a2*.55)*mix(vec3(1.25,1.12,.86),vec3(1.30,1.62,.80),lush); g=mix(g,g.ggg*vec3(1.05,.74,.45),hn.b*.55); alb+=wG*g; nn+=wG*vec3(n.x*2.-1.,0.,n.y*2.-1.); gR+=wG*.95; }
          if(wSh>.01){ vec2 q=wp.xz*.46; vec3 a=textureGrad(tAlb,vec3(q,2.),gx*.46,gy*.46).rgb; vec3 n=textureGrad(tNrm,vec3(q,2.),gx*.46,gy*.46).xyz; a=mix(a,a*vec3(.55,.68,.42),1.-smoothstep(-2.8,-.1,wp.y)); alb+=wSh*a*(.8+.5*m2.b); nn+=wSh*vec3(n.x*2.-1.,0.,n.y*2.-1.); gR+=wSh*n.z; }
          if(wRock>.01){ Tri t=triplanar(0.,wp*.16,bN,5.); Tri t2=triplanar(0.,wp*.031,bN,5.); { float fd=smoothstep(30.,150.,distance(cameraPosition,wp)); t.a=mix(t.a,textureLod(tAlb,vec3(.5,.5,0.),7.).rgb,fd*.85); t.n*=1.-fd*.8; } vec3 a=t.a*1.15*(.35+t2.a*1.75)*(.75+.5*m1.b); alb+=wRock*a; nn+=wRock*(t.n+t2.n*.9); gR+=wRock*t.r; }
          float uwk=smoothstep(-.15,-1.6,wp.y); alb=mix(alb,vec3(.20,.185,.135),.62*uwk); nn*=1.-.75*uwk; float wet=wetLine(wp.y); gR=mix(gR,.28,max(wet*.8,uWet*.45)); gR=mix(gR,1.,smoothstep(0.,-.5,wp.y)); alb*=1.-.45*max(wet,uWet*.6); gAO=mix(1.,.42,hn.b)*(.55+.9*(1.-hn.a)); gAO=min(gAO,1.); diffuseColor.rgb=alb*mix(.75,1.,gAO); gWN=normalize(bN+nn*1.0);`,
        roughnessmap_fragment: `float roughnessFactor=gR;`, normal_fragment_maps: `normal=normalize((viewMatrix*vec4(gWN,0.)).xyz);`, aomap_fragment: `reflectedLight.indirectDiffuse*=gAO; reflectedLight.indirectSpecular*=gAO*.6;`
      }, fEnd: 'outgoingLight*=mix(1.,.62,smoothstep(0.,-1.5,vFW.y)); outgoingLight+=diffuseColor.rgb*caustics(vFW)*uSunCol*.42;'
    });
    const lods = [1, 2, 4, 8].map(s => {
      const n = 64 / s, w = n + 3, P = [], I = []; for (let j = -1; j <= n + 1; j++) for (let i = -1; i <= n + 1; i++) { const e = i < 0 || j < 0 || i > n || j > n; P.push(F.clamp(i, 0, n) * s, e ? 2.5 * s : 0, F.clamp(j, 0, n) * s); }
      for (let j = 0; j < w - 1; j++) for (let i = 0; i < w - 1; i++) { const a = j * w + i; I.push(a, a + w, a + 1, a + 1, a + w, a + w + 1); }
      const g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setIndex(I); const at = new THREE.InstancedBufferAttribute(new Float32Array(512), 2); at.setUsage(THREE.DynamicDrawUsage); g.setAttribute('iCh', at); g.instanceCount = 0;
      const m = new THREE.Mesh(g, mat); m.frustumCulled = false; m.receiveShadow = true; scene.add(m); return { g, at };
    });
    const ch = []; for (let j = 0; j < 16; j++) for (let i = 0; i < 16; i++) { let lo = 1e9, hi = -1e9; for (let b = 0; b <= 64; b += 2) for (let a = 0; a <= 64; a += 2) { const v = H[Math.min(N - 1, j * 64 + b) * N + Math.min(N - 1, i * 64 + a)]; lo = Math.min(lo, v); hi = Math.max(hi, v); } if (hi > -9) ch.push({ i, j, x: (i * 64 + 32) * C - H0, z: (j * 64 + 32) * C - H0, lo, hi }); }
    W.updateTerrain = (cam, dir) => { const n = [0, 0, 0, 0], k = F.Q.lod ? .62 : 1; for (const c of ch) { const dx = c.x - cam.x, dz = c.z - cam.z, d = Math.hypot(dx, dz); if (d > 110 && (dx * dir.x + dz * dir.z) < d * .10 - 75) continue; const s = (c.hi - c.lo > 40 ? 1.5 : 1) * k, l = d < 165 * s ? 0 : d < 330 * s ? 1 : d < 640 * s ? 2 : 3; lods[l].at.setXY(n[l]++, c.i * 64, c.j * 64); } lods.forEach((l, i) => { l.g.instanceCount = n[i]; l.at.needsUpdate = true; }); };
  };

  /* ------------------------------------------- scattered things + impostors */
  const items = []; const cells = new Map(), CS = 48, key = (i, j) => i * 4096 + j; const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), UP = F.V3(0, 1, 0), v1 = F.V3(), v2 = F.V3(), v3 = F.V3();
  const loadInst = async () => {
    const b = new DataView((await F.inflate(FA.inst)).buffer); FA.inst = null; let o = 0;
    FA.world.counts.forEach((n, t) => { for (let i = 0; i < n; i++, o += 8) { const it = { t, x: b.getUint16(o, true) / 65535 * 1536 - 768, y: b.getUint16(o + 2, true) / 200 - 20, z: b.getUint16(o + 4, true) / 65535 * 1536 - 768, r: b.getUint8(o + 6) / 256 * Math.PI * 2, s: b.getUint8(o + 7) / 100 }; items.push(it);
      const k = key(Math.floor((it.x + H0) / CS), Math.floor((it.z + H0) / CS)); let c = cells.get(k); if (!c) cells.set(k, c = []); c.push(it);
      const rr = { 0: .34, 1: .40, 2: .42, 3: .22, 4: .32, 6: 1.75, 7: .85, 9: 7.5, 10: .62 }[t]; if (rr) addCyl(it.x, it.z, rr * it.s, it.y - 6, it.y + (t < 5 ? 9 : t === 6 ? 1.75 * it.s : t === 7 ? .95 * it.s : t === 9 ? 12 * it.s : 2 * it.s), t); } });
  };
  const addCyl = (x, z, r, y0, y1, t) => { const c = { x, z, r, y0, y1, t }; const i0 = Math.floor((x - r) / 12), i1 = Math.floor((x + r) / 12), j0 = Math.floor((z - r) / 12), j1 = Math.floor((z + r) / 12); for (let i = i0; i <= i1; i++) for (let j = j0; j <= j1; j++) { const k = (i + 512) * 2048 + j + 512; let a = W.cols.get(k); if (!a) W.cols.set(k, a = []); a.push(c); } };
  W.near = (x, z, fn) => { const i = Math.floor(x / 12), j = Math.floor(z / 12); for (let a = -1; a < 2; a++) for (let b = -1; b < 2; b++) { const l = W.cols.get((i + a + 512) * 2048 + j + b + 512); if (l) for (const c of l) fn(c); } };
  const bakeImpostors = renderer => {
    const S = F.tierName === 'low' ? 256 : 512, rt = new THREE.WebGLRenderTarget(S * 5, S * 2, { generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter, samples: 4 }); rt.texture.anisotropy = 4;
    const sc = new THREE.Scene(), V = `attribute vec4 aCol,aMat; varying vec2 vU; varying vec4 vC; varying float vL; varying vec3 vN; void main(){ vU=uv; vC=aCol; vL=aMat.z; vN=normal; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }`;
    const mk = (leaf, nrm) => new THREE.ShaderMaterial({ side: leaf ? THREE.DoubleSide : THREE.FrontSide, uniforms: { tx: { value: leaf ? F.tex.foliage : F.U.tAlb.value } }, vertexShader: V, fragmentShader: `varying vec2 vU; varying vec4 vC; varying float vL; varying vec3 vN; uniform ${leaf ? 'sampler2D' : 'mediump sampler2DArray'} tx; void main(){ ${leaf ? 'vec4 t=texture(tx,vU); if(t.a<.35) discard; vec3 c=t.rgb*mix(.45,1.,vC.a);' : 'vec3 c=texture(tx,vec3(vU,floor(vL*7.96875+.5))).rgb*vC.rgb*vC.rgb*mix(.5,1.,vC.a);'} gl_FragColor=${nrm ? 'vec4(normalize(vN)*.5+.5,1.)' : 'vec4(sqrt(c),1.)'}; }` });
    const mats = [[mk(0, 0), mk(1, 0)], [mk(0, 1), mk(1, 1)]], cam = new THREE.OrthographicCamera(-1, 1, 1, -1, .1, 100); cam.position.set(0, 0, 50); W.impH = [];
    renderer.setRenderTarget(rt); renderer.setClearColor(0x4a5a38, 0); renderer.clear(); const pc = renderer.autoClear; renderer.autoClear = false;
    ['pine', 'cedar', 'oak', 'birch', 'dead'].forEach((n, i) => { const ps = F.models[n]; let top = 0; ps.forEach(p => top = Math.max(top, p.geo.boundingBox.max.y)); const sz = top + 1.6; W.impH.push(sz); cam.left = -sz / 2; cam.right = sz / 2; cam.bottom = -.8; cam.top = sz - .8; cam.updateProjectionMatrix();
      for (let r = 0; r < 2; r++) { sc.clear(); ps.forEach((p, q) => sc.add(new THREE.Mesh(p.geo, mats[r][p.kind === 'leaf' ? 1 : 0]))); rt.viewport.set(i * S, r * S, S, S); rt.scissor.set(i * S, r * S, S, S); rt.scissorTest = true; renderer.setRenderTarget(rt); if (r) { renderer.setClearColor(0x808080, 0); renderer.clear(); } renderer.render(sc, cam); } });
    renderer.autoClear = pc; renderer.setRenderTarget(null); W.impRT = rt;
  };
  const impostors = scene => {
    const tr = items.filter(i => i.t <= T.DEAD), n = tr.length, g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute([-.5, 0, 0, .5, 0, 0, .5, 1, 0, -.5, 1, 0], 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute([0, 0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1], 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute([0, 0, 1, 0, 1, 1, 0, 1], 2)); g.setIndex([0, 1, 2, 0, 2, 3]);
    const a = new Float32Array(n * 4), b = new Float32Array(n * 3); tr.forEach((t, i) => { a.set([t.x, t.y, t.z, t.t], i * 4); b.set([t.s * W.impH[t.t], t.r > Math.PI ? 1 : 0, t.s], i * 3); }); g.setAttribute('iA', new THREE.InstancedBufferAttribute(a, 4)); g.setAttribute('iB', new THREE.InstancedBufferAttribute(b, 3)); g.instanceCount = n;
    W.lodU = { uLod: { value: new THREE.Vector4() }, tImp: { value: W.impRT.texture } };
    const m = new THREE.MeshLambertMaterial({ side: THREE.DoubleSide, alphaTest: .02, alphaToCoverage: true });
    F.patch(m, 'imp', { uniforms: W.lodU, vHead: `attribute vec4 iA; attribute vec3 iB; uniform vec4 uLod; varying vec2 vI; varying vec3 vR, vF; varying float vVar;`,
      vBegin: `vec3 fw=cameraPosition-iA.xyz; fw.y=0.; fw=normalize(fw); vec3 rt=vec3(fw.z,0.,-fw.x); vec3 transformed=iA.xyz+rt*position.x*iB.x+vec3(0.,(position.y*iB.x)-.8*iB.z,0.); if(distance(uLod.xz,iA.xz)<uLod.w) transformed=vec3(0.,-500.,0.); vI=vec2((iA.w+mix(uv.x,1.-uv.x,iB.y)*.97+.015)/5.,(uv.y*.965+.012)*.5); vR=rt*(iB.y>.5?-1.:1.); vF=fw; vVar=fract(sin(dot(iA.xz,vec2(12.98,78.23)))*43758.5);`,
      fHead: `uniform sampler2D tImp; uniform float uWet; varying vec2 vI; varying vec3 vR, vF; varying float vVar;`,
      f: { map_fragment: `vec4 t=texture(tImp,vI); vec2 dd=fwidth(vI)*vec2(textureSize(tImp,0)); float lod=max(0.,log2(max(dd.x,dd.y))); vec3 ic=clamp(t.rgb/max(t.a,.12),0.,1.); t.a*=1.+lod*.22; diffuseColor.a=clamp((t.a-.42)/max(fwidth(t.a),.05)+.5,0.,1.); diffuseColor.rgb=ic*ic*mix(vec3(.62,.76,.72),vec3(.98,.92,.72),vVar)*(1.-.25*uWet);`,
        normal_fragment_begin: `float faceDirection=1.; vec3 tn=texture(tImp,vI+vec2(0.,.5)).xyz*2.-1.; vec3 wn=normalize(vR*tn.x+vec3(0.,tn.y,0.)+vF*tn.z); vec3 normal=normalize((viewMatrix*vec4(wn,0.)).xyz); vec3 nonPerturbedNormal=normal;`,
        aomap_fragment: `{ reflectedLight.indirectDiffuse*=.85; reflectedLight.directDiffuse*=.80; vec3 V=normalize(cameraPosition-vFW); float back=pow(max(dot(-V,uSunDir),0.),3.); reflectedLight.directDiffuse+=diffuseColor.rgb*vec3(1.1,1.15,.45)*uSunCol*(back*.26+.02); }` } });
    const mesh = new THREE.Mesh(g, m); mesh.frustumCulled = false; scene.add(mesh);
  };
  const pools = [];
  const pool = (scene, geo, mat, cap, o) => { const m = new THREE.InstancedMesh(geo, mat, cap); m.count = 0; m.frustumCulled = false; m.instanceMatrix.setUsage(THREE.DynamicDrawUsage); m.castShadow = !!(o && o.cast); m.receiveShadow = !(o && o.norecv); if (o && o.depth) m.customDepthMaterial = o.depth; if (o && o.layer) m.layers.set(o.layer); scene.add(m); pools.push(m); return m; };
  const forest = scene => {
    const R = F.Q.treeR, hi = F.tierName === 'high', cap = hi ? 900 : 480, dep = new THREE.MeshDepthMaterial({ map: F.tex.foliage, alphaTest: .4, side: THREE.DoubleSide });
    const def = {}; ['pine', 'cedar', 'oak', 'birch', 'dead'].forEach((n, t) => def[t] = { R, lo: 0, m: F.models[n].map(p => pool(scene, p.geo, p.kind === 'leaf' ? W.leaf : W.uber, cap, { cast: true, depth: p.kind === 'leaf' ? dep : null })) });
    const one = (t, n, r, cp, cast) => def[t] = { R: r, m: [pool(scene, F.models[n][0].geo, F.models[n][0].kind === 'leaf' ? W.leaf : F.models[n][0].kind === 'rock' ? W.rock : W.uber, cp, { cast })] };
    const q = hi ? 1 : .7; one(T.BUSH, 'bush', 120 * q, 900, false); one(T.RL, 'rockL', 80 * q, 90, true); one(T.RM, 'rockM', 190 * q, 260, true); one(T.RS, 'rockS', 95 * q, 260, false); one(T.CLIFF, 'cliff', 230 * q, 100, true); one(T.STUMP, 'stump', 330, 90, true); one(T.LOG, 'log', 260, 60, true); one(T.LILY, 'lily', 130 * q, 160, false);
    def[T.RL].lo = 520; def[T.RL].far = pool(scene, F.models.rockL[1].geo, W.rock, 400); def[T.CLIFF].lo = 1600; def[T.CLIFF].far = pool(scene, F.models.cliff[1].geo, W.rock, 200);
    const cov = { grass: pool(scene, F.models.grass[0].geo, W.leaf, 5000, { layer: 3 }), fern: pool(scene, F.models.fern[0].geo, W.leaf, 900, { layer: 3 }), reed: pool(scene, F.models.reed[0].geo, W.leaf, 1500, { layer: 3 }) };
    const last = { x: 1e9, z: 0, dx: 0, dz: 0 }, put = (mesh, it) => { if (mesh.count >= mesh.instanceMatrix.count) return; Q.setFromAxisAngle(UP, it.r); M.compose(v1.set(it.x, it.y, it.z), Q, v2.setScalar(it.s)); mesh.setMatrixAt(mesh.count++, M); };
    W.updateForest = (cam, dir, force) => {
      if (!force && Math.hypot(cam.x - last.x, cam.z - last.z) < 5 && dir.x * last.dx + dir.z * last.dz > .975) return; last.x = cam.x; last.z = cam.z; last.dx = dir.x; last.dz = dir.z; W.lodU.uLod.value.set(cam.x, 0, cam.z, R);
      for (const p of pools) p.count = 0; const mr = 1600, ci = Math.floor((cam.x + H0) / CS), cj = Math.floor((cam.z + H0) / CS);
      for (const [k, list] of cells) { const i = Math.floor(k / 4096), j = k % 4096, cx = (i + .5) * CS - H0 - cam.x, cz = (j + .5) * CS - H0 - cam.z, cd = Math.hypot(cx, cz); if (cd > 60 && cx * dir.x + cz * dir.z < cd * .22 - 45) continue;
        for (const it of list) { const d = def[it.t], D = Math.hypot(it.x - cam.x, it.z - cam.z); if (D < d.R) for (const m of d.m) put(m, it); else if (d.far && D < d.lo) put(d.far, it); } }
      const r = F.Q.cover, g = 1.15, i0 = Math.floor((cam.x - r) / g), i1 = Math.ceil((cam.x + r) / g), j0 = Math.floor((cam.z - r) / g), j1 = Math.ceil((cam.z + r) / g), it = {};
      for (let i = i0; i <= i1; i++) for (let j = j0; j <= j1; j++) { const a = F.hash(i, j), b = F.hash(j + 17, i - 9), x = (i + a) * g, z = (j + b) * g, dx = x - cam.x, dz = z - cam.z, D = Math.hypot(dx, dz); if (D > r || (D > 12 && dx * dir.x + dz * dir.z < D * .2)) continue; const h = F.terrainH(x, z); if (h < -.75 || h > 60) continue; const c = canAt(x, z), sl = Math.abs(F.terrainH(x + .7, z) - h) + Math.abs(F.terrainH(x, z + .7) - h); if (sl > .85 || W.onPlatform(x, z)) continue;
        const e = F.hash(i * 3 + 1, j * 7 + 2), edge = 1 - .45 * F.ss(r * .6, r, D); it.x = x; it.z = z; it.y = h; it.r = e * 6.28;
        if (h < .22) { if (e < .22 && F.terrainH(x * 0 + i * g, z) < .6 && F.hash(Math.floor(x / 9), Math.floor(z / 9)) > .45) { it.s = (.7 + b * .6) * edge; put(cov.reed, it); } continue; } if (h < .5 && e < .5) continue;
        if (c > .30 && e < .13) { it.s = (.6 + b * .7) * edge; put(cov.fern, it); } else if (e < .86 - c * .5) { it.s = (.55 + b * .8) * edge; put(cov.grass, it); } }
      for (const p of pools) if (p.count) { p.instanceMatrix.clearUpdateRanges && p.instanceMatrix.clearUpdateRanges(); p.instanceMatrix.addUpdateRange && p.instanceMatrix.addUpdateRange(0, p.count * 16); p.instanceMatrix.needsUpdate = true; }
    };
  };

  /* ------------------------------------------------- structures + colliders */
  // local boxes [x0,x1,z0,z1,y0,y1]; walkable on top
  const D = {
    dock: [[-1.2, 1.2, -6, 6, .30, .77]], pier: [[-1.1, 1.1, -4.5, 4.5, .30, .77]], boathouse: [[-3.85, -2.55, -3.8, 3.8, .3, .77], [2.55, 3.85, -3.8, 3.8, .3, .77], [-2.6, 2.6, 2.5, 3.8, .3, .77]],
    cabin: [[-3.12, 3.12, -2.42, 2.42, -2, 3.6], [-3.1, 3.1, 2.42, 4.3, -2, .47], [-.85, .85, 4.3, 4.56, -2, .33], [-.85, .85, 4.56, 4.84, -2, .13]], tower: [[-2, 2, -2, 2, 8.8, 9.03], [-1.5, -1.4, -1.5, 1.5, 9.03, 10.05], [1.4, 1.5, -1.5, 1.5, 9.03, 10.05], [-1.5, 1.5, 1.4, 1.5, 9.03, 10.05], [-2.1, -1.7, -2.1, -1.7, -4, 3], [1.7, 2.1, -2.1, -1.7, -4, 3], [-2.1, -1.7, 1.7, 2.1, -4, 3], [1.7, 2.1, 1.7, 2.1, -4, 3]],
    ruins: [[1.72, 2.78, -.5, .5, -3, 3.2], [-2.78, -1.72, -.5, .5, -3, 3.2], [-5.6, -2.78, -.42, .42, -3, 2.2], [-7.6, -5.6, -.42, .42, -3, .9], [2.78, 4.7, -.42, .42, -3, 1.5], [4.7, 5.7, -.42, .42, -3, .6]], tent: [[-.9, .9, -1.4, 1.4, 0, 1.2]], campfire: [], sign: [], columns: [], ramp: []
  };
  W.rampY = t => -.75 + 3.45 * Math.pow(t, 1.25);
  const structures = scene => {
    for (const [k, x, z, yaw, y] of FA.world.structs) {
      const a = yaw * Math.PI / 180, m = new THREE.Mesh(F.models[k][0].geo, W.uber); m.position.set(x, y, z); m.rotation.y = a; m.updateMatrix(); m.matrixAutoUpdate = false; m.castShadow = m.receiveShadow = true; scene.add(m); const s = { k, x, z, y, a, c: Math.cos(a), s: Math.sin(a), mesh: m }; W.structs.push(s);
      for (const b of D[k]) W.boxes.push({ x, z, c: s.c, s: s.s, x0: b[0], x1: b[1], z0: b[2], z1: b[3], y0: y + b[4], y1: y + b[5], r: Math.hypot(Math.max(-b[0], b[1]), Math.max(-b[2], b[3])), k });
      if (k === 'ramp') W.ramps.push(s); if (k === 'campfire') { const hot = m.geometry, cold = W.coldFire || (W.coldFire = (() => { const g = hot.clone(), q = g.getAttribute('aMat'), c = g.getAttribute('aCol'); for (let i = 0; i < q.count; i++) if (q.getW(i) > .05) { q.setW(i, 0); c.setXYZ(i, .22, .20, .19); } return g; })()); m.geometry = cold; W.fires.push(Object.assign(s, { lit: false, hot })); } if (k === 'tower') W.ladders.push({ x: x + Math.sin(a) * -2.75, z: z + Math.cos(a) * -2.75, y0: y - 1, y1: y + 9.03, tx: x + Math.sin(a) * -1.3, tz: z + Math.cos(a) * -1.3 });
      if (k === 'columns') for (let i = 0; i < 6; i++) { const t = i / 6 * 6.2832, lx = Math.cos(t) * 5, lz = -Math.sin(t) * 5; addCyl(x + lx * s.c + lz * s.s, z - lx * s.s + lz * s.c, .55, y - 3, y + [4.6, 2.2, 3.6, 1.2, 4.2, 3][i], 20); }
      if (k === 'columns') addCyl(x, z, 1.6, y - 3, y + .45, 20); if (k === 'sign') addCyl(x, z, .12, y - 1, y + 2.4, 20);
    }
    W.buoys = FA.world.buoys.map(([x, z]) => { const m = new THREE.Mesh(F.models.buoy[0].geo, W.uber); m.position.set(x, 0, z); m.castShadow = true; scene.add(m); return { x, z, hx: x, hz: z, vx: 0, vz: 0, mesh: m }; });
    W.crates = FA.world.crates.map(([x, z], i) => ({ x, z, i, kind: 'crate' })); W.cans = FA.world.fuel.map(([x, z], i) => ({ x, z, i, kind: 'fuel' }));
    for (const c of W.crates) { c.mesh = new THREE.Mesh(F.models[c.i % 3 ? 'crate' : 'barrel'][0].geo, W.uber); c.r = .5; } for (const c of W.cans) { c.mesh = new THREE.Mesh(F.models.fuel[0].geo, W.uber); c.mesh.scale.setScalar(1.7); }
    for (const c of W.crates.concat(W.cans)) { c.mesh.position.set(c.x, 0, c.z); c.mesh.castShadow = true; scene.add(c.mesh); }
  };
  const loc = (b, x, z) => { const dx = x - b.x, dz = z - b.z; return [dx * b.c - dz * b.s, dx * b.s + dz * b.c]; };
  W.toLocal = loc;
  W.onPlatform = (x, z) => { for (const b of W.boxes) { if (Math.abs(x - b.x) > b.r || Math.abs(z - b.z) > b.r) continue; const [lx, lz] = loc(b, x, z); if (lx > b.x0 - .2 && lx < b.x1 + .2 && lz > b.z0 - .2 && lz < b.z1 + .2) return true; } return false; };
  /* highest walkable surface under (x,y,z) */
  W.floor = (x, y, z, step) => {
    let g = F.terrainH(x, z); for (const b of W.boxes) { if (Math.abs(x - b.x) > b.r + .3 || Math.abs(z - b.z) > b.r + .3 || b.y1 > y + step || b.y1 < g) continue; const [lx, lz] = loc(b, x, z); if (lx > b.x0 - .15 && lx < b.x1 + .15 && lz > b.z0 - .15 && lz < b.z1 + .15) g = b.y1; }
    for (const r of W.ramps) { const s = W.rampAt(r, x, z); if (s !== null && s < y + step && s > g) g = s; } W.near(x, z, c => { if ((c.t === 6 || c.t === 7 || c.t === 20 || c.t === 10) && c.y1 < y + step && c.y1 > g && Math.hypot(x - c.x, z - c.z) < c.r) g = c.y1; }); return g;
  };
  W.rampAt = (r, x, z, m) => { const dx = x - r.x, dz = z - r.z; if (dx * dx + dz * dz > 64) return null; const [lx, lz] = loc(r, x, z); if (Math.abs(lx) > 2.6 + (m || 0) || Math.abs(lz) > 6.5) return null; return W.rampY((6.5 - lz) / 13); };

  /* -------------------------------------------------- waterfall, mist, fire */
  const falls = scene => {
    const f = FA.world.fall, sx = -f.dz, sz = f.dx, rows = 60, colsN = 18, P = [], UV = [], I = []; W.fall = f;
    for (let i = 0; i <= rows; i++) { const t = i / rows; let d, y; if (t < .2) { d = -16 + 16 * t / .2; y = Math.max(f.y, F.terrainH(f.x + f.dx * d, f.z + f.dz * d) + .35); if (d > -3) y = f.y; } else { const q = (t - .2) / .8; d = f.run * 1.05 * Math.pow(q, .62); y = f.y - (f.y + 1) * Math.pow(q, 1.12); }
      for (let j = 0; j <= colsN; j++) { const u = j / colsN * 2 - 1, w = f.w * .5 * (.72 + .5 * t) * u, bow = (1 - u * u) * 1.6 * Math.min(1, Math.max(0, (t - .18) * 5)); P.push(f.x + f.dx * (d + bow) + sx * w, y, f.z + f.dz * (d + bow) + sz * w); UV.push(j / colsN, t); } }
    for (let i = 0; i < rows; i++) for (let j = 0; j < colsN; j++) { const a = i * (colsN + 1) + j; I.push(a, a + 1, a + colsN + 1, a + 1, a + colsN + 2, a + colsN + 1); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(UV, 2)); g.setIndex(I);
    const m = new THREE.Mesh(g, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, uniforms: F.U, vertexShader: `varying vec2 vU; varying vec3 vW; void main(){ vU=uv; vW=position; gl_Position=projectionMatrix*viewMatrix*vec4(position,1.); }`, fragmentShader: `varying vec2 vU; varying vec3 vW;` + F.GLSL + `void main(){ float t=uTime; float v=pow(vU.y,.72); float a=texture(tNoise,vec2(vU.x*1.6,v*1.25-t*.42)).r; float b=texture(tNoise,vec2(vU.x*4.7+.3,v*1.9-t*.62)).b; float c=texture(tNoise,vec2(vU.x*9.,v*3.4-t*.95)).g; float n=a*.45+b*.40+c*.32; float e=smoothstep(0.,.16,vU.x+(b-.5)*.22)*smoothstep(0.,.16,1.-vU.x+(a-.5)*.22); float al=smoothstep(.30,.62,n+.12*smoothstep(.2,1.,vU.y))*e; vec3 col=(uAmb*.95+uSunCol*.30)*mix(vec3(.45,.60,.70),vec3(1.05),smoothstep(.40,.82,n)); al=mix(al,max(al,e*.92),.6)*smoothstep(0.,.08,vU.y); col=applyFog(col,vW); gl_FragColor=vec4(col,al); }` }));
    m.layers.set(1); m.layers.enable(4); m.renderOrder = 2; m.frustumCulled = false; scene.add(m);
    const bx = f.x + f.dx * (f.run + 3), bz = f.z + f.dz * (f.run + 3); W.fallBase = { x: bx, z: bz }; F.water.U.uFall.value.set(bx, bz, 21, 0);
    // drifting mist sheets: plunge pool plus low banks between the islands
    const S = []; for (let i = 0; i < 26; i++) S.push([bx + (Math.random() - .5) * 26, Math.random() * 16, bz + (Math.random() - .5) * 26, 13 + Math.random() * 15, Math.random(), .34]);
    const gi = new THREE.InstancedBufferGeometry(); gi.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3)); gi.setIndex([0, 1, 2, 0, 2, 3]); gi.setAttribute('iP', new THREE.InstancedBufferAttribute(new Float32Array(S.flatMap(s => s.slice(0, 4))), 4)); gi.setAttribute('iQ', new THREE.InstancedBufferAttribute(new Float32Array(S.flatMap(s => s.slice(4))), 2)); gi.instanceCount = S.length;
    const mm = new THREE.Mesh(gi, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: Object.assign({ tS: { value: F.tex.splash } }, F.U), vertexShader: `attribute vec4 iP; attribute vec2 iQ; varying vec2 vU; varying float vA; varying vec3 vW; uniform float uTime; void main(){ float l=fract(uTime*.055+iQ.x); vec3 c=iP.xyz+vec3(sin(iQ.x*40.)*7.*l,l*13.,cos(iQ.x*40.)*7.*l); float s=iP.w*(.55+l*.9); vec4 v=viewMatrix*vec4(c,1.); float a=iQ.x*6.28+uTime*.04; v.xy+=mat2(cos(a),-sin(a),sin(a),cos(a))*position.xy*s; vU=position.xy*.25+vec2(.75,.75); vA=iQ.y*sin(l*3.1416)*smoothstep(4.,30.,-v.z); vW=c; gl_Position=projectionMatrix*v; }`, fragmentShader: `varying vec2 vU; varying float vA; varying vec3 vW; uniform sampler2D tS;` + F.GLSL + `void main(){ float a=texture(tS,vU).r*vA; vec3 c=applyFog(uAmb*.95+uSunCol*.24,vW); gl_FragColor=vec4(c,a); }` })); mm.layers.set(1); mm.layers.enable(4); mm.renderOrder = 5; mm.frustumCulled = false; scene.add(mm);
  };
  W.light = f => { f.lit = f.flame.visible = true; f.mesh.geometry = f.hot; };
  const flames = scene => {
    const g = new THREE.PlaneGeometry(1.25, 1.6); g.translate(0, .76, 0); W.fireMat = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, uniforms: F.U, vertexShader: `varying vec2 vU; void main(){ vU=uv; vec3 c=modelMatrix[3].xyz; vec3 f=cameraPosition-c; f.y=0.; f=normalize(f); vec3 r=vec3(f.z,0.,-f.x); gl_Position=projectionMatrix*viewMatrix*vec4(c+r*position.x+vec3(0.,position.y,0.),1.); }`, fragmentShader: `varying vec2 vU; uniform sampler2D tNoise; uniform float uTime; void main(){ vec2 u=vU; float n=texture(tNoise,vec2(u.x*.55,u.y*.34-uTime*.62)).r*.6+texture(tNoise,vec2(u.x*1.3+.3,u.y*.8-uTime*1.05)).b*.5; float x=(u.x-.5)*2.; x+=(n-.5)*.55*u.y; float sh=(1.-smoothstep(0.,.62*(1.-u.y*.78),abs(x)))*smoothstep(0.,.08,u.y); float f=smoothstep(.18,.75,sh*(1.35-u.y*1.25)+n*.75-.45); vec3 c=mix(vec3(1.,.16,.02),vec3(1.,.72,.24),smoothstep(.35,.95,f*(1.2-u.y*.7))); gl_FragColor=vec4((c*f*5.5)*.42,f); }` });
    for (const f of W.fires) { f.flame = new THREE.Mesh(g, W.fireMat); f.flame.position.set(f.x, f.y + .1, f.z); f.flame.layers.set(1); f.flame.layers.enable(4); f.flame.renderOrder = 6; f.flame.visible = false; scene.add(f.flame); }
  };
  W.build = async (scene, renderer, tick) => {
    W.uber = F.uberMaterial(false); W.rock = F.rockMaterial(); W.leaf = F.leafMaterial(); await tick('Raising the forest'); terrain(scene); await loadInst(); structures(scene); await tick('Carving the waterfall'); bakeImpostors(renderer); impostors(scene); forest(scene); falls(scene); flames(scene);
  };
  W.names = [['Home Landing', -140, -40, 38], ['Drowned Village', -262, 240, 60], ['The Forest Channel', -330, -110, 60], ['Thunder Falls', 0, 0, 55], ['Old Arch Island', -8, -255, 32], ['Temple Ruins', 392, 40, 55], ['Fisher’s Lookout', 95, 92, 30], ['Dead Man’s Shallows', 150, 330, 75], ['North Cabin', 60, -370, 40], ['South Watch', 402, 375, 45], ['Pine Hollow', -335, 292, 34], ['Hermit’s Island', -28, 250, 36]];
  return W;
})();
