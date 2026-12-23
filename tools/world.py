"""Flooded valley: 1536 m square, 1.5 m grid. x east, z south, spawn heads north (-z) into the morning sun."""
import numpy as np, json, os, zlib
from scipy import ndimage as ni
from PIL import Image
OUT=os.path.join(os.path.dirname(os.path.abspath(__file__)),'..','build'); N=1024; C=1.5; H0=N*C/2
g=(np.arange(N)+.5)*C-H0; X,Z=np.meshgrid(g,g); rng=np.random.default_rng(42)
def vnoise(scale,seed,o=5,ridge=False):
    s=np.zeros((N,N));a=1;t=0
    for i in range(o):
        n=max(3,int(N*C/scale*2**i)+3);r=np.random.default_rng(seed+i);G=r.random((n+3,n+3))*2-1
        if n*1.0<N: L=ni.zoom(G,(N/(n),)*2,order=3,mode='nearest',grid_mode=False)[:N,:N]
        else: L=ni.gaussian_filter(r.random((N,N))*2-1,.7)*1.6
        if L.shape!=(N,N): L=np.pad(L,((0,N-L.shape[0]),(0,N-L.shape[1])),mode='edge')
        s+=(1-2*np.abs(L) if ridge else L)*a;t+=a;a*=.5
    return s/t
ss=lambda a,b,x:(lambda t:t*t*(3-2*t))(np.clip((x-a)/(b-a),0,1))
n1=vnoise(120,1);n2=vnoise(38,2);n3=vnoise(11,3,4);wx=X+n1*34+n2*9;wz=Z+vnoise(120,9)*34+vnoise(38,8)*9
t=np.full((N,N),-9.);hi=np.zeros((N,N))
def blob(x,z,r,h,sx=1,sz=1,a=0,p=1.):
    global t,hi
    c,s=np.cos(a),np.sin(a);dx,dz=wx-x,wz-z;d=np.hypot((dx*c+dz*s)/sx,(-dx*s+dz*c)/sz);v=(1-d/r)*(r/45)
    hi=np.where(v>t,h,hi);t=np.maximum(t,v)
ISL=[ # x,z,r,h,sx,sz,a
(-62,-120,30,5.5,1.2,.8,.4),(70,-150,26,4.5,1.3,.8,-.3),(-8,-255,34,7,1.4,.7,.1),(-150,-30,34,6,.8,1.3,.3),(148,-60,30,6,1,1.2,.5),(140,-235,24,5,1.2,.8,0),
(-120,-300,40,9,1.3,.8,-.4),(60,-380,42,9,1.6,.7,.15),(95,90,24,4,1.2,.9,.8),(-85,120,28,5,1.3,.8,-.7),(250,70,48,8,1.2,1,.2),(395,40,62,11,1,1.3,.1),(330,200,34,6,1.3,.8,.5),
(-30,250,40,7,1.4,.8,.2),(-210,170,36,6,1,1.2,0),(-330,300,58,8,1.3,.9,.3),(-240,410,40,7,1.4,.8,0),(-430,200,40,8,.9,1.3,0),(30,420,50,9,1.5,.9,-.2),(480,-120,40,9,1,1.4,.2),(520,250,46,9,1,1.2,.4),(400,380,54,9,1.4,.9,-.4),
(-560,20,46,10,1,1.4,.1),(200,470,36,7,1.2,.9,.1),(-120,520,40,8,1.4,.8,.1),(-520,430,50,9,1,1,0)]
for b in ISL: blob(*b)
blob(-370,-190,175,17,1.25,.95,.5)                 # forest-channel landmass
r=np.hypot(X*1.0,Z*1.0);edge=(np.maximum(r,np.maximum(abs(X),abs(Z))*.97)-(612+n1*70+n2*16))/45   # valley rim
E=edge;hi=np.where(E>t,14+ss(0,3.6,E)*(66+46*vnoise(260,30,4)),hi);t=np.maximum(t,E)
land=np.clip(t,0,None)
h=np.where(t>0,hi*(1-np.exp(-land*2.3))+land*2.0,-11.5*(1-np.exp(np.minimum(t,0)*1.55)))
h+=ss(.02,.8,t)*(n2*2.0+n3*.55+vnoise(5,60,2)*.10)+(t<=.02)*(n2*.9*ss(0,-.6,t)+n3*.18)
h+=ss(1.2,3.5,E)*(vnoise(70,33,6,True)*22)
# channel carve
def poly(pts,w,depth,bank):
    global h
    p=np.array(pts,float);u=np.linspace(0,1,len(p));f=np.linspace(0,1,140);from scipy.interpolate import CubicSpline
    q=CubicSpline(u,p)(f);m=np.ones((N,N),bool);from scipy.spatial import cKDTree
    k=cKDTree(np.concatenate([q[i]+(q[i+1]-q[i])*np.linspace(0,1,8)[:,None] for i in range(139)]));d=k.query(np.stack([X+n2*7,Z+n3*4],-1).reshape(-1,2),workers=4)[0].reshape(N,N)
    tgt=depth*(1-ss(w*.45,w*1.0,d));k_=1-ss(w*.8,w+bank,d);h=np.minimum(h,h*(1-k_)+tgt*k_+.0);return q
