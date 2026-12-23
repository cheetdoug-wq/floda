/* FLODA sky: lighting presets, cloud dome, rain, lightning */
'use strict';
F.GLSL_ENV = /* glsl */`
uniform vec3 uZen, uHor;
vec3 skyBase(vec3 d){ float y=max(d.y,0.); vec3 c=mix(uHor,uZen,pow(smoothstep(0.,.72,y),.62)); float s=max(dot(d,uSunDir),0.); float low=1.-smoothstep(.0,.5,y); c+=uFogSun*(pow(s,9.)*.42*low+pow(s,3.5)*.14*low+pow(s,90.)*.55); return c+uFlash*vec3(.30,.34,.42); }
`;
F.sky = (() => {
  const S = {}, c = (r, g, b) => new THREE.Color(r, g, b), sd = (az, el) => { az *= Math.PI / 180; el *= Math.PI / 180; return F.V3(Math.sin(az) * Math.cos(el), Math.sin(el), -Math.cos(az) * Math.cos(el)); };
  /* azimuth 0 = north, where the boat starts out facing */
  S.TIMES = {
    morning: { sun: sd(-7, 13), sunC: c(4.6, 3.35, 2.05), zen: c(.085, .235, .62), hor: c(.52, .66, .86), fog: c(.42, .56, .78), fogS: c(1.55, 1.10, .62), amb: c(.40, .55, .86), ground: c(.12, .14, .12), lit: c(1.35, 1.12, .92), dk: c(.38, .48, .68), exp: 1.0, mist: .0052 },
    noon:    { sun: sd(38, 56), sunC: c(4.9, 4.6, 4.0), zen: c(.055, .22, .66), hor: c(.42, .66, .96), fog: c(.46, .65, .92), fogS: c(.72, .80, .92), amb: c(.46, .62, .92), ground: c(.17, .19, .14), lit: c(1.45, 1.42, 1.38), dk: c(.55, .64, .80), exp: .92, mist: .0010 },
    evening: { sun: sd(-24, 8.5), sunC: c(4.4, 2.35, 1.0), zen: c(.075, .13, .36), hor: c(.86, .50, .33), fog: c(.40, .33, .42), fogS: c(1.65, .82, .32), amb: c(.40, .38, .56), ground: c(.12, .10, .09), lit: c(1.45, .80, .46), dk: c(.26, .22, .34), exp: 1.05, mist: .0036 },
    sunset:  { sun: sd(-16, 4.2), sunC: c(3.6, 1.45, .45), zen: c(.050, .070, .22), hor: c(.86, .34, .17), fog: c(.30, .20, .27), fogS: c(1.7, .62, .18), amb: c(.32, .27, .42), ground: c(.09, .07, .08), lit: c(1.5, .55, .24), dk: c(.17, .12, .21), exp: 1.18, mist: .003 }
  };
  S.WEATHER = {
    clear: { cov: .46, sun: 1, grey: 0, den: .00052, mist: 1, sea: .62, chop: .62, rain: 0, wind: .8, crest: 0, hf: .012 },
    fog:   { cov: .74, sun: .38, grey: .55, den: .0058, mist: 2.6, sea: .30, chop: .34, rain: 0, wind: .35, crest: 0, hf: .009 },
    rain:  { cov: .88, sun: .20, grey: .72, den: .0021, mist: 1.0, sea: 1.25, chop: 1.05, rain: .65, wind: 1.6, crest: .35, hf: .008 },
    storm: { cov: 1.05, sun: .09, grey: .90, den: .0026, mist: .5, sea: 3.1, chop: 1.5, rain: 1, wind: 3.0, crest: 1, hf: .006 }
  };
  S.time = F.store.get('time', 'morning'); S.weather = F.store.get('weather', 'clear'); if (!S.TIMES[S.time]) S.time = 'morning'; if (!S.WEATHER[S.weather]) S.weather = 'clear';
  const cur = { t: {}, w: {} }; S.cur = cur; S.dirty = true;
  const snap = () => { const t = S.TIMES[S.time], w = S.WEATHER[S.weather]; for (const k in t) cur.t[k] = t[k].clone ? t[k].clone() : t[k]; Object.assign(cur.w, w); };
  snap();
  S.set = (t, w) => { S.time = t || S.time; S.weather = w || S.weather; F.store.set('time', S.time); F.store.set('weather', S.weather); S.moving = 1; };
  S.dome = () => {
    const m = new THREE.ShaderMaterial({ side: THREE.BackSide, depthWrite: false, uniforms: F.U,
      vertexShader: `varying vec3 vD; void main(){ vD=position; vec4 p=projectionMatrix*vec4(mat3(viewMatrix)*position,1.); gl_Position=p.xyww; }`,
      fragmentShader: `varying vec3 vD; uniform vec4 uCloud; uniform vec3 uCloudLit, uCloudDk; uniform float uDisc;` + F.GLSL + F.GLSL_ENV + /* glsl */`
      float dens(vec2 p){ vec3 a=texture(tNoise,p*.105+uTime*.00045).rgb; vec3 b=texture(tNoise,p*.37-uTime*.0007).rgb; vec3 e=texture(tNoise,p*1.31+uTime*.001).rgb; return a.r*.62+a.b*.30+b.r*.24+b.g*.13+e.g*.075+e.r*.05-.20; }
      void main(){ vec3 d=normalize(vD); vec3 col=skyBase(d); 
        float az=atan(d.x,-d.z); float rg=.060+.050*texture(tNoise,vec2(az*.31,.31)).b+.030*texture(tNoise,vec2(az*1.27,.71)).r+.010*texture(tNoise,vec2(az*5.1,.11)).g; 
        if(d.y>.005){ vec2 p=d.xz/(d.y+.085); float cv=uCloud.x; float n=dens(p); float th=mix(.80,.16,cv); float k=smoothstep(th,th+.20,n)*smoothstep(.02,.16,d.y);
          vec2 sdr=normalize(uSunDir.xz+1e-4)*.10; float n2=dens(p+sdr*(1.-uSunDir.y*.6)); float lit=clamp(.62+(n-n2)*3.6,0.,1.); float s=max(dot(d,uSunDir),0.);
          float thick=smoothstep(th,th+.42,n); vec3 cc=mix(uCloudLit,uCloudDk,clamp(thick*.85+(1.-lit)*.75-.25,0.,1.)); cc+=uFogSun*pow(s,12.)*(1.-thick)*.9; cc=mix(cc,skyBase(d),.22+.45*(1.-smoothstep(.03,.28,d.y)));
          cc+=uFlash*vec3(.6,.65,.8)*smoothstep(.2,.7,n2); col=mix(col,cc,k*.96);
          if(cv<.7){ float ci=texture(tNoise,p*vec2(.030,.11)+uTime*.0002).b; col=mix(col,uCloudLit*.9,smoothstep(.52,.85,ci)*.22*smoothstep(.05,.3,d.y)); } }
        float sd_=dot(d,uSunDir); vec3 sun=uSunCol*(smoothstep(.99955,.99985,sd_)*26.+pow(max(sd_,0.),900.)*3.2)*uDisc; col+=sun*step(rg*.2,d.y);
        vec3 mt=mix(uFogCol*.80,uHor*.55,.35); float mm=1.-smoothstep(rg-.004,rg,d.y); col=mix(col,mix(mt,fogColour(d),.35+.5*(1.-smoothstep(0.,rg,d.y))),mm);
        gl_FragColor=vec4(min(col,vec3(40.)),1.); }` });
    const o = new THREE.Mesh(new THREE.SphereGeometry(1, 40, 24), m); o.frustumCulled = false; o.renderOrder = -10; S.mat = m; return o;
  };
  const grey = new THREE.Color();
  S.apply = () => {
    const t = cur.t, w = cur.w, U = F.U, g = w.grey, mixG = (dst, src, k, lum) => { const l = (src.r * .3 + src.g * .5 + src.b * .2) * lum; grey.setRGB(l * .92, l * .98, l * 1.08); dst.copy(src).lerp(grey, k); };
    U.uSunDir.value.copy(t.sun).normalize(); U.uSunCol.value.copy(t.sunC).multiplyScalar(w.sun); mixG(U.uZen.value, t.zen, g, .62); mixG(U.uHor.value, t.hor, g, .55); mixG(U.uFogCol.value, t.fog, g, .60); mixG(U.uFogSun.value, t.fogS, g, .55); mixG(U.uAmb.value, t.amb, g * .8, .72);
    mixG(U.uCloudLit.value, t.lit, g, .42); mixG(U.uCloudDk.value, t.dk, g, .40); U.uFogSun.value.multiplyScalar(1 - g * .35);
    U.uFog.value.set(w.den, w.hf, t.mist * w.mist, .19); U.uCloud.value.x = w.cov; U.uWind.value = w.wind; U.uWet.value = w.rain;
    if (S.light) { S.light.color.copy(U.uSunCol.value); S.light.intensity = 1; S.hemi.color.copy(U.uAmb.value); S.hemi.groundColor.copy(t.ground).multiplyScalar(1 - g * .4); S.hemi.intensity = 1.55; }
    F.water.sea = w.sea; F.water.U.uChop.value = w.chop; F.water.U.uRain.value = w.rain; F.water.U.uCrest.value = w.crest; S.exposure = t.exp * (1 + g * .22); U.uGlow.value = 1 + (t.exp - 1) * 6 + g;
  };
  let flashT = 8, flash = 0;
  S.update = dt => {
    F.U.uTime.value += dt;
    if (S.moving > 0) { const k = 1 - Math.exp(-dt * 1.6), T = S.TIMES[S.time], W = S.WEATHER[S.weather]; for (const q in T) if (T[q].clone) cur.t[q].lerp(T[q], k); else cur.t[q] = F.lerp(cur.t[q], T[q], k); for (const q in W) cur.w[q] = F.lerp(cur.w[q], W[q], k); S.moving -= dt * .16; if (S.moving <= 0) snap(); S.apply(); S.dirty = true; }
    if (cur.w.crest > .7) { flashT -= dt; if (flashT < 0) { flashT = 5 + Math.random() * 11; flash = 1; const d = 600 + Math.random() * 2500; F.audio && F.audio.thunder(d / 340, 1 - d / 4000); } }
    flash = Math.max(0, flash - dt * 2.4); F.U.uFlash.value = flash > 0 ? flash * (Math.sin(flash * 37) > -.3 ? 1 : .25) * 1.5 : 0;
  };
  S.rain = () => {
    const n = F.touch ? 1800 : 3600, g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, 0, 0, 1, 0, 0, 1, 1, 0, -1, 1, 0]), 3)); g.setIndex([0, 1, 2, 0, 2, 3]); const s = new Float32Array(n * 4); for (let i = 0; i < n * 4; i++) s[i] = Math.random(); g.setAttribute('seed', new THREE.InstancedBufferAttribute(s, 4)); g.instanceCount = n;
    const m = new THREE.Mesh(g, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: Object.assign({ uRain: F.water.U.uRain }, F.U), vertexShader: `attribute vec4 seed; uniform float uTime, uRain, uWind; varying float vA; void main(){ vec3 B=vec3(44.,24.,44.); vec3 p=seed.xyz*B; p.y-=uTime*(17.+seed.w*7.); p.x+=uTime*uWind*1.6; p=mod(p-cameraPosition,B)-B*.5+cameraPosition; vec3 dir=normalize(vec3(uWind*.09,-1.,0.)); vec3 v=normalize(p-cameraPosition); vec3 sd=normalize(cross(dir,v)); float D=distance(p,cameraPosition); p+=sd*position.x*(.0045+.0009*D)-dir*position.y*(.55+.35*seed.w); vA=step(seed.w*.98,uRain)*smoothstep(1.,3.,D)*(1.-smoothstep(16.,22.,D)); gl_Position=projectionMatrix*viewMatrix*vec4(p,1.); }`, fragmentShader: `uniform vec3 uAmb,uSunCol; varying float vA; void main(){ gl_FragColor=vec4(uAmb*.9+uSunCol*.2,vA*.30); }` })); m.frustumCulled = false; m.layers.set(1); m.renderOrder = 9; return m;
  };
  return S;
})();
