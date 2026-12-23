from bl import *
reset(); O=[];PV={}
BARK=spec((1,1,1),.92,0,'bark');BIRCH=spec((1,1,1),.8,0,'birch');DEADW=spec((.95,.90,.84),.9,0,'bark');CUT=spec((.95,.80,.6),.85,0,'wood')
ROCK=spec((1,1,1),.85,0,'rock');LEAF=spec((1,1,1),.8,0,'panel')
# ---------- foliage cards: arrays, no bake
class Cards:
    def __init__(s): s.P=[];s.N=[];s.U=[];s.C=[];s.M=[];s.T=[]
    def quad(s,base,d,side,L,W,cell,nfun,seg=2,droop=0.,ao=lambda p:1,sway=.5,inset=.0,tint=(1,1,1)):
        """card growing from base along d; droop bends toward -Z. cell = atlas index 0..7"""
        cx,cy=cell%4,cell//4; d=d.normalized(); side=side.normalized(); o=len(s.P); p=V(base); dd=d.copy()
        for i in range(seg+1):
            t=i/seg
            for k in(-1,1):
                q=p+side*k*W*.5; s.P.append(q);s.N.append(nfun(q));u=(cx+(.5+k*(.5-inset)))/4;v=(cy+1-t*(1-inset)-.002*(1-2*t))/2
                s.U.append((min(max(u,cx/4+.0015),(cx+1)/4-.0015),min(max(v,cy/2+.003),(cy+1)/2-.003)));a=ao(q);s.C.append((*tint,a));s.M.append(sway*(.35+.65*t))
            dd=(dd+V((0,0,-droop/seg))).normalized();p=p+dd*L/seg
        for i in range(seg): a=o+i*2; s.T+=[a,a+1,a+3,a,a+3,a+2]
    def part(s,name):
        n=len(s.P);C=np.array(s.C);M=np.zeros((n,4));M[:,0]=s.M
        return pack(name,np.array([tuple(p) for p in s.P],np.float32),np.array([tuple(x) for x in s.N],np.float32),np.array(s.U,np.float32),C[:,:3],C[:,3],M,np.array(s.T,np.int32),'leaf')
    def obj(s,name):
        me=bpy.data.meshes.new(name);me.from_pydata([tuple(p) for p in s.P],[],[s.T[i:i+3] for i in range(0,len(s.T),3)]);o=bpy.data.objects.new(name,me);bpy.context.scene.collection.objects.link(o);return o
def trunk_pts(H,bend=.35,n=9,lean=0):
    a=rnd.random()*6.28;return [V((math.sin(i/n*3.1)*bend*math.cos(a)+lean*i/n,math.sin(i/n*4.0)*bend*.7*math.sin(a),H*i/n)) for i in range(n+1)]
def along(P,t): f=t*(len(P)-1);i=min(int(f),len(P)-2);return P[i].lerp(P[i+1],f-i)
def tree(name,H,build):
    tp=Part();cd=Cards();build(tp,cd,H);o=to_obj(tp,name+'_trunk',60)
    bake_ao([o],.8,8); export(name,[o]); p=cd.part('leaves') if cd.P else None
    if p: MODELS[name].append(p)
    PV[name]=[o]