CH=poly([(-165,-110),(-235,-128),(-300,-90),(-365,-130),(-400,-215),(-370,-290),(-300,-318),(-215,-300)],21,-5.5,26)
CH2=poly([(-365,-130),(-430,-95),(-500,-120),(-560,-170)],15,-4.2,20)
# flooded forest shallows
q=np.hypot(wx-150,(wz-330)*1.1);f=1-ss(60,130,q);h=np.maximum(h,-11.5+f*(10.1+n2*1.3+n3*.7))
# NE massif + waterfall ---------------------------------------------------------
MX,MZ,MR=352,-455,132
dx,dz=X-MX,Z-MZ;ang=np.arctan2(dz,dx);c=MR+n1*30+n2*13+vnoise(16,44,3)*4.5-np.hypot(dx,dz*1.05)
back=ss(0,120,(dx*.62-dz*.78));top=74+back*46+n2*5+vnoise(60,45,5,True)*12*ss(20,70,c)
ter=ss(0,1,(c+3)/21);ter=ter*.78+.22*(np.floor(ter*4)+ss(.15,.75,(ter*4)%1))/4
wdir=np.array([-.58,.81]);wdir/=np.linalg.norm(wdir);side=np.array([-wdir[1],wdir[0]]);al=dx*wdir[0]+dz*wdir[1];sd=dx*side[0]+dz*side[1]
notch=np.exp(-(sd/13)**2)*ss(20,60,al);c2=c-notch*10
ter=ss(0,1,(c2+3)/21);ter=ter*.78+.22*(np.floor(ter*4)+ss(.15,.75,(ter*4)%1))/4
mass=-8+(top-notch*13*ss(0,40,c2)+8)*ter; h=np.where(c2>-3,np.maximum(h*(1-ss(-3,12,c2)),0)*0+np.maximum(h,mass),h)
pl=np.exp(-(((al-(MR+16))/30)**2+(sd/30)**2));h=h*(1-ss(.35,.9,pl))+(-6)*ss(.35,.9,pl)*1.0+0*pl
# locate the lip
iy,ix=lambda z:int((z+H0)/C),lambda x:int((x+H0)/C)
def ht(x,z):
    fx=np.clip((x+H0)/C-.5,0,N-1.001);fz=np.clip((z+H0)/C-.5,0,N-1.001);i=int(fx);j=int(fz);u=fx-i;v=fz-j
    return float((h[j,i]*(1-u)+h[j,i+1]*u)*(1-v)+(h[j+1,i]*(1-u)+h[j+1,i+1]*u)*v)
