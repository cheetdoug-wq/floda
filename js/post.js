/* FLODA renderer: reflection -> opaque -> water/transparent -> bloom + sun shafts -> grade */
'use strict';
F.post = (() => {
  const R = {}, HF = THREE.HalfFloatType; let r, scene, cam, rc, rtS, rtM, rtR, bl = [], ray, quad, qs, qc, scale = 1, pm, envRT, envSc, W = 0, H = 0;
  const pass = (fs, un, def) => new THREE.ShaderMaterial({ depthTest: false, depthWrite: false, uniforms: un, defines: def || {}, vertexShader: 'varying vec2 vU; void main(){ vU=uv; gl_Position=vec4(position.xy,0.,1.); }', fragmentShader: 'varying vec2 vU;' + fs });
  const M = {};
  R.init = (renderer, sc, camera) => {
    r = renderer; scene = sc; cam = camera; rc = new THREE.PerspectiveCamera(); rc.layers.enable(4); qs = new THREE.Scene(); qc = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1); quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2)); quad.frustumCulled = false; qs.add(quad); pm = new THREE.PMREMGenerator(r); envSc = new THREE.Scene(); const d = F.sky.dome(); envSc.add(d);
    M.copy = pass('uniform sampler2D a; uniform highp sampler2D d; void main(){ vec4 q=texture(a,vU); gl_FragColor=vec4(dot(q.rgb,q.rgb)<1e7?q.rgb:vec3(.5),1.); gl_FragDepth=texture(d,vU).r; }', { a: { value: null }, d: { value: null } }); M.copy.depthTest = true; M.copy.depthWrite = true; M.copy.depthFunc = THREE.AlwaysDepth;
    M.down = pass('uniform sampler2D a; uniform vec2 px; uniform float th; vec3 S(vec2 p){ vec3 q=texture(a,p).rgb; return dot(q,q)<1e7?min(max(q,vec3(0.)),vec3(30.)):vec3(0.); } void main(){ vec3 c=S(vU)*.25; for(int i=0;i<4;i++){ vec2 o=vec2(i<2?-1.:1.,(i&1)==0?-1.:1.); c+=S(vU+o*px)*.125; c+=S(vU+vec2(i<2?float(i*2-1):0.,i>1?float(i*2-5):0.)*px)*.0625; } if(th>0.){ float l=max(c.r,max(c.g,c.b)); c*=smoothstep(th*.6,th*2.2,l); } gl_FragColor=vec4(c,1.); }', { a: { value: null }, px: { value: new THREE.Vector2() }, th: { value: 0 } });
    M.up = pass('uniform sampler2D a; uniform vec2 px; uniform float k; void main(){ vec3 c=vec3(0.); for(int i=-1;i<2;i++) for(int j=-1;j<2;j++) c+=texture(a,vU+vec2(i,j)*px).rgb*float((2-abs(i))*(2-abs(j))); gl_FragColor=vec4(c/16.*k,1.); }', { a: { value: null }, px: { value: new THREE.Vector2() }, k: { value: 1 } }); M.up.blending = THREE.CustomBlending; M.up.blendSrc = THREE.OneFactor; M.up.blendDst = THREE.OneFactor; M.up.transparent = true;
    M.ray = pass('uniform sampler2D a; uniform highp sampler2D d; uniform vec2 s; uniform float k; void main(){ vec2 st=(s-vU)/26.; vec2 p=vU+st*fract(52.98*fract(dot(gl_FragCoord.xy,vec2(.0671,.00584)))); float w=1.; vec3 c=vec3(0.); for(int i=0;i<26;i++){ if(p.x>0.&&p.x<1.&&p.y>0.&&p.y<1.) c+=min(texture(a,p).rgb,vec3(3.))*step(.99999,texture(d,p).r)*w; w*=.935; p+=st; } float f=1.-smoothstep(.0,1.05,distance(vU,s)); gl_FragColor=vec4(c/26.*k*f,1.); }', { a: { value: null }, d: { value: null }, s: { value: new THREE.Vector2() }, k: { value: 0 } });
    M.out = pass(`uniform sampler2D a,b,g; uniform highp sampler2D d; uniform float ex,rk,uw,t,dr,asp; uniform vec2 nf; uniform vec3 uwc,tint;
      vec3 aces(vec3 x){ return clamp((x*(2.51*x+.03))/(x*(2.43*x+.59)+.14),0.,1.); } float hs(vec2 p){ return fract(sin(dot(p,vec2(12.9898,78.233)))*43758.5453); }
      void main(){ vec2 u=vU; if(uw>.5) u+=vec2(sin(u.y*17.+t*1.7),cos(u.x*14.+t*1.4))*.0028;
        if(dr>.01){ for(int k=0;k<2;k++){ float sc=k==0?7.:13.; vec2 q=vec2(u.x*asp,u.y+t*.012*float(k+1))*sc; vec2 c=floor(q); float h=hs(c+float(k)*9.); vec2 o=vec2(hs(c+3.),hs(c+7.))*.5+.25; vec2 e=fract(q)-o; float rr=.10+.17*hs(c+11.); float m=1.-smoothstep(rr*.25,rr,length(e*vec2(1.,.85))); u-=e*m*step(h,dr*.38)*.42/sc*vec2(1./asp,1.)*1.7; } }
        vec3 c=texture(a,u).rgb; if(!(dot(c,c)<1e9)) c=vec3(1.); if(uw>.5){ float z=texture(d,u).r*2.-1.; float L=2.*nf.x*nf.y/(nf.y+nf.x-z*(nf.y-nf.x)); c=mix(uwc,c*vec3(.55,.9,1.),exp(-L*.045)); }
        c+=texture(b,u).rgb*.115; c+=texture(g,u).rgb*rk; c*=ex; vec2 v=vU-.5; c*=1.-dot(v,v)*.62; c=aces(c*.80); float l=dot(c,vec3(.2126,.7152,.0722)); c=mix(vec3(l),c,1.13); c=mix(c,c*c*(3.-2.*c),.22); c*=tint;
        c=mix(c*12.92,1.055*pow(max(c,vec3(0.)),vec3(1./2.4))-.055,step(.0031308,c)); c+=(hs(gl_FragCoord.xy+fract(t)*61.)-.5)*.011; gl_FragColor=vec4(c,1.); }`,
      { a: { value: null }, b: { value: null }, g: { value: null }, d: { value: null }, ex: { value: 1 }, rk: { value: 1 }, uw: { value: 0 }, t: { value: 0 }, dr: { value: 0 }, asp: { value: 1 }, nf: { value: new THREE.Vector2() }, uwc: { value: new THREE.Color() }, tint: { value: new THREE.Color(1, 1, 1) } });
  };
  const rt = (w, h, o) => new THREE.WebGLRenderTarget(Math.max(2, w | 0), Math.max(2, h | 0), Object.assign({ type: HF, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, depthBuffer: false }, o));
  R.resize = (w, h) => {
    const dpr = Math.min(window.devicePixelRatio || 1, F.Q.dpr) * scale; r.setPixelRatio(1); r.setSize(Math.round(w * dpr), Math.round(h * dpr), false); W = r.domElement.width; H = r.domElement.height;[rtS, rtM, rtR, ray, ...bl].forEach(t => { if (t) { t.depthTexture && t.depthTexture.dispose(); t.dispose(); } });
    rtS = rt(W, H, { depthBuffer: true, samples: F.Q.msaa }); rtS.depthTexture = new THREE.DepthTexture(W, H, THREE.UnsignedIntType); rtS.depthTexture.minFilter = rtS.depthTexture.magFilter = THREE.NearestFilter; rtM = rt(W, H, { depthBuffer: true }); rtR = rt(W * F.Q.refl, H * F.Q.refl, { depthBuffer: true }); bl = []; for (let i = 1; i < 7; i++) bl.push(rt(W >> i, H >> i)); ray = rt(W >> 2, H >> 2); cam.aspect = w / h; F.water.U.uRes.value.set(W, H);
  };
  /* build every shader in the background so the page never freezes; report real progress */
  R.warm = async tick => {
    r.setRenderTarget(rtS); cam.layers.enableAll(); r.compile(scene, cam); cam.layers.set(0); for (const k in M) { quad.material = M[k]; r.compile(qs, qc); } r.setRenderTarget(null);
    const t0 = performance.now(), ps = r.info.programs.slice(); for (;;) { const n = ps.filter(p => p.isReady()).length; await tick(n / ps.length); if (n === ps.length || performance.now() - t0 > 60000) return; await new Promise(k => setTimeout(k, 60)); }
  };
  R.setScale = s => { scale = s; }; R.getScale = () => scale; R.size = () => [W, H];
  const draw = (m, t) => { quad.material = m; r.setRenderTarget(t); r.render(qs, qc); };
  const n = F.V3(0, 1, 0), p = F.V3(), l = F.V3(), rot = new THREE.Matrix4(), pl = new THREE.Plane(), cp = new THREE.Vector4(), q = new THREE.Vector4(), bias = new THREE.Matrix4().set(.5, 0, 0, .5, 0, .5, 0, .5, 0, 0, .5, .5, 0, 0, 0, 1), sp = F.V3(); let envT = 0;
  R.env = dt => { envT -= dt; if (F.sky.dirty && envT <= 0) { envT = .7; F.sky.dirty = false; F.U.uDisc.value = 0; const o = envRT; envRT = pm.fromScene(envSc, 0, .1, 10); scene.environment = envRT.texture; if (o) o.dispose(); F.U.uDisc.value = 1; } };
  R.render = (dt, o) => {
    const U = F.water.U; cam.updateMatrixWorld(); R.env(dt); r.shadowMap.needsUpdate = true; r.autoClear = true; const under = o.under;
    if (!under) { // mirror the camera in the mean water plane, clip obliquely at the surface
      p.setFromMatrixPosition(cam.matrixWorld); rot.extractRotation(cam.matrixWorld); rc.position.set(p.x, -p.y, p.z); l.set(0, 0, -1).applyMatrix4(rot).add(p); l.y = -l.y; rc.up.set(0, 1, 0).applyMatrix4(rot); rc.up.y = -rc.up.y; rc.up.negate().negate(); rc.up.reflect(n); rc.up.set(0, 1, 0).applyMatrix4(rot).reflect(n); rc.lookAt(l); rc.near = cam.near; rc.far = cam.far; rc.updateMatrixWorld(); rc.projectionMatrix.copy(cam.projectionMatrix);
      U.uReflM.value.copy(bias).multiply(rc.projectionMatrix).multiply(rc.matrixWorldInverse);
      pl.setFromNormalAndCoplanarPoint(n, sp.set(0, -.12, 0)); pl.applyMatrix4(rc.matrixWorldInverse); cp.set(pl.normal.x, pl.normal.y, pl.normal.z, pl.constant); const m = rc.projectionMatrix, e = m.elements; q.x = (Math.sign(cp.x) + e[8]) / e[0]; q.y = (Math.sign(cp.y) + e[9]) / e[5]; q.z = -1; q.w = (1 + e[10]) / e[14]; cp.multiplyScalar(2 / cp.dot(q)); e[2] = cp.x; e[6] = cp.y; e[10] = cp.z + 1; e[14] = cp.w; rc.projectionMatrixInverse.copy(m).invert();
      F.U.uDisc.value = .06; r.setRenderTarget(rtR); r.render(scene, rc); F.U.uDisc.value = 1;
    }
    cam.layers.set(0); cam.layers.enable(3); r.setRenderTarget(rtS); r.render(scene, cam);
    M.copy.uniforms.a.value = rtS.texture; M.copy.uniforms.d.value = rtS.depthTexture; draw(M.copy, rtM); r.autoClear = false; U.tRefl.value = rtR.texture; U.tScene.value = rtS.texture; U.tSceneD.value = rtS.depthTexture; U.uNF.value.set(cam.near, cam.far); cam.layers.set(1); r.render(scene, cam); cam.layers.set(0);
    let src = rtM; for (let i = 0; i < bl.length; i++) { M.down.uniforms.a.value = src.texture; M.down.uniforms.px.value.set(1 / src.width, 1 / src.height); M.down.uniforms.th.value = i ? 0 : 1.0; draw(M.down, bl[i]); src = bl[i]; } for (let i = bl.length - 1; i > 0; i--) { M.up.uniforms.a.value = bl[i].texture; M.up.uniforms.px.value.set(1 / bl[i].width, 1 / bl[i].height); M.up.uniforms.k.value = .92; draw(M.up, bl[i - 1]); }
    sp.copy(F.U.uSunDir.value).multiplyScalar(500).add(cam.position).project(cam); const vis = sp.z < 1 ? F.clamp(1.5 - Math.max(Math.abs(sp.x), Math.abs(sp.y)), 0, 1) : 0; let rk = 0; if (F.Q.rays && vis > 0 && !under) { rk = vis * (1 - F.sky.cur.w.grey) * .42 * F.clamp(1.15 - F.U.uSunDir.value.y * 1.2, .1, 1); const u_ = M.ray.uniforms; u_.a.value = rtS.texture; u_.d.value = rtS.depthTexture; u_.s.value.set(sp.x * .5 + .5, sp.y * .5 + .5); u_.k.value = 1; draw(M.ray, ray); }
    const u = M.out.uniforms; u.a.value = rtM.texture; u.b.value = bl[0].texture; u.g.value = ray.texture; u.d.value = rtS.depthTexture; u.ex.value = F.sky.exposure; u.rk.value = rk; u.uw.value = under ? 1 : 0; u.t.value = F.U.uTime.value % 1000; u.dr.value = o.drops || 0; u.asp.value = W / H; u.nf.value.set(cam.near, cam.far); u.uwc.value.copy(F.water.U.uShal.value).multiply(F.U.uAmb.value).multiplyScalar(1.5); draw(M.out, null); r.autoClear = true;
  };
  return R;
})();