def conifer(cell,H,whorl,Lmax,droop,first,wid,rise):
    def b(tp,cd,H):
        P=trunk_pts(H,.22,10); R=H*.0165; tp.tube([P[0]+V((0,0,-1.6))]+[P[0]+V((0,0,.05))]+P[1:],[R*1.9,R*1.45]+[R*(1-.93*i/10) for i in range(1,11)],BARK,9,True,1,.18)
        n=int((H*(1-first))/whorl)
        for w in range(n):
            t=first+(1-first)*(w+.5*rnd.random())/n; c=along(P,min(t,.995)); k=(1-t)/(1-first); L=Lmax*(k**.72)*(.45+.55*min(1,(1-k)*7+.35))*rnd.uniform(.82,1.15)+.42; nb=5 if k>.25 else 4; a0=rnd.random()*6.28
            for j in range(nb):
                a=a0+j/nb*6.283+rnd.uniform(-.25,.25);Lb=L*rnd.uniform(.72,1.12); d=V((math.cos(a),math.sin(a),rise*(1-k)*1.6+.12+rnd.uniform(-.1,.12))); sd=V((-math.sin(a),math.cos(a),0)); roll=rnd.uniform(-.5,.5)
                nf=lambda q,c=c:((q-c)*V((1,1,.7))+V((0,0,.55*Lb))).normalized()
                ao=lambda q,L=L,c=c:min(1,.30+.75*((q-c).length/(L+.1)))
                cd.quad(c,d,(Matrix.Rotation(roll,3,d)@sd),Lb,Lb*wid,cell,nf,3 if k>.35 else 2,droop,ao,.35)
                if k>.12: cd.quad(c+d*Lb*.12,d+V((0,0,-.12)),(Matrix.Rotation(roll+1.15*(1 if j%2 else -1),3,d)@sd),Lb*.88,Lb*wid*.82,cell,nf,2,droop*.9,ao,.35)
        cd.quad(P[-1]-V((0,0,.9)),V((0,0,1)),V((1,0,0)),1.7,.95,cell,lambda q:V((0,0,1)),1,0,lambda q:1,.4);cd.quad(P[-1]-V((0,0,.9)),V((0,0,1)),V((0,1,0)),1.7,.95,cell,lambda q:V((0,0,1)),1,0,lambda q:1,.4)
        for _ in range(9): # dead snags under the canopy
            t=rnd.uniform(first*.35,first+.05);c=along(P,t);a=rnd.random()*6.28;d=V((math.cos(a),math.sin(a),rnd.uniform(-.2,.15)))*rnd.uniform(.5,1.5);tp.tube([c,c+d*.6,c+d+V((0,0,-.12))],[.04,.022,.008],DEADW,4)
    return b
def broad(cell,blobs,nc,size,barkS,R0,fork):
    def b(tp,cd,H):
        P=trunk_pts(H*fork,.25,6);R=R0; tp.tube([P[0]+V((0,0,-1.5)),P[0]]+P[1:],[R*1.8,R*1.4]+[R*(1-.38*i/6) for i in range(1,7)],barkS,10,True,1,.2)
        for (bx,by,bz,br) in blobs:
            c=V((bx,by,bz))*H; r=br*H; s=P[-1] if rnd.random()>.35 else along(P,.8); m=s.lerp(c,.5)+V((0,0,-.03*H)); tp.tube([s,m,c],[R*.5,R*.3,R*.10],barkS,6,True,1,.15)
            for _ in range(3): a=rnd.random()*6.28;q=c+V((math.cos(a),math.sin(a),rnd.uniform(-.2,.7)))*r*.75;tp.tube([m.lerp(c,.6),m.lerp(q,.7),q],[R*.18,R*.1,R*.03],barkS,4)
            for i in range(nc):
                z=1-2*(i+.5)/nc;ph=i*2.399+rnd.uniform(-.3,.3);u=V((math.sqrt(1-z*z)*math.cos(ph),math.sqrt(1-z*z)*math.sin(ph),z)); 
                if z<-.72: continue
                rr=r*rnd.uniform(.62,1.02);p=c+V((u.x*rr,u.y*rr,u.z*rr*.78)); up=(u*.7+V((rnd.uniform(-1,1),rnd.uniform(-1,1),rnd.uniform(-.3,1)))).normalized(); sd=up.cross(V((rnd.uniform(-1,1),rnd.uniform(-1,1),rnd.uniform(-1,1)))); S=size*H*rnd.uniform(.8,1.25)
                top=V((0,0,H*fork+.18*H)); nf=lambda q,c=c:((q-c)*.6+(q-top)*.5+V((0,0,.12*H))).normalized()
                ao=lambda q,c=c:min(1,.22+.60*((q-c).length/r)+.28*max(0,(q.z-H*.35)/(H*.65)))
                cd.quad(p-up*S*.5,up,sd,S,S,cell,nf,1,.0,ao,.6)
    return b