prof=[(a,ht(MX+wdir[0]*a,MZ+wdir[1]*a)) for a in np.arange(60,190,1.)]
lipi=max(i for i,(a,y) in enumerate(prof) if y>50);lip=prof[lipi];base=next(a for a,y in prof[lipi:] if y<-1.5)
fall=dict(x=MX+wdir[0]*lip[0],z=MZ+wdir[1]*lip[0],y=lip[1]+.4,dx=wdir[0],dz=wdir[1],w=15,run=base-lip[0]+3)
print('fall',fall,'base',base)
# structures: type,x,z,yaw(deg; model front = +z after export of -Y),y(None = pad on terrain),pad
S=[];PADS=[]
def put(k,x,z,yaw,y=None,pad=0,ph=1.4):
    if pad:
        d=np.hypot(X-x,Z-z);w=1-ss(pad,pad*1.9,d);h[:]=h*(1-w)+ph*w
        PADS.append((x,z,pad))
    S.append([k,round(x,2),round(z,2),yaw,y]);
def shore(x,z,dx,dz,lv=.35):
    n=np.hypot(dx,dz);dx/=n;dz/=n;s=0
    while ht(x+dx*s,z+dz*s)>lv and s<200:s+=.5
    return x+dx*s,z+dz*s,np.degrees(np.arctan2(dx,dz))
def dock(k,x,z,dx,dz,L):
    a,b,yaw=shore(x,z,dx,dz,.55);n=np.hypot(dx,dz);S.append([k,round(a+dx/n*(L/2-1.2),2),round(b+dz/n*(L/2-1.2),2),yaw,0.]);return a+dx/n*L,b+dz/n*L
# home island (by the spawn)
put('cabin',-150,-34,60,None,8,2.0);put('tent',-140,-58,20,None,3.5,2.2);put('campfire',-134,-50,0,None,2.5,2.0);dock('dock',-140,-28,1,.45,12);dock('boathouse',-136,-44,1,-.1,7.6);S.append(['sign',-131.5,-30,60,None])
put('tower',95,92,200,None,4.5,3.0);dock('pier',95,92,-1,-.4,9);put('campfire',90,99,0,None,2.5,2.4);put('tent',98,103,150,None,3,2.4)
put('ruins',-8,-252,0,None,6,1.6);put('columns',12,-262,0,None,6,1.2)
put('ruins',392,30,-90,None,7,3.0);put('columns',378,58,20,None,7,1.6);put('columns',410,74,60,-1.0);put('ruins',366,12,-60,-1.6);put('campfire',395,46,0,None,2.5,3.0);dock('pier',385,50,-1,.3,9)
put('cabin',62,-372,170,None,8,2.6);dock('dock',60,-362,.1,1,12);put('campfire',50,-366,0,None,2.5,2.2)
put('cabin',-330,292,200,None,8,2.4);dock('dock',-322,284,.7,-.7,12);dock('boathouse',-338,305,-.4,1,7.6);put('campfire',-318,296,0,None,2.5,2.2)
for x,z,yw,y in((-268,262,30,-1.5),(-292,232,75,-2.1),(-252,226,-20,-1.0),(-232,262,110,-2.5),(-275,200,10,-1.8)): S.append(['cabin',x,z,yw,y]);d=np.hypot(X-x,Z-z);w=1-ss(6,22,d);h[:]=h*(1-w)+(-3.6)*w
for x,z,yw in((-258,244,40),(-280,247,120),(-250,208,-10)):S.append(['pier',x,z,yw,0.])
put('tower',-372,-52,150,None,4.5,8);put('tent',-318,-208,120,None,3.5,5);put('campfire',-311,-213,0,None,2.5,5);
put('tower',402,372,-30,None,4.5,5.5);dock('pier',400,372,-1,-.6,9);put('tent',412,384,0,None,3.5,5);put('campfire',405,383,0,None,2.5,5.2)
put('cabin',-28,252,-20,None,8,2.4);dock('dock',-26,246,.2,-1,12);put('campfire',-14,250,0,None,2.5,2.3)
put('tower',196,470,-160,None,4.5,3.5);put('ruins',480,-122,90,None,7,3.0)
RAMPS=[(26,-55,-8),(-40,40,95),(190,-20,-60),(205,-150,30),(-5,-180,180),(-160,110,-130),(280,-20,170),(140,200,20),(-120,360,-80),(300,300,-30),(-460,310,20),(-30,-430,90),(440,140,200),(205,-285,0)]
for x,z,yw in RAMPS:S.append(['ramp',x,z,yw,0.]);d=np.hypot(X-x,Z-z);w=1-ss(13,40,d);h[:]=np.minimum(h,h*(1-w)+(-5.)*w)
BU=[(0,10),(18,-70),(60,-95),(112,-104),(104,-170),(48,-205),(28,-150),(-14,-95),(-48,-50),(-25,-5)]     # race course
# floating supply crates / fuel, placed over open water
free=(h<-2.2);dl=ni.distance_transform_edt(free)*C
def openw(x,z,m=6): j,i=int((z+H0)/C),int((x+H0)/C);return 0<=j<N and 0<=i<N and dl[j,i]>m
crates=[(10,-30),(-262,-110),(-402,-205),(-300,-318),(-260,248),(-240,235),(150,-120),(fall['x']+wdir[0]*62,fall['z']+wdir[1]*62),(355,90),(430,30),(150,310),(110,350),(20,-300),(-180,-240),(-60,190),(-420,290),(300,120),(470,320),(40,500),(-520,-110),(200,-330),(-200,60),(520,-20),(0,340)]
fuel=[(60,20),(-190,-60),(-250,280),(70,-335),(350,-10),(230,330),(-350,-300),(-90,-200),(420,200),(-420,120),(90,250),(260,-230)]
def fix(L,m=5):
    o=[]
    for x,z in L:
        for r_ in range(0,90,3):
            c=[(x+r_*np.cos(a),z+r_*np.sin(a)) for a in np.arange(0,6.28,.5)];c=[q for q in c if openw(*q,m)]
            if c:o.append([round(float(c[0][0]),1),round(float(c[0][1]),1)]);break
    return o
