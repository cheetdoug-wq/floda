/* FLODA core: shared state, asset decoding, shared shader code, patched materials */
'use strict';
const F = { U: {}, tex: {}, models: {}, V3: (x, y, z) => new THREE.Vector3(x, y, z) };
F.clamp = (x, a, b) => x < a ? a : x > b ? b : x;
F.lerp = (a, b, t) => a + (b - a) * t;
F.ss = (a, b, x) => { const t = F.clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
F.damp = (a, b, k, dt) => F.lerp(a, b, 1 - Math.exp(-k * dt));
F.hash = (x, y) => { const s = Math.sin(x * 127.1 + y * 311.7) * 43758.5453; return s - Math.floor(s); };

/* ---- quality tiers ---------------------------------------------------- */
F.TIERS = {
  low:    { name: 'Low',    dpr: 1.0,  refl: .30, msaa: 2, shadow: 1024, shadowR: 42, treeR: 42, cover: 22, layer: 512,  lod: 1, taps: 1, grid: [120, 128], spray: 700,  rays: 0, wave3: 64 },
  medium: { name: 'Medium', dpr: 1.35, refl: .42, msaa: 4, shadow: 1536, shadowR: 55, treeR: 62, cover: 32, layer: 512,  lod: 0, taps: 1, grid: [150, 160], spray: 1100, rays: 1, wave3: 128 },
  high:   { name: 'High',   dpr: 1.75, refl: .55, msaa: 4, shadow: 2048, shadowR: 70, treeR: 88, cover: 44, layer: 1024, lod: 0, taps: 3, grid: [190, 224], spray: 1800, rays: 1, wave3: 128 }
};
F.touch = matchMedia('(pointer:coarse)').matches || navigator.maxTouchPoints > 1 && /iPad|iPhone|Android/.test(navigator.userAgent) || (navigator.maxTouchPoints > 1 && /Mac/.test(navigator.platform));
F.store = { get(k, d) { try { const v = localStorage.getItem('floda.' + k); return v === null ? d : JSON.parse(v); } catch (e) { return d; } }, set(k, v) { try { localStorage.setItem('floda.' + k, JSON.stringify(v)); } catch (e) {} } };
/* choose a tier the device can really run; the player's own choice always wins */
F.gpu = (() => { try { const g = document.createElement('canvas').getContext('webgl2'); if (!g) return 'none'; const e = g.getExtension('WEBGL_debug_renderer_info'), n = String(g.getParameter(e ? e.UNMASKED_RENDERER_WEBGL : g.RENDERER)); const l = g.getExtension('WEBGL_lose_context'); if (l) l.loseContext(); return n; } catch (e) { return ''; } })();
F.autoTier = () => {
  const g = F.gpu, ua = navigator.userAgent, weak = (navigator.deviceMemory || 8) <= 4 || (navigator.hardwareConcurrency || 8) <= 4;
  if (/SwiftShader|llvmpipe|Software|Basic Render/i.test(g) || /CrOS/.test(ua)) return 'low';
  if (F.touch) return /Apple/i.test(g) ? 'medium' : 'low';
  if (/Apple M\d|Apple GPU|NVIDIA|GeForce|RTX|Radeon (Pro|RX)/i.test(g)) return weak && !/Apple/i.test(g) ? 'medium' : 'high';
  return weak || /Intel|Mali|Adreno|PowerVR/i.test(g) ? 'low' : 'medium';
};
F.tierName = F.store.get('quality', null) || F.autoTier();
/* if the last start never reached the title screen, begin one step lower */
{ const died = F.store.get('booting', null); if (died && F.TIERS[died]) { F.tierName = died === 'high' ? 'medium' : 'low'; F.store.set('quality', F.tierName); } F.store.set('booting', F.tierName); }
if (!F.TIERS[F.tierName]) F.tierName = 'medium';
F.Q = F.TIERS[F.tierName];

/* ---- decoding ----------------------------------------------------------- */
F.unb64 = s => { const b = atob(s), n = b.length, a = new Uint8Array(n); for (let i = 0; i < n; i++) a[i] = b.charCodeAt(i); return a; };
F.inflate = async s => new Uint8Array(await new Response(new Blob([F.unb64(s)]).stream().pipeThrough(new DecompressionStream('deflate'))).arrayBuffer());
F.image = src => new Promise((ok, no) => { const i = new Image(); i.onload = () => ok(i); i.onerror = no; i.src = src; });
F.pixels = (img, w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h; const x = c.getContext('2d', { willReadFrequently: true }); x.drawImage(img, 0, 0, w, h); return x.getImageData(0, 0, w, h).data; };
F.texture = (img, srgb, aniso) => { const t = new THREE.Texture(img); t.flipY = false; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace; t.anisotropy = aniso || 1; t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter; t.needsUpdate = true; return t; };
F.loadLayers = async (pre, srgb) => {
  const S = F.Q.layer, out = new Uint8Array(S * S * 4 * 8);
  for (let i = 0; i < 8; i++) { out.set(F.pixels(await F.image(FA[pre + i]), S, S), i * S * S * 4); FA[pre + i] = null; }
  const t = new THREE.DataArrayTexture(out, S, S, 8); t.format = THREE.RGBAFormat; t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.anisotropy = F.tierName === 'high' ? 8 : 4; t.needsUpdate = true; return t;
};
F.loadModels = async n => {
  const meta = FA[n + '_meta'], buf = (await F.inflate(FA[n + '_bin'])).buffer; FA[n + '_bin'] = null;
  for (const k in meta) F.models[k] = meta[k].map(p => {
    const nv = p.nv, dv = new DataView(buf, p.vo, nv * 24), P = new Float32Array(nv * 3), N = new Int8Array(nv * 4), T = new Float32Array(nv * 2), C = new Uint8Array(nv * 4), M = new Uint8Array(nv * 4), s = p.sc / 65535;
    for (let i = 0; i < nv; i++) { const o = i * 24; for (let j = 0; j < 3; j++) { P[i * 3 + j] = dv.getUint16(o + j * 2, true) * s + p.lo[j]; N[i * 4 + j] = dv.getInt8(o + 8 + j); } T[i * 2] = dv.getInt16(o + 12, true) / 1024; T[i * 2 + 1] = dv.getInt16(o + 14, true) / 1024; for (let j = 0; j < 4; j++) { C[i * 4 + j] = dv.getUint8(o + 16 + j); M[i * 4 + j] = dv.getUint8(o + 20 + j); } }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.BufferAttribute(N, 4, true)); g.setAttribute('uv', new THREE.BufferAttribute(T, 2)); g.setAttribute('aCol', new THREE.BufferAttribute(C, 4, true)); g.setAttribute('aMat', new THREE.BufferAttribute(M, 4, true));
    g.setIndex(new THREE.BufferAttribute(p.i32 ? new Uint32Array(buf.slice(p.io, p.io + p.ni * 4)) : new Uint16Array(buf.slice(p.io, p.io + p.ni * 2)), 1)); g.computeBoundingSphere(); g.computeBoundingBox();
    return { geo: g, name: p.name, kind: p.kind, piv: p.piv };
  });
};