tree('pine',17,conifer(0,17,.56,2.9,.42,.20,.80,.25))
tree('cedar',21,conifer(1,21,.60,3.5,.85,.13,1.15,.10))
oakb=[(0,0,.80,.21),(.24,.05,.66,.20),(-.22,.12,.68,.20),(.05,-.25,.65,.20),(-.10,.26,.62,.18),(.15,.20,.79,.17),(-.18,-.14,.77,.18),(.34,-.12,.52,.14),(-.34,-.05,.52,.14)]
tree('oak',12.5,broad(2,oakb,30,.150,BARK,.36,.40))
bb=[(0,0,.90,.10),(.05,.03,.78,.12),(-.07,.04,.70,.12),(.06,-.07,.62,.125),(-.05,-.06,.54,.11),(.09,.06,.52,.10),(-.09,.03,.44,.085)]
tree('birch',14,broad(3,bb,27,.105,BIRCH,.17,.62))
def dead(tp,cd,H):
    P=trunk_pts(H,.45,9);R=.27;tp.tube([V((0,0,-2.5)),P[0]]+P[1:],[R*1.7,R*1.35]+[R*(1-.88*i/9) for i in range(1,10)],DEADW,9,True,1,.25)
    def br(p,d,L,r,k):
        q=[p];dd=d.normalized()
        for i in range(4 if k<2 else 2): dd=(dd+V((rnd.uniform(-.28,.28),rnd.uniform(-.28,.28),rnd.uniform(-.05,.30)))).normalized();q.append(q[-1]+dd*L/(4 if k<2 else 2))
        tp.tube(q,[r,r*.8,r*.6,r*.4,r*.12] if k<2 else [r,r*.6,r*.1],DEADW,(6,4,3)[k],False,1,.1)
        if k<2:
            for i in range(2): t=rnd.uniform(.35,.95);pp=along(q,t);e=(dd+V((rnd.uniform(-1,1),rnd.uniform(-1,1),rnd.uniform(-.2,.6)))).normalized();br(pp,e,L*.5,r*.42,k+1)
    for i in range(13): t=rnd.uniform(.30,.97);a=i*2.4;br(along(P,t),V((math.cos(a),math.sin(a),.35)),(1-t)*4.6+1.0,.11*(1-t)+.03,0)