crates=fix(crates);fuel=fix(fuel)
# slope + trees ------------------------------------------------------------------
gz,gx=np.gradient(h,C);sl=np.hypot(gx,gz);PINE,CEDAR,OAK,BIRCH,DEAD,BUSH,RL,RM,RS,CLIFF,STUMP,LOG,LILY,ROCKX=range(14)
block=np.zeros((N,N),bool)
for k,x,z,yw,y in S: rr={'cabin':6.5,'tower':4.5,'tent':3.2,'campfire':3,'boathouse':8,'dock':5,'pier':5,'ruins':5,'columns':7,'ramp':15,'sign':1.5}[k];block|=np.hypot(X-x,Z-z)<rr
for x,z in BU: block|=np.hypot(X-x,Z-z)<8
block|=np.hypot(X-(fall['x']+wdir[0]*15),Z-(fall['z']+wdir[1]*15))<30
block|=np.hypot(X,Z-40)<26
dens=vnoise(60,70,4);kind=vnoise(95,71,3);T=[]
def scatter(step,fn,seed):
    r=np.random.default_rng(seed);n=int(N*C/step);jx,jz=np.meshgrid(np.arange(n),np.arange(n));px=((jx+r.random((n,n)))*step-H0).ravel();pz=((jz+r.random((n,n)))*step-H0).ravel()
    i=np.clip(((px+H0)/C).astype(int),0,N-1);j=np.clip(((pz+H0)/C).astype(int),0,N-1);u=r.random(len(px));v=r.random(len(px))
    for a in range(len(px)): 
        o=fn(px[a],pz[a],h[j[a],i[a]],sl[j[a],i[a]],block[j[a],i[a]],dens[j[a],i[a]],kind[j[a],i[a]],np.hypot(px[a],pz[a]),u[a],v[a],r)
        if o:T.append(o)
