"""Blender modelling helpers + exporter. All sizes in metres, Blender Z-up."""
import bpy, bmesh, math, random, os, json, numpy as np
from mathutils import Vector, Matrix, noise
OUT=os.path.abspath(os.path.join(os.path.dirname(__file__),'..','build')); V=Vector
SPECS=[]                       # (r,g,b, rough, metal, layer, emissive)
LAY=dict(rock=0,grass=1,pebble=2,wood=3,bark=4,birch=5,canvas=6,panel=7)
TILE={0:3.,1:3.,2:2.,3:1.3,4:1.6,5:1.6,6:1.2,7:2.}
def spec(rgb,rough=.8,metal=0.,layer='panel',em=0.):
    t=(*rgb,rough,metal,LAY[layer],em)
    if t not in SPECS: SPECS.append(t)
    return SPECS.index(t)
MODELS={}; rnd=random.Random(11)
def reset(): bpy.ops.wm.read_factory_settings(use_empty=True)
class Part:
    """accumulates geometry: verts, faces (corner uv, spec, smooth)"""
    def __init__(s): s.v=[];s.f=[];s.uv=[];s.sp=[];s.n=None
    def add(s,vs,fs,sp,uvs=None):
        o=len(s.v); s.v+= [tuple(v) for v in vs]
        for i,f in enumerate(fs):
            s.f.append([o+k for k in f]); s.sp.append(sp if isinstance(sp,int) else sp[i]); s.uv.append(uvs[i] if uvs else None)
    # ---- primitives
    def box(s,c,size,sp,rot=None,bev=0.,taper=1.,jit=0.,grain=None):
        """box with bevelled edges; uv grain follows the longest axis"""
        bm=bmesh.new(); bmesh.ops.create_cube(bm,size=1)
        for v in bm.verts:
            v.co=V((v.co.x*size[0],v.co.y*size[1],v.co.z*size[2]))
            if taper!=1 and v.co.z>0: v.co.x*=taper;v.co.y*=taper
            if jit: v.co+=V([rnd.uniform(-jit,jit) for _ in range(3)])
        if bev<0:
            g_=max(range(3),key=lambda i:size[i]); bmesh.ops.bevel(bm,geom=[e for e in bm.edges if abs((e.verts[0].co-e.verts[1].co).normalized()[g_])>.9],offset=-bev,segments=1,affect='EDGES')
        elif bev: bmesh.ops.bevel(bm,geom=bm.edges[:],offset=bev,segments=1 if bev<.03 else 2,profile=.6,affect='EDGES')
        ax=grain if grain is not None else max(range(3),key=lambda i:size[i]); M=(rot.to_matrix() if hasattr(rot,'to_matrix') else rot) if rot is not None else Matrix.Identity(3)
        ou,ov=rnd.random(),rnd.random(); t=TILE[SPECS[sp][5]]; fs=[];uvs=[]
        bm.normal_update(); bm.verts.index_update()
        for f in bm.faces:
            n=[abs(x) for x in f.normal]; k=max(range(3),key=lambda i:n[i]); rem=[i for i in range(3) if i!=k]
            if ax in rem: vax=ax; uax=[i for i in rem if i!=ax][0]
            else: uax,vax=rem
            fs.append([v.index for v in f.verts]); uvs.append([(v.co[uax]/t+ou,v.co[vax]/t+ov) for v in f.verts])
        s.add([M@v.co+V(c) for v in bm.verts],fs,sp,uvs); bm.free()
    def beam(s,a,b,w,h,sp,bev=.008,jit=0.,roll=0.,taper=1.):
        a,b=V(a),V(b); d=b-a; L=d.length; z=d.normalized(); up=V((0,0,1)) if abs(z.z)<.95 else V((0,1,0)); x=z.cross(up).normalized(); y=x.cross(z)
        M=Matrix((x,y,z)).transposed()
        if roll: M=M@Matrix.Rotation(roll,3,'Z')
        s.box((a+b)/2,(w,h,L),sp,M,bev,taper,jit,2)
    def tube(s,pts,r,sp,seg=8,cap=True,vs=1.,wob=0.):
        pts=[V(p) for p in pts]; r=r if hasattr(r,'__len__') else [r]*len(pts); vs_=[];fs=[];uvs=[]; t=TILE[SPECS[sp][5]]
        d0=(pts[1]-pts[0]).normalized(); x=d0.cross(V((0,0,1)) if abs(d0.z)<.9 else V((0,1,0))).normalized(); L=0; per=max(1,round(2*math.pi*max(r)/t)) ;ls=[]
        for i,p in enumerate(pts):
            d=(pts[min(i+1,len(pts)-1)]-pts[max(i-1,0)]).normalized(); x=(x-d*x.dot(d)).normalized(); y=d.cross(x)
            if i:L+=(p-pts[i-1]).length
            ls.append(L/t*vs)
            for k in range(seg):
                a=k/seg*2*math.pi; q=r[i]*(1+(wob*noise.noise(V((math.cos(a)*1.3,math.sin(a)*1.3,L*.8+p.x)))if wob else 0)); vs_.append(p+(x*math.cos(a)+y*math.sin(a))*q)
        for i in range(len(pts)-1):
            for k in range(seg):
                k2=(k+1)%seg; fs.append([i*seg+k,i*seg+k2,(i+1)*seg+k2,(i+1)*seg+k]); u0,u1=k/seg*per,(k+1)/seg*per; uvs.append([(u0,ls[i]),(u1,ls[i]),(u1,ls[i+1]),(u0,ls[i+1])])
        if cap:
            fs.append([k for k in range(seg)][::-1]);uvs.append([(.2+math.cos(k)*.05,.2+math.sin(k)*.05) for k in range(seg)])
            n=(len(pts)-1)*seg; fs.append([n+k for k in range(seg)]);uvs.append([(.2+math.cos(k)*.05,.2+math.sin(k)*.05) for k in range(seg)])
        s.add(vs_,fs,sp,uvs)
    def lathe(s,prof,sp,seg=20,c=(0,0,0),M=None):
        """prof: [(r,z,spec?)]"""
        vs_=[];fs=[];sps=[];uvs=[]
        for p in prof:
            for k in range(seg): a=k/seg*2*math.pi; q=V((p[0]*math.cos(a),p[0]*math.sin(a),p[1])); vs_.append((M@q if M else q)+V(c))
        for i in range(len(prof)-1):
            for k in range(seg):
                k2=(k+1)%seg; fs.append([i*seg+k,i*seg+k2,(i+1)*seg+k2,(i+1)*seg+k]); sps.append(prof[i][2] if len(prof[i])>2 else sp)
                t=TILE[SPECS[sps[-1]][5]]; R=prof[i][0] or .1; uvs.append([(k/seg*6.28*R/t,prof[i][1]/t),((k+1)/seg*6.28*R/t,prof[i][1]/t),((k+1)/seg*6.28*R/t,prof[i+1][1]/t),(k/seg*6.28*R/t,prof[i+1][1]/t)])
        s.add(vs_,fs,sps,uvs)
    def soft(s,c,size,sp,rot=None,sub=2,crease=.25,shape=None):
        """upholstery / cowling style subdivided block"""
        bm=bmesh.new(); bmesh.ops.create_cube(bm,size=1); bmesh.ops.bevel(bm,geom=bm.edges[:],offset=crease*.5,segments=1,affect='EDGES')
        me=bpy.data.meshes.new('t'); bm.to_mesh(me); bm.free(); o=bpy.data.objects.new('t',me); bpy.context.scene.collection.objects.link(o)
        m=o.modifiers.new('s','SUBSURF'); m.levels=m.render_levels=sub-1; dg=bpy.context.evaluated_depsgraph_get(); e=o.evaluated_get(dg).to_mesh()
        M=rot.to_matrix() if hasattr(rot,'to_matrix') else (rot or Matrix.Identity(3)); vs_=[]
        for v in e.vertices:
            q=v.co.copy()
            if shape:q=V(shape(q))
            vs_.append(M@V((q.x*size[0],q.y*size[1],q.z*size[2]))+V(c))
        s.add(vs_,[list(p.vertices) for p in e.polygons],sp); bpy.data.objects.remove(o)