tree('dead',11,dead)
# ground plants -----------------------------------------------------------
def plants(name,fn): cd=Cards();fn(cd);MODELS[name]=[cd.part('leaves')];PV[name]=[cd.obj(name)];print(name,len(cd.T)//3)
upn=lambda q:(V((q.x*.8,q.y*.8,1.0))).normalized()
def bush(cd):
    for i in range(26):
        z=1-1.15*(i+.5)/26;ph=i*2.399;u=V((math.sqrt(max(0,1-z*z))*math.cos(ph),math.sqrt(max(0,1-z*z))*math.sin(ph),z));p=V((u.x*.62,u.y*.62,.42+u.z*.48));up=(u+V((rnd.uniform(-.6,.6),rnd.uniform(-.6,.6),.3))).normalized();S=rnd.uniform(.62,.85)
        cd.quad(p-up*S*.5,up,up.cross(V((rnd.random()-.5,rnd.random()-.5,rnd.random()-.5))),S,S,6,lambda q:(q-V((0,0,.2))).normalized(),1,0,lambda q:min(1,.25+q.length*.75),.35)
def fern(cd):
    for i in range(11): a=i/11*6.283+rnd.uniform(-.2,.2);d=V((math.cos(a),math.sin(a),rnd.uniform(.7,1.5)));L=rnd.uniform(.75,1.1);cd.quad((0,0,-.05),d,V((-math.sin(a),math.cos(a),0)),L,L*.62,4,upn,3,1.25,lambda q:min(1,.35+q.length*.9),.4)
def tuft(cell,H,Wd,n=3):
    def f(cd):
        for i in range(n): a=i/n*math.pi+rnd.uniform(-.2,.2);cd.quad((rnd.uniform(-.08,.08),rnd.uniform(-.08,.08),-.06),V((rnd.uniform(-.08,.08),rnd.uniform(-.08,.08),1)),V((math.cos(a),math.sin(a),0)),H,Wd,cell,upn,2 if H>1 else 1,0,lambda q:min(1,.4+q.z/H*.8),.7)
    return f
plants('bush',bush);plants('fern',fern);plants('grass',tuft(5,.62,.85));plants('reed',tuft(7,1.75,1.5))
# lily pads -----------------------------------------------------------------
G1=spec((.085,.20,.045),.42,0,'canvas');G2=spec((.14,.26,.06),.45,0,'canvas');FL=spec((.85,.80,.82),.5);YE=spec((.8,.5,.05),.6)
def lily():
    p=Part()
    for i in range(9):
        a=i*2.4;r=.22+.30*math.sqrt(i);c=V((math.cos(a)*r,math.sin(a)*r,.015+.004*i));R=rnd.uniform(.17,.30);a0=rnd.random()*6.28;vs=[c+V((0,0,.0))];n=16
        for ring,h in((.55,.004),(1,.018)):
            for k in range(n+1): t=a0+.16+k/n*(6.283-.32);vs.append(c+V((math.cos(t)*R*ring,math.sin(t)*R*ring,h*(1+.6*math.sin(t*5)))))
        f=[[0,1+k,2+k] for k in range(n)]+[[1+k,n+2+k,n+3+k,2+k] for k in range(n)];p.add(vs,f,G1 if i%3 else G2,[[(vs[j].x,vs[j].y) for j in q] for q in f])
    for (x,y) in((.35,.25),):
        for k in range(14): a=k*2.4;t=.5+.5*(k<7);d=V((math.cos(a),math.sin(a),0));b=V((x,y,.04));p.add([b,b+d*.055*t+V((0,0,.05))+V((-d.y,d.x,0))*.022,b+d*.12*t+V((0,0,.10+.03*(k>6))),b+d*.055*t+V((0,0,.05))-V((-d.y,d.x,0))*.022],[[0,1,2,3]],FL)
        p.lathe([(.0,.05),(.022,.06),(.0,.085)],YE,8,(x,y,0))
    return p
o=to_obj(lily(),'lily',60);export('lily',[o]);PV['lily']=[o]
# rocks: random-plane cut boulders ----------------------------------------------
def rock(name,parts,tris,dist=1.,lo=0):
    bm=bmesh.new()
    for (c,size,cuts,seed) in parts:
        r=random.Random(seed);b2=bmesh.new();bmesh.ops.create_icosphere(b2,subdivisions=5,radius=1);pl=[]
        for _ in range(cuts): n=V((r.gauss(0,1),r.gauss(0,1),r.gauss(0,.8))).normalized();pl.append((n,r.uniform(.60,.90)))
        off=V((r.random()*50,r.random()*50,r.random()*50))
        for v in b2.verts:
            p=v.co.normalized()*1.08
            for n,d in pl:
                k=p.dot(n)-d
                if k>0:p-=n*k*.94
            nn=v.co.normalized();q=p*1.0+off
            p+=nn*(.11*noise.fractal(q*1.3,1,2,5)+.035*noise.ridged_multi_fractal(q*2.8,1,2,4,1,2)-.03); st=math.sin((p.z*7+noise.noise(q*1.1)*2.5));p+=V((nn.x,nn.y,0))*.018*st
            v.co=V((p.x*size[0],p.y*size[1],p.z*size[2]))+V(c)
        me=bpy.data.meshes.new('t');b2.to_mesh(me);b2.free();bm.from_mesh(me)
    me=bpy.data.meshes.new(name);bm.to_mesh(me);nf=len(bm.faces);bm.free();o=bpy.data.objects.new('t',me);bpy.context.scene.collection.objects.link(o)
    m=o.modifiers.new('d','DECIMATE');m.ratio=tris/nf;e=o.evaluated_get(bpy.context.evaluated_depsgraph_get());m2=e.to_mesh();p=Part();p.add([v.co for v in m2.vertices],[list(f.vertices) for f in m2.polygons],ROCK);bpy.data.objects.remove(o)
    objs=[to_obj(p,name,48)]
    if lo:
        o2=bpy.data.objects.new('t2',me);bpy.context.scene.collection.objects.link(o2);m=o2.modifiers.new('d','DECIMATE');m.ratio=lo/nf;m2=o2.evaluated_get(bpy.context.evaluated_depsgraph_get()).to_mesh();q=Part();q.add([v.co for v in m2.vertices],[list(f.vertices) for f in m2.polygons],ROCK);bpy.data.objects.remove(o2);objs.append(to_obj(q,name+'_lo',70))
    for ob in objs:
        for x in objs:x.hide_render=x is not ob
        bake_ao([ob],dist,32)
    export(name,objs,kind='rock',ao_pow=1.2);PV[name]=objs[:1]
rock('rockL',[((0,0,.7),(2.1,1.6,1.5),16,1),((1.5,.8,.25),(1.1,1.0,.9),12,2),((-1.6,.7,.2),(.9,1.1,.8),12,9)],1500,1.5,260)
rock('rockM',[((0,0,.35),(1,.85,.75),14,3)],420)
rock('rockS',[((0,0,.18),(.55,.45,.36),12,4),((.62,.2,.10),(.36,.42,.26),12,5),((-.35,.52,.08),(.28,.3,.2),12,6)],420,.6)
rock('cliff',[((0,0,0),(9,5,14),22,21),((8.5,1.5,-3),(6,4.5,9.5),18,22),((-8,1.0,-2),(6.5,4.5,11),18,23),((2,-2,-9),(8,4,5),16,24)],2400,6.,560)
# stump / log ----------------------------------------------------------------------
p=Part();p.tube([(0,0,-3),(0,0,-.2),(.02,0,.5),(.04,.02,1.5),(.05,.0,2.0)],[.75,.62,.50,.46,.45],BARK,14,False,1,.35)
vs=[V((.05+math.cos(k/14*6.283)*.45*(1+0),math.sin(k/14*6.283)*.45,2.0+rnd.uniform(-.08,.45))) for k in range(14)]
p.add([V((.05,0,1.85))]+vs+[V((v.x*1.02,v.y*1.02,1.9)) for v in vs],[[0,1+k,1+(k+1)%14] for k in range(14)]+[[15+k,15+(k+1)%14,1+(k+1)%14,1+k] for k in range(14)],[CUT]*14+[BARK]*14)
o=to_obj(p,'stump',50);bake_ao([o],.8);export('stump',[o]);PV['stump']=[o]
p=Part();p.tube([(-3,0,0),(-1.2,.08,.02),(.8,-.05,.03),(3,.05,0)],[.30,.27,.25,.20],BARK,12,True,1,.25)
for x,a in((-1.5,.8),(.4,-.9),(1.8,.5)):p.tube([(x,0,.1),(x+.2,a*.4,.45),(x+.3,a*.7,.75)],[.08,.05,.015],DEADW,5)
o=to_obj(p,'log',50);bake_ao([o],.8);export('log',[o]);PV['log']=[o]
if __name__=='__main__': write('nature');bpy.ops.wm.save_as_mainfile(filepath=OUT+'/floda_nature.blend')
