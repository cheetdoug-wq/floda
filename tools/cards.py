"""Foliage cards: real needle / leaf geometry modelled in Blender and rendered with Cycles to an RGBA atlas."""
import bpy, math, random, numpy as np, os, sys
from mathutils import Vector, Matrix
from PIL import Image
from scipy import ndimage as ni
OUT=os.path.abspath(os.path.join(os.path.dirname(__file__),'..','build')); R=512
bpy.ops.wm.read_factory_settings(use_empty=True)
sc=bpy.context.scene; sc.render.engine='CYCLES'; sc.cycles.samples=48; sc.cycles.use_denoising=False
sc.render.resolution_x=sc.render.resolution_y=R; sc.render.film_transparent=True; sc.view_settings.view_transform='Standard'
sc.render.image_settings.file_format='PNG'; sc.render.image_settings.color_mode='RGBA'
w=bpy.data.worlds.new('w'); sc.world=w; w.use_nodes=True; w.node_tree.nodes['Background'].inputs[1].default_value=1.0; w.node_tree.nodes['Background'].inputs[0].default_value=(1,1,1,1)
cam=bpy.data.objects.new('c',bpy.data.cameras.new('c')); cam.data.type='ORTHO'; cam.data.ortho_scale=1; cam.location=(.5,.5,5); sc.collection.objects.link(cam); sc.camera=cam
mat=bpy.data.materials.new('f'); mat.use_nodes=True; nt=mat.node_tree; b=nt.nodes['Principled BSDF']; at=nt.nodes.new('ShaderNodeVertexColor'); at.layer_name='Col'
nt.links.new(at.outputs[0],b.inputs['Base Color']); b.inputs['Roughness'].default_value=.9; b.inputs['Specular IOR Level'].default_value=.1
V=[];F=[];C=[]
def quadstrip(pts,ws,cols,nrm=Vector((0,0,1))):
    """tapered ribbon along pts"""
    n0=len(V)
    for i,p in enumerate(pts):
        d=(pts[min(i+1,len(pts)-1)]-pts[max(i-1,0)]); s=d.cross(nrm); s=s.normalized() if s.length>1e-6 else Vector((1,0,0))
        V.extend([p-s*ws[i],p+s*ws[i]]); C.extend([cols[i],cols[i]])
    for i in range(len(pts)-1): a=n0+i*2;F.append((a,a+1,a+3,a+2))
def mix(a,b,t): return tuple(a[i]+(b[i]-a[i])*t for i in range(3))
rnd=random.Random(3)
def jit(c,k=.25): f=1+rnd.uniform(-k,k); return tuple(max(0,x*f*(1+rnd.uniform(-.06,.06))) for x in c)
def leaf(p,ang,L,W,col,z=0,fold=.25,tip=1.0):
    d=Vector((math.cos(ang),math.sin(ang),rnd.uniform(-.35,.35))).normalized(); s=Vector((-d.y,d.x,rnd.uniform(-.5,.5))).normalized()
    n0=len(V); prof=[(0,.05),(.18,.62),(.42,1),(.68,.78),(.88,.34),(1,.03)]
    c2=jit(col,.18)
    for t,w_ in prof:
        c=p+d*L*t+Vector((0,0,z)); 
        V.extend([c-s*W*w_+Vector((0,0,fold*W*w_)),c,c+s*W*w_+Vector((0,0,fold*W*w_))]); C.extend([c2,mix(c2,(.40,.47,.2),.35),mix(c2,(0,0,0),.12)])
    for i in range(len(prof)-1):
        a=n0+i*3;F.append((a,a+1,a+4,a+3));F.append((a+1,a+2,a+5,a+4))
BR=(.13,.085,.055)
def needles(p0,p1,n,L,W,col,spread=1.05,tipc=None,up=.0):
    ax=(p1-p0); 
    for i in range(n):
        t=(i+rnd.random())/n; p=p0+ax*t; base=math.atan2(ax.y,ax.x); 
        for s in(-1,1):
            a=base+s*(spread*(1-.35*t))+rnd.uniform(-.22,.22); l=L*(1-.35*t)*rnd.uniform(.75,1.15); z=rnd.uniform(-.03,.03)
            q=p+Vector((math.cos(a)*l,math.sin(a)*l+up*l,z)); c=jit(col if rnd.random()>.15 or not tipc else tipc)
            quadstrip([p,(p+q)/2+Vector((0,0,.006)),q],[W,W*.9,W*.12],[mix(c,(0,0,0),.35),c,mix(c,(.5,.6,.3),.12)])