def to_obj(p,name,ang=35):
    me=bpy.data.meshes.new(name); me.from_pydata(p.v,[],p.f); me.update()
    a=me.attributes.new('spec','INT','FACE'); a.data.foreach_set('value',p.sp)
    uv=me.uv_layers.new(name='UVMap'); buf=np.zeros((len(me.loops),2),np.float32)
    for poly,u,sp in zip(me.polygons,p.uv,p.sp):
        if u is None:
            n=[abs(x) for x in poly.normal];k=max(range(3),key=lambda i:n[i]);r=[i for i in range(3) if i!=k];t=TILE[SPECS[sp][5]];u=[(me.vertices[v].co[r[0]]/t,me.vertices[v].co[r[1]]/t) for v in poly.vertices]
        buf[poly.loop_start:poly.loop_start+poly.loop_total]=u
    uv.data.foreach_set('uv',buf.ravel()); me.polygons.foreach_set('use_smooth',[True]*len(me.polygons)); me.set_sharp_from_angle(angle=math.radians(ang)); me.update()
    o=bpy.data.objects.new(name,me); bpy.context.scene.collection.objects.link(o); return o
_mt=None
def bake_ao(objs,dist=1.2,samples=32,ground=None):
    global _mt
    sc=bpy.context.scene; sc.render.engine='CYCLES'; sc.cycles.samples=samples
    if sc.world is None: sc.world=bpy.data.worlds.new('w')
    sc.world.light_settings.distance=dist
    mt=bpy.data.materials.get('bk') or bpy.data.materials.new('bk')
    for o in bpy.data.objects: o.select_set(False)
    for o in objs:
        if not o.data.materials:o.data.materials.append(mt)
        a=o.data.color_attributes.new('ao','FLOAT_COLOR','CORNER'); o.data.color_attributes.active_color=a; 
    for o in objs:
        for q in bpy.data.objects:q.select_set(False)
        o.select_set(True); bpy.context.view_layer.objects.active=o; bpy.ops.object.bake(type='AO',target='VERTEX_COLORS')