def Y(x,z):return ht(x,z)
def tr(x,z,y,s,b,d,k,R,u,v,r):
    if b or s>1.15 or y<-1.5 or abs(x)>752 or abs(z)>752:return
    shal=x>40 and x<270 and z>240 and z<440
    if y<.35:
        p=.34 if shal else (.05 if y>-1.1 else 0)
        if u>p:return
        t_=DEAD if v<(.35 if shal else .6) else CEDAR if v<.85 else PINE
    else:
        p=np.clip(.62+d*.95,.10,.95)*(1 if R<600 else .60)*(.55 if y<1.0 else 1)
        if u>p:return
        q=v+k*.25
        if y>30 or R>600: t_=PINE if q<.62 else CEDAR if q<.985 else DEAD
        else: t_=PINE if q<.40 else CEDAR if q<.66 else BIRCH if q<.82 else OAK if q<.965 else DEAD
        if t_==OAK and s>.6:t_=PINE
    sc=r.uniform(.62,1.28) if t_!=OAK else r.uniform(.7,1.1)
    return (t_,x,Y(x,z)-.15,z,r.random(),sc)
scatter(4.7,tr,5);nt=len(T)
def bush(x,z,y,s,b,d,k,R,u,v,r):
    if b or y<.35 or s>.9 or R>620 or u>.34:return
    return (BUSH,x,Y(x,z)-.05,z,r.random(),r.uniform(.6,1.5))
scatter(4.2,bush,6)
def rocks(x,z,y,s,b,d,k,R,u,v,r):
    if b or R>640 or y<-2.2 or y>40:return
    near=y<.9;p=.13 if near else .035+(.10 if s>.7 else 0)
    if u>p:return
    t_=(RL if v<.30 else RM if v<.62 else RS);return (t_,x,Y(x,z)-(.25 if t_==RL else .08),z,r.random(),r.uniform(.6,1.35)*(1.2 if t_==RL else 1))
scatter(5.2,rocks,7)
# cliff slabs hugging the massif face
for a in np.arange(-3.0,3.2,.105):
    for ring,yy in((0,.16),(1,.52),(2,.84)):
        rr=None
        for R_ in np.arange(200,40,-1.5):
            x=MX+np.cos(a)*R_;z=MZ+np.sin(a)*R_
            if abs(x)>750 or abs(z)>750:break
            if ht(x,z)>top.mean()*yy*.95:rr=R_;break
        if rr is None:continue
        s_=(x-MX)*side[0]+(z-MZ)*side[1];al_=(x-MX)*wdir[0]+(z-MZ)*wdir[1]
        if abs(s_)<15 and al_>0:continue
        if rng.random()<.22:continue
        o=(rng.random()-.5)*.5; yaw=((np.degrees(np.arctan2(np.cos(a),np.sin(a)))/360)+o*.12)%1
        T.append((CLIFF,x-np.cos(a)*3,Y(x,z)-3+rng.uniform(-3,3),z-np.sin(a)*3,yaw,rng.uniform(.62,1.12)))
for s_ in(-20,20):
    for al_o,yf in((3,.2),(-2,.55),(-7,.86)): x=fall['x']+side[0]*s_+wdir[0]*(al_o+4);z=fall['z']+side[1]*s_+wdir[1]*(al_o+4);T.append((CLIFF,x,fall['y']*yf,z,(np.degrees(np.arctan2(wdir[0],wdir[1]))/360+.04*np.sign(s_))%1,.95))
for i in range(16):
    a=rng.uniform(-1,1);d_=rng.uniform(6,20);x=fall['x']+wdir[0]*(fall['run']+d_*.55)+side[0]*a*19;z=fall['z']+wdir[1]*(fall['run']+d_*.55)+side[1]*a*19;T.append((RL,x,-.9+rng.uniform(-.5,.3),z,rng.random(),rng.uniform(.9,1.9)))
def shallow(x,z,y,s,b,d,k,R,u,v,r):
    if b or R>640:return
    if -1.6<y<-.35 and u<.10+.10*(d>.1): return (LILY,x,0,z,r.random(),r.uniform(.8,1.6))
    if -2.4<y<-.8 and u<.125: return (STUMP,x,y+.3+r.uniform(0,1.),z,r.random(),r.uniform(.6,1.2))
    if .3<y<4 and u<.012: return (LOG,x,Y(x,z)+.12,z,r.random(),r.uniform(.7,1.2))