def branch(p,ang,L,depth,fn,curve=0):
    p=p.copy(); p.z+=rnd.uniform(-.05,.05)*(1 if depth else 0); pts=[p]; a=ang
    for i in range(8): a+=curve/8; pts.append(pts[-1]+Vector((math.cos(a),math.sin(a),0))*L/8)
    return pts,a
def at_(pts,t):
    f=t*(len(pts)-1);i=min(int(f),len(pts)-2);d=pts[i+1]-pts[i];return pts[i].lerp(pts[i+1],f-i),math.atan2(d.y,d.x)
# every bough grows from the bottom centre (.5,0) upward (+Y)
def pine():
    main,_=branch(Vector((.5,.0,0)),math.pi/2,.96,0,None,.05); quadstrip(main,np.linspace(.010,.003,9),[BR]*9)
    col=(.060,.125,.050);tip=(.14,.21,.07)
    for i in range(24):
        t=.06+.90*i/24; p,a=at_(main,t); s=1 if i%2 else -1; L=(.42*(1-t)**.75+.09)*rnd.uniform(.85,1.1)*(1 if t>.14 else .62)
        tw,_=branch(p,a+s*rnd.uniform(.75,.98),L,0,None,-s*.35); quadstrip(tw,np.linspace(.0045,.0015,9),[BR]*9)
        for k in range(8): needles(tw[k],tw[k+1],int(5+L*17),.060,.0021,col,.95,tip)
        for k in range(3):
            q,b_=at_(tw,.3+.2*k);ss_=1 if k%2 else -1;t2,_=branch(q,b_+ss_*.75,L*.36,0,None,0);quadstrip(t2,np.linspace(.003,.001,9),[BR]*9)
            for m in range(0,8,2): needles(t2[m],t2[min(m+2,8)],7,.050,.0021,col,.95,tip)
    for k in range(8): needles(main[k],main[k+1],14,.055,.0021,col,.9,tip)
def cedar():
    main,_=branch(Vector((.5,.0,0)),math.pi/2,.97,0,None,-.08); quadstrip(main,np.linspace(.011,.003,9),[BR]*9)
    col=(.085,.150,.050);tip=(.19,.25,.08)
    for i in range(34):
        t=.04+.93*i/34; p,a=at_(main,t); s=1 if i%2 else -1; L=(.40*(1-t)**.6+.07)*rnd.uniform(.8,1.12)*(1 if t>.12 else .6)
        tw,_=branch(p,a+s*rnd.uniform(.8,1.1),L,1,None,-s*.7)
        for j in range(int(9+L*36)):
            u=j/(9+L*36);q,b_=at_(tw,min(u,.999));s2=1 if j%2 else -1;l=(.085*(1-u)+.02)*rnd.uniform(.8,1.2)
            t2,_=branch(q,b_+s2*.65,l,1,None,-s2*.4);c=jit(mix(col,tip,rnd.random()*.6*u+.1))
            quadstrip(t2,[.0052,.0058,.006,.006,.0056,.005,.0042,.003,.001],[mix(c,(0,0,0),.3)]+[c]*7+[mix(c,tip,.6)])
        quadstrip(tw,np.linspace(.005,.0025,9),[mix(BR,col,.5)]*9)
def cluster(n,L,W,cols,rad=.40,twigs=9,serr=0):
    c0=Vector((.5,.46,0))
    for i in range(twigs):
        a=i/twigs*6.283+rnd.uniform(-.3,.3); tw,_=branch(c0+Vector((0,-.05,-.08)),a,rad*rnd.uniform(.7,1),0,None,rnd.uniform(-.5,.5)); quadstrip(tw,np.linspace(.007,.002,9),[BR]*9)
    tw,_=branch(Vector((.5,0,-.09)),math.pi/2,.45,0,None,0); quadstrip(tw,np.linspace(.010,.006,9),[BR]*9)
    for i in range(n):
        r=rad*math.sqrt(rnd.random())*(1+.12*math.sin(i));a=rnd.random()*6.283;z=.30*(i/n)*(1-(r/rad)**2*.7)
        p=c0+Vector((math.cos(a)*r,math.sin(a)*r,z)); l=L*rnd.uniform(.7,1.2); k=i/n
        leaf(p,a+rnd.uniform(-1.1,1.1),l,W*l/L,mix(cols[0],cols[1],k*rnd.uniform(.5,1)),0)