def export(name,objs,kind='uber',ao_pow=1.,pivots=None,tri_max=None):
    parts=[]
    for i,o in enumerate(objs):
        me=o.data; me.calc_loop_triangles(); nl=len(me.loops)
        P=np.zeros(len(me.vertices)*3,np.float32);me.vertices.foreach_get('co',P);P=P.reshape(-1,3)
        vi=np.zeros(nl,np.int32);me.loops.foreach_get('vertex_index',vi)
        N=np.zeros(nl*3,np.float32);me.corner_normals.foreach_get('vector',N);N=N.reshape(-1,3)
        U=np.zeros(nl*2,np.float32);me.uv_layers[0].data.foreach_get('uv',U);U=U.reshape(-1,2)
        sp=np.zeros(len(me.polygons),np.int32);me.attributes['spec'].data.foreach_get('value',sp)
        lt=np.zeros(len(me.polygons),np.int32);me.polygons.foreach_get('loop_total',lt);lsp=np.repeat(sp,lt)
        A=np.ones(nl)
        if 'ao' in me.color_attributes:
            c=np.zeros(nl*4,np.float32);me.color_attributes['ao'].data.foreach_get('color',c);A=c.reshape(-1,4)[:,0]
            # average ao over coincident corners sharing a normal to remove noise
            key=np.round(np.concatenate([P[vi],N],1)*200).astype(np.int64);_,inv=np.unique(key,axis=0,return_inverse=True);inv=inv.ravel();A=(np.bincount(inv,A)/np.bincount(inv))[inv]
        tr=np.zeros(len(me.loop_triangles)*3,np.int32);me.loop_triangles.foreach_get('loops',tr)
        S=np.array(SPECS)[lsp]; piv=(pivots or {}).get(i,(0,0,0)); Q=P[vi]-np.array(piv,np.float32)
        parts.append(pack(o.name,Q,N,U,S[:,:3],np.clip(A,0,1)**ao_pow,S[:,3:7],tr,kind,piv))
    MODELS[name]=parts; print(name,[ (p['name'],p['nv'],p['ni']//3) for p in parts])
def pack(name,Q,N,U,C,A,M,tr,kind,piv=(0,0,0)):
    Q=np.stack([Q[:,0],Q[:,2],-Q[:,1]],-1);N=np.stack([N[:,0],N[:,2],-N[:,1]],-1)
    lo=Q.min(0);hi=Q.max(0);sc=float(max((hi-lo).max(),1e-3)); 
    q=np.round((Q-lo)/sc*65535).astype(np.uint16); n=np.round(np.clip(N,-1,1)*127).astype(np.int8)
    c=np.round(np.clip(np.concatenate([np.sqrt(np.clip(C,0,1)),A[:,None]],1),0,1)*255).astype(np.uint8)   # sqrt-encoded colour
    m=np.stack([M[:,0]*255,M[:,1]*255,M[:,2]*32,M[:,3]*255],-1).clip(0,255).astype(np.uint8); u=np.round(U*1024).clip(-32768,32767).astype(np.int16)
    rec=np.zeros(len(q),dtype=[('p','<u2',3),('w','<u2'),('n','i1',3),('x','i1'),('u','<i2',2),('c','u1',4),('m','u1',4)])
    rec['p']=q;rec['n']=n;rec['u']=u;rec['c']=c;rec['m']=m
    uq,ix,inv=np.unique(rec,return_index=True,return_inverse=True); inv=inv.ravel()
    order=np.argsort(ix);rank=np.empty_like(order);rank[order]=np.arange(len(order)); v=rec[ix[order]]; idx=rank[inv[tr]]
    return dict(name=name,nv=len(v),ni=len(idx),lo=[round(float(x),5) for x in lo],sc=sc,piv=[round(float(piv[0]),4),round(float(piv[2]),4),round(float(-piv[1]),4)],kind=kind,_v=v.tobytes(),_i=idx.astype('<u2' if len(v)<65536 else '<u4').tobytes(),i32=len(v)>=65536)
def write(fn):
    blob=b'';meta={}
    for k,ps in MODELS.items():
        meta[k]=[]
        for p in ps:
            while len(blob)%4:blob+=b'\0'
            p['vo']=len(blob);blob+=p.pop('_v')
            while len(blob)%4:blob+=b'\0'
            p['io']=len(blob);blob+=p.pop('_i');meta[k].append(p)
    j=json.dumps(meta,separators=(',',':')); open(f'{OUT}/{fn}.json','w').write(j); open(f'{OUT}/{fn}.bin','wb').write(blob); print(fn,len(blob)//1024,'KB')