scatter(6.,shallow,8)
T.append((STUMP,-19,-1.0,-2,.3,1.45))
# canopy density for ground shading
can=np.zeros((N,N));
for t_,x,y,z,a,sc in T:
    if t_<=DEAD:
        w={0:1,1:1,2:1.6,3:.7,4:.15}[t_];can[min(N-1,int((z+H0)/C)),min(N-1,int((x+H0)/C))]+=w*sc
can=1-np.exp(-ni.gaussian_filter(can,1.9)*15);Image.fromarray((np.clip(can,0,1)*255).astype(np.uint8)).resize((512,512),Image.BOX).save(OUT+'/canopy.png')
cnt=np.bincount([q[0] for q in T],minlength=14);print('trees',nt,'counts',cnt.tolist(),'h',h.min(),h.max())
# ---- pack
q=np.round((np.clip(h,-20,200)+20)*100).astype(np.int32);dq=np.diff(q,axis=1,prepend=0);dq[1:,0]=np.diff(q[:,0]);dq=dq.astype(np.int16)
raw=dq.astype('<i2').tobytes();a=np.frombuffer(raw,np.uint8);sh=np.concatenate([a[0::2],a[1::2]]).tobytes()
open(OUT+'/height.z','wb').write(zlib.compress(sh,9))
order=np.argsort([q[0] for q in T],kind='stable');T=[T[i] for i in order];ar=np.array([[q[0],round((q[1]+768)/1536*65535),round((q[2]+20)*200),round((q[3]+768)/1536*65535),int(q[4]*256)%256,min(255,round(q[5]*100))] for q in T]).clip(0,65535)
rec=np.zeros(len(T),dtype=[('x','<u2'),('y','<u2'),('z','<u2'),('r','u1'),('s','u1')]);rec['x']=ar[:,1];rec['y']=ar[:,2];rec['z']=ar[:,3];rec['r']=ar[:,4];rec['s']=ar[:,5];open(OUT+'/inst.z','wb').write(zlib.compress(rec.tobytes(),9))
for s in S:
    if s[4] is None:s[4]=round(ht(s[1],s[2]),2)
    s[3]=round(float(s[3]),1)
json.dump(dict(n=N,cell=C,counts=cnt.tolist(),structs=S,buoys=BU,crates=crates,fuel=fuel,fall={k:round(float(v),3) for k,v in fall.items()}),open(OUT+'/world.json','w'))
print('sizes',os.path.getsize(OUT+'/height.z')//1024,os.path.getsize(OUT+'/inst.z')//1024,len(crates),len(fuel))
# preview
nx=-np.gradient(h,C)[1];nz=-np.gradient(h,C)[0];l=(nx*.5+.7-nz*.5)/np.sqrt(nx**2+nz**2+1);l=np.clip(l,0.1,1.2)[...,None]
col=np.where((h<0)[...,None],np.array([20,50,85])+np.clip(h[...,None]+12,0,12)*np.array([6,9,8]),np.where((sl>1.0)[...,None],np.array([150,145,140]),np.array([88,120,60])))*np.where((h<0)[...,None],1,l)
im=np.clip(col,0,255).astype(np.uint8)
for t_,x,y,z,a,sc in T:
    if t_<=4: im[min(N-1,int((z+H0)/C)),min(N-1,int((x+H0)/C))]=[30,60,25] if t_!=4 else [90,70,50]
im=Image.fromarray(im);from PIL import ImageDraw;d=ImageDraw.Draw(im);P=lambda x,z:((x+H0)/C,(z+H0)/C)
for k,x,z,yw,y in S:a,b=P(x,z);d.ellipse([a-4,b-4,a+4,b+4],outline=(255,60,40) if k!='ramp' else (255,230,0));d.text((a+5,b-5),k[:4],fill=(255,255,255))
for x,z in crates:a,b=P(x,z);d.rectangle([a-2,b-2,a+2,b+2],fill=(255,160,0))
a,b=P(fall['x'],fall['z']);d.ellipse([a-5,b-5,a+5,b+5],fill=(0,255,255));a,b=P(0,40);d.ellipse([a-5,b-5,a+5,b+5],fill=(255,0,255));im.save(OUT+'/_world.png')