def oak(): cluster(430,.085,.026,[(.055,.10,.022),(.20,.285,.060)],.40)
def birch(): cluster(400,.062,.021,[(.09,.145,.028),(.30,.39,.09)],.41,12)
def bush(): cluster(620,.058,.017,[(.045,.095,.02),(.19,.30,.062)],.41,12)
def fern():
    main,_=branch(Vector((.5,.0,0)),math.pi/2,.97,0,None,.12); quadstrip(main,np.linspace(.008,.002,9),[(.16,.20,.06)]*9)
    for i in range(46):
        t=.07+.92*i/46;p,a=at_(main,t);L=.40*math.sin(min(1,(t+.10)*1.25)*math.pi*.5)*(1-t)**.72+.018
        for s in(-1,1):
            tw,_=branch(p,a+s*1.12,L*rnd.uniform(.93,1.05),1,None,-s*.28);c=jit((.105,.20,.042),.15);quadstrip(tw,np.linspace(.0035,.001,9),[c]*9)
            n=int(6+L*42)
            for j in range(n):
                u=(j+.3)/n;q,b_=at_(tw,u)
                for s2 in(-1,1): leaf(q,b_+s2*1.05,(.040*(1-u)**.7+.008)*min(1,L*5),.0078*(1-.5*u),mix(c,(.22,.33,.09),t*.45))
def grass():
    for i in range(150):
        x=.5+rnd.gauss(0,.14);H=rnd.uniform(.45,.98)*(1-abs(x-.5)*.7);lean=(x-.5)*1.1+rnd.uniform(-.22,.22);pts=[];z=rnd.uniform(-.1,.1)
        for k in range(9): t=k/8;pts.append(Vector((x+lean*t*t*H*.9,H*t*(1-.12*t*abs(lean)),z)))
        c=jit(mix((.10,.18,.035),(.27,.34,.09),rnd.random()),.15);W=rnd.uniform(.0035,.0075)
        quadstrip(pts,[W,W,W*.97,W*.92,W*.85,W*.72,W*.55,W*.32,W*.05],[mix(c,(.03,.05,.01),.6*(1-k/8)**2) if k<7 else mix(c,(.42,.36,.16),.35) for k in range(9)])
def reed():
    for i in range(60):
        x=.5+rnd.gauss(0,.13);H=rnd.uniform(.5,.93);lean=(x-.5)*.5+rnd.uniform(-.09,.09);z=rnd.uniform(-.1,.1)
        pts=[Vector((x+lean*(k/8)**2*H,H*k/8,z)) for k in range(9)];c=jit(mix((.12,.19,.045),(.32,.34,.12),rnd.random()),.12);W=rnd.uniform(.004,.0075)
        quadstrip(pts,[W]*5+[W*.85,W*.65,W*.4,W*.08],[mix(c,(.04,.05,.02),.6*(1-k/8)**2) for k in range(9)])
        if i%7==0:
            top=pts[8]; d=(pts[8]-pts[7]).normalized();quadstrip([top-d*.02,top,top+d*.012,top+d*.085,top+d*.10],[.002,.003,.012,.012,.003],[(.16,.085,.045)]*5)
def dilate(im):
    a=im[...,3];idx=ni.distance_transform_edt(a<.35,return_distances=False,return_indices=True);o=im.copy()
    o[...,:3]=im[...,:3][idx[0],idx[1]];return o
at_l=np.zeros((R*2,R*4,4),np.float32)
for i,fn in enumerate([pine,cedar,oak,birch,fern,grass,bush,reed]):
    V.clear();F.clear();C.clear();fn()
    me=bpy.data.meshes.new('m');me.from_pydata([tuple(v) for v in V],[],F);cl=me.color_attributes.new('Col','FLOAT_COLOR','POINT');cl.data.foreach_set('color',np.array([(*c,1) for c in C],np.float32).ravel())
    o=bpy.data.objects.new('o',me);me.materials.append(mat);sc.collection.objects.link(o);sc.render.filepath=f'{OUT}/card_{i}.png';bpy.ops.render.render(write_still=True)
    bpy.data.objects.remove(o); print('card',fn.__name__,len(F))
    im=np.asarray(Image.open(sc.render.filepath).convert('RGBA'),np.float32)/255; im=dilate(im); at_l[(i//4)*R:(i//4+1)*R,(i%4)*R:(i%4+1)*R]=im
Image.fromarray((at_l*255).astype(np.uint8),'RGBA').save(f'{OUT}/foliage.png')
bg=Image.new('RGBA',(R*4,R*2),(120,140,170,255));bg.alpha_composite(Image.open(f'{OUT}/foliage.png'));bg.convert('RGB').resize((1536,768)).save(f'{OUT}/_cards.png')