/* ---- shared uniforms ------------------------------------------------------ */
const U = F.U; const u = (k, v) => U[k] = { value: v };
u('uTime', 0); u('uSunDir', F.V3(0, .3, -1)); u('uSunCol', new THREE.Color(1, 1, 1)); u('uFogCol', new THREE.Color()); u('uFogSun', new THREE.Color()); u('uFog', new THREE.Vector4(.001, .01, .01, .2));
u('uAmb', new THREE.Color()); u('uWet', 0); u('uWind', 1); u('uGlow', 1); u('uFlash', 0); u('tAlb', null); u('tNrm', null); u('tNoise', null); u('tHN', null); u('tDepthMap', null); u('uUnder', 0);
u('uZen', new THREE.Color()); u('uHor', new THREE.Color()); u('uCloud', new THREE.Vector4(.5, 1, 1, 0)); u('uCloudLit', new THREE.Color()); u('uCloudDk', new THREE.Color()); u('uDisc', 1); u('uCaus', null);

F.GLSL = /* glsl */`
uniform float uTime; uniform vec3 uSunDir, uSunCol, uFogCol, uFogSun, uAmb; uniform vec4 uFog; uniform float uFlash; uniform sampler2D tNoise;
float fogInt(float a, float b, float y0, float dy, float L){ float k=b*dy; float e=exp(-b*max(y0,0.)); return a*e*(abs(k*L)<1e-3 ? L : (1.-exp(-clamp(k*L,-30.,60.)))/k); }
vec3 fogColour(vec3 v){ float s=max(dot(v,uSunDir),0.); return mix(uFogCol,uFogSun,.75*pow(s,5.)+.25*pow(s,40.))+uFlash*vec3(.35,.4,.5); }
float fogAmount(vec3 wp){ vec3 c=cameraPosition; c.y=abs(c.y); vec3 d=vec3(wp.x,max(wp.y,0.),wp.z)-c; float L=length(d); vec3 v=d/max(L,.001);
  float n=texture(tNoise,wp.xz*.0035+vec2(uTime*.0035,uTime*.002)).r*.75+texture(tNoise,wp.xz*.017-vec2(uTime*.006,0.)).b*.45;
  float mist=fogInt(uFog.z,uFog.w,c.y,v.y,L)*smoothstep(12.,120.,L)*mix(1.,n*1.9,.85);
  return 1.-exp(-(fogInt(uFog.x,uFog.y,c.y,v.y,L)+mist)); }
vec3 applyFog(vec3 c, vec3 wp){ return mix(c,fogColour(normalize(wp-cameraPosition)),fogAmount(wp)); }
`;
/* derivative based normal mapping: no tangents needed */
F.GLSL_BUMP = /* glsl */`
vec3 perturb(vec3 N, vec3 p, vec2 uv, vec2 t){ vec3 q0=dFdx(p),q1=dFdy(p); vec2 s0=dFdx(uv),s1=dFdy(uv); vec3 q1p=cross(q1,N),q0p=cross(N,q0); vec3 T=q1p*s0.x+q0p*s1.x, B=q1p*s0.y+q0p*s1.y; float m=max(dot(T,T),dot(B,B)); float k=m==0.?0.:inversesqrt(m); float z=sqrt(max(0.,1.-dot(t,t))); return normalize(T*(t.x*k)+B*(t.y*k)+N*z); }
`;
F.GLSL_TRI = /* glsl */`
uniform mediump sampler2DArray tAlb, tNrm;
struct Tri{ vec3 a; vec3 n; float r; };
Tri triplanar(float layer, vec3 p, vec3 N, float sharp){ vec3 w=pow(abs(N),vec3(sharp)); w/=w.x+w.y+w.z; vec3 a=vec3(0.),n=vec3(0.); float r=0.; vec3 dx=dFdx(p),dy=dFdy(p);
  if(w.x>.02){ vec2 u=vec2(p.z,-p.y); vec2 gx=vec2(dx.z,-dx.y),gy=vec2(dy.z,-dy.y); vec3 s=textureGrad(tNrm,vec3(u,layer),gx,gy).xyz; vec2 t=s.xy*2.-1.; a+=w.x*textureGrad(tAlb,vec3(u,layer),gx,gy).rgb; n+=w.x*vec3(0.,-t.y,t.x); r+=w.x*s.z; }
  if(w.y>.02){ vec2 u=p.xz; vec3 s=textureGrad(tNrm,vec3(u,layer),dx.xz,dy.xz).xyz; vec2 t=s.xy*2.-1.; a+=w.y*textureGrad(tAlb,vec3(u,layer),dx.xz,dy.xz).rgb; n+=w.y*vec3(t.x,0.,t.y); r+=w.y*s.z; }
  if(w.z>.02){ vec2 u=vec2(p.x,-p.y); vec2 gx=vec2(dx.x,-dx.y),gy=vec2(dy.x,-dy.y); vec3 s=textureGrad(tNrm,vec3(u,layer),gx,gy).xyz; vec2 t=s.xy*2.-1.; a+=w.z*textureGrad(tAlb,vec3(u,layer),gx,gy).rgb; n+=w.z*vec3(t.x,-t.y,0.); r+=w.z*s.z; }
  return Tri(a,n,r); }
`;
F.GLSL_WETCAUS = /* glsl */`
uniform sampler2D uCaus; uniform float uWet;
vec3 caustics(vec3 wp){ if(wp.y>-.02) return vec3(0.); vec2 p=wp.xz+uSunDir.xz*wp.y*.6; float a=texture(uCaus,p*.11+vec2(uTime*.018,uTime*.011)).r, b=texture(uCaus,p*.093-vec2(uTime*.014,-uTime*.017)+.37).r; float c=min(a,b); return vec3(.75,1.,.95)*pow(c,2.2)*1.7*exp(wp.y*.35)*smoothstep(0.,-.5,wp.y); }
float wetLine(float y){ return (1.-smoothstep(.02,.42,y)); }
`;
const FOG_V = `vFW = cameraPosition + (transpose(mat3(viewMatrix))*mvPosition.xyz);`;
/* Patch a three.js built-in material with our fog and hooks. */
F.patch = (mat, key, o) => {
  o = o || {}; mat.customProgramCacheKey = () => key;
  mat.onBeforeCompile = s => {
    for (const k in U) s.uniforms[k] = U[k]; if (o.uniforms) for (const k in o.uniforms) s.uniforms[k] = o.uniforms[k];
    let v = s.vertexShader, f = s.fragmentShader;
    v = v.replace('#include <common>', '#include <common>\nvarying vec3 vFW;\n' + (o.vHead || '')).replace('#include <project_vertex>', (o.vPre || '') + '\n#include <project_vertex>\n' + FOG_V + (o.vPost || ''));
    if (o.vNormal) v = v.replace('#include <beginnormal_vertex>', o.vNormal);
    if (o.vBegin) v = v.replace('#include <begin_vertex>', o.vBegin);
    f = f.replace('#include <common>', '#include <common>\nvarying vec3 vFW;\n' + F.GLSL + (o.fHead || ''));
    for (const k in (o.f || {})) { const t = `#include <${k}>`; if (!f.includes(t)) console.warn('no chunk', k, key); f = f.replace(t, o.f[k]); }
    f = f.replace('#include <opaque_fragment>', (o.fEnd || '') + '\noutgoingLight = applyFog(min(outgoingLight, vec3(40.)), vFW);\n#include <opaque_fragment>');
    s.vertexShader = v; s.fragmentShader = f;
  };
  return mat;
};
const UBER_V = `attribute vec4 aCol, aMat; varying vec4 vCol, vMt; varying vec2 vUu; varying vec3 vWN;`;
const WORLD_N = `{ vec3 wn=objectNormal;\n#ifdef USE_INSTANCING\n wn=mat3(instanceMatrix)*wn;\n#endif\n vWN=normalize(mat3(modelMatrix)*wn); }`;
/* all wood / metal / painted / stone props and the boat share this one */
F.uberMaterial = (isBoat) => F.patch(new THREE.MeshStandardMaterial({ envMapIntensity: isBoat ? 1.15 : .8 }), 'uber' + (isBoat ? 'B' : 'S'), {
  vHead: UBER_V, vBegin: `#include <begin_vertex>\n vCol=vec4(aCol.rgb*aCol.rgb,aCol.a); vMt=aMat; vUu=uv; ${WORLD_N}`,
  fHead: `varying vec4 vCol, vMt; varying vec2 vUu; varying vec3 vWN; uniform float uGlow; uniform mediump sampler2DArray tAlb, tNrm;` + F.GLSL_BUMP + F.GLSL_WETCAUS + 'vec3 gN; float gWet;',
  f: {
    map_fragment: `float ly=floor(vMt.z*7.96875+.5); vec3 tA=texture(tAlb,vec3(vUu,ly)).rgb; gN=texture(tNrm,vec3(vUu,ly)).xyz; diffuseColor.rgb=vCol.rgb*tA; diffuseColor.rgb*=mix(.55,1.,vCol.a);
      ${isBoat ? 'gWet=0.;' : `gWet=wetLine(vFW.y); float alg=smoothstep(-.1,.18,vFW.y)*(1.-smoothstep(.18,.55,vFW.y)); float moss=smoothstep(.75,.95,vWN.y)*smoothstep(.52,.70,texture(tNoise,vFW.xz*.12).b)*(ly<.5||ly==3.?1.:0.); diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.075,.10,.028)*(.6+tA.g),max(moss*.7,(1.-smoothstep(-.2,.3,vFW.y))*.65)); diffuseColor.rgb*=1.-.55*max(gWet,uWet*.6);`}`,
    roughnessmap_fragment: `float roughnessFactor=clamp(vMt.x*(ly>6.5?mix(.9,1.5,gN.z):mix(.75,1.15,gN.z)),.04,1.); roughnessFactor=mix(roughnessFactor,.22,max(gWet*.8,uWet*.55*max(vWN.y,0.)));`,
    metalnessmap_fragment: `float metalnessFactor=vMt.y;`,
    normal_fragment_maps: `normal=perturb(normal,-vViewPosition,vUu,(gN.xy*2.-1.)*${isBoat ? '.35' : '1.'});`,
    emissivemap_fragment: `totalEmissiveRadiance+=vCol.rgb*vMt.w*uGlow*4.;`,
    aomap_fragment: `reflectedLight.indirectDiffuse*=mix(.50,1.25,vCol.a); reflectedLight.indirectSpecular*=vCol.a*vCol.a; reflectedLight.directDiffuse*=mix(.45,1.,vCol.a);`
  },
  fEnd: isBoat ? '' : 'outgoingLight+=diffuseColor.rgb*caustics(vFW)*uSunCol*.35;'
});
F.rockMaterial = () => F.patch(new THREE.MeshStandardMaterial({ envMapIntensity: .7 }), 'rock', {
  vHead: UBER_V, vBegin: `#include <begin_vertex>\n vCol=vec4(1.,1.,1.,aCol.a); ${WORLD_N}`,
  fHead: `varying vec4 vCol; varying vec3 vWN;` + F.GLSL_TRI + F.GLSL_WETCAUS + 'Tri gT; float gWet,gMoss;',
  f: {
    map_fragment: `vec3 wN=normalize(vWN); gT=triplanar(0.,vFW*.27,wN,5.); { float fd=smoothstep(18.,95.,distance(cameraPosition,vFW)); Tri g2=triplanar(0.,vFW.zyx*.057+.31,wN.zyx,5.); gT.a=mix(gT.a,g2.a,.30+.70*fd); gT.n=mix(gT.n,g2.n.zyx*1.2,.25+.75*fd); gT.r=mix(gT.r,g2.r,fd); } vec3 mac=texture(tNoise,vFW.xz*.021+vFW.y*.013).rgb; diffuseColor.rgb=gT.a*1.18*(.72+.62*mac.b); 
      gMoss=smoothstep(.50,.86,wN.y+gT.n.y*.4+(mac.r-.5)*1.1)*smoothstep(.35,1.6,vFW.y); vec3 g=texture(tAlb,vec3(vFW.xz*.5,1.)).rgb; diffuseColor.rgb=mix(diffuseColor.rgb,g*vec3(1.25,1.3,.9),gMoss*.85);
      gWet=wetLine(vFW.y); diffuseColor.rgb=mix(diffuseColor.rgb,diffuseColor.rgb*vec3(.62,.72,.42),1.-smoothstep(-.6,.25,vFW.y)); diffuseColor.rgb*=(1.-.5*max(gWet,uWet*.6))*mix(.35,1.,vCol.a);`,
    roughnessmap_fragment: `float roughnessFactor=mix(gT.r,.95,gMoss); roughnessFactor=mix(roughnessFactor,.25,max(gWet*.75,uWet*.5));`,
    normal_fragment_maps: `normal=normalize(normal+(viewMatrix*vec4(gT.n*(1.-gMoss*.7)*1.15,0.)).xyz);`,
    aomap_fragment: `reflectedLight.indirectDiffuse*=vCol.a; reflectedLight.indirectSpecular*=vCol.a*.7;`
  }, fEnd: 'outgoingLight+=diffuseColor.rgb*caustics(vFW)*uSunCol*.35;'
});
F.windGLSL = `uniform float uTime, uWind; vec3 wind(vec3 wp, float sway){ float t=uTime; vec2 g=vec2(sin(t*.9+wp.x*.06+wp.z*.04),cos(t*.7+wp.z*.05)); vec2 f=vec2(sin(t*2.7+wp.x*1.3+wp.y*1.9),cos(t*3.1+wp.z*1.4+wp.y*1.1)); return vec3(g.x*.10+f.x*.045, f.y*.03, g.y*.08+f.y*.045)*sway*uWind; }`;
F.leafMaterial = () => {
  const m = new THREE.MeshLambertMaterial({ side: THREE.DoubleSide, alphaTest: .38, map: F.tex.foliage });
  return F.patch(m, 'leaf', {
    vHead: `attribute vec4 aCol, aMat; varying float vAO, vVar;` + F.windGLSL,
    vBegin: `#include <begin_vertex>\n vAO=aCol.a; { vec3 ip=vec3(0.); mat3 im=mat3(1.);\n#ifdef USE_INSTANCING\n ip=instanceMatrix[3].xyz; im=mat3(instanceMatrix);\n#endif\n vVar=fract(sin(dot(ip.xz,vec2(12.98,78.23)))*43758.5); transformed+=transpose(im)*wind(ip+transformed*2.,aMat.x*1.6)/max(dot(im[0],im[0]),.01); }`,
    fHead: `varying float vAO, vVar; uniform float uWet;`,
    f: {
      map_fragment: `vec4 tx=texture2D(map,vMapUv); vec2 dd=fwidth(vMapUv)*vec2(2048.,1024.); float lod=max(0.,.5*log2(max(dot(dd,dd),1.))); tx.a*=1.+lod*.32; diffuseColor.a=tx.a; diffuseColor.rgb=tx.rgb*mix(vec3(.62,.76,.72),vec3(.98,.92,.72),vVar)*(1.-.25*uWet);`,
      normal_fragment_begin: `float faceDirection=1.; vec3 normal=normalize(vNormal); vec3 nonPerturbedNormal=normal;`,
      aomap_fragment: `{ float ao=vAO; reflectedLight.indirectDiffuse*=mix(.28,1.15,ao); reflectedLight.directDiffuse*=mix(.35,1.,ao);
        vec3 V=normalize(cameraPosition-vFW); float back=pow(max(dot(-V,uSunDir),0.),3.); float sh=1.;\n#if defined(USE_SHADOWMAP) && NUM_DIR_LIGHT_SHADOWS > 0\n sh=.25+.75*getShadow(directionalShadowMap[0],directionalLightShadows[0].shadowMapSize,directionalLightShadows[0].shadowIntensity,directionalLightShadows[0].shadowBias,directionalLightShadows[0].shadowRadius,vDirectionalShadowCoord[0]);\n#endif\n
        reflectedLight.directDiffuse+=diffuseColor.rgb*vec3(1.1,1.15,.45)*uSunCol*(back*.42+.04)*ao*sh; }`
    }
  });
};
