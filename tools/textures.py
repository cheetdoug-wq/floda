from texlib import *
import rock
# 1 forest floor / grassy moss -----------------------------------------
blades=np.zeros((S,S),np.float32);bt=np.zeros((S,S),np.float32)
for _ in range(15000):
    x,y=rng.random(2)*S;ang=rng.random()*6.283;L=rng.uniform(10,30);w=rng.uniform(.7,1.7);v=rng.random();hh=rng.uniform(.4,1)
    n=int(L);t=np.linspace(0,1,n);ang2=ang+t*rng.uniform(-.8,.8)
    px=x+np.cumsum(np.cos(ang2));py=y+np.cumsum(np.sin(ang2))
    for k in range(-1,2):
        ix=(px+k*np.sin(ang)*w*.6).astype(int)%S;iy=(py-k*np.cos(ang)*w*.6).astype(int)%S
        hv=hh*(.4+.6*t)
        m=hv>blades[iy,ix];blades[iy[m],ix[m]]=hv[m];bt[iy[m],ix[m]]=v
soil=n01(fbm(5,5,121,7)); patch=ss(.35,.62,n01(fbm(3,3,130,6)))
g=ramp(bt,[(0,(.10,.17,.045)),(.5,(.19,.27,.07)),(.82,(.30,.35,.11)),(.9,(.38,.30,.15)),(1,(.42,.33,.18))])
s=ramp(soil,[(0,(.09,.065,.045)),(.6,(.19,.14,.09)),(1,(.27,.21,.14))])
m=(blades>0)[...,None]*(.45+.55*patch[...,None]); a=s*(1-m)+g*m*(.6+.55*blades[...,None])
save(1,a,ni.gaussian_filter(.5*blades*(.4+.6*patch)+.5*soil,.7,mode='wrap'),.035,np.full((S,S),.95))

# 2 pebbles + sand ------------------------------------------------------
H=np.zeros((S,S));A=ramp(n01(fbm(4,4,200,7)),[(0,(.27,.235,.19)),(1,(.46,.41,.33))])
for n,sd,k in((30,210,.5),(17,211,.8),(9,212,1.)):
    d,i=worley(n,sd,2,x=X+.006*fbm(8,8,5,3),y=Y+.006*fbm(8,8,6,3)); e=(d[1]-d[0]); keep=(i>.35 if n<30 else i>.1)&(e>.05)
    dome=np.sqrt(np.clip(e,0,1))*k; col=ramp((i*7.3)%1,[(0,(.25,.26,.28)),(.4,(.41,.40,.385)),(.7,(.52,.46,.39)),(1,(.62,.60,.56))])
    mm=keep&(dome>H*.8); H=np.where(mm,dome,H*.75);A=np.where(mm[...,None],col*(.75+.4*dome[...,None]/k),A*.93)
save(2,A,ni.gaussian_filter(H,1,mode='wrap')*.5+.05*n01(fbm(32,32,220,4)),.05,np.full((S,S),.82))

# 3 weathered wood, grain along V --------------------------------------
wob=.018*fbm(3,1,300,4)+.004*fbm(9,2,301,3)
gr=fbm(26,1,310,6,x=X+wob,y=Y); fine=fbm(110,2,320,4,x=X+wob*1.2,y=Y); rings=.5+.5*np.sin((X+wob*2.4)*2*np.pi*11+gr*3)
knot=np.zeros((S,S));
for _ in range(7):
    kx,ky=rng.random(2);dx=(X-kx+.5)%1-.5;dy=((Y-ky+.5)%1-.5)*.45;r=np.hypot(dx,dy);knot=np.maximum(knot,np.exp(-(r/.013)**2))
    rings=np.where(r<.06,rings*(r/.06)+(1-r/.06)*(.5+.5*np.sin(r*900)),rings)
splits=ss(.55,.75,n01(fbm(40,1,340,3,x=X+wob,y=Y))); 
t=np.clip(.45*n01(gr)+.3*rings+.35*n01(fine)-.05,0,1)
a=ramp(t,[(0,(.185,.13,.09)),(.4,(.36,.27,.19)),(.75,(.50,.405,.30)),(1,(.60,.51,.40))])
grey=n01(fbm(3,2,350,5))[...,None]*.5; a=a*(1-grey)+a.mean(-1,keepdims=True)*np.array([1.02,1,.97])*grey
a*=(1-.55*splits[...,None]); a=a*(1-knot[...,None]*.75)+np.array([.10,.06,.04])*knot[...,None]*.75
save(3,a,.5*t-.45*splits-.2*knot,.028,.80+.12*n01(fine))

# 4 bark -----------------------------------------------------------------
wx=X+.035*fbm(4,3,400,5);wy=Y+.02*fbm(4,4,410,4)
d,i=worley(11,420,2,x=wx,y=wy,ny=4); e=ss(0,.42,d[1]-d[0]); pl=fbm(22,5,430,6,True,x=wx,y=wy)
h=.6*e+.25*n01(pl)+.12*i; a=ramp(np.clip(h*.95+.12*fbm(6,6,440,5),0,1),[(0,(.07,.05,.04)),(.45,(.21,.155,.115)),(.8,(.35,.27,.205)),(1,(.44,.36,.285))])
mo=ss(.58,.8,n01(fbm(4,3,450,6)))[...,None]*.45; a=a*(1-mo)+np.array([.20,.24,.12])*mo
save(4,a,h,.055,np.full((S,S),.92))

# 5 birch -----------------------------------------------------------------
base=n01(fbm(4,8,500,6)); a=ramp(base,[(0,(.62,.59,.54)),(.5,(.80,.78,.74)),(1,(.92,.91,.88))]); h=.25*base
mask=np.zeros((S,S))
for _ in range(420):
    x,y=rng.random(2);L=rng.uniform(.01,.07);w=rng.uniform(.0012,.004);dx=np.abs((X-x+.5)%1-.5)/L;dy=np.abs((Y-y+.5)%1-.5)/w
    mask=np.maximum(mask,np.clip(1.5-np.hypot(dx,dy),0,1))
for _ in range(9):
    x,y=rng.random(2);dx=np.abs((X-x+.5)%1-.5)/.10;dy=np.abs((Y-y+.5)%1-.5+.03*fbm(9,9,510,4))/.03;mask=np.maximum(mask,np.clip(1.6-np.hypot(dx,dy)+.4*fbm(20,20,511,3),0,1))
a=a*(1-mask[...,None])+np.array([.085,.075,.07])*mask[...,None]; save(5,a,h-.35*mask,.02,np.full((S,S),.75))

# 6 canvas ------------------------------------------------------------------
w=.5+.25*np.sin(X*2*np.pi*128)*np.sign(np.sin(Y*2*np.pi*64))+.25*np.sin(Y*2*np.pi*128); st=n01(fbm(4,4,600,6))
save(6,np.repeat((.62+.25*st+.08*w)[...,None],3,-1),.06*w+.2*st,.02,np.full((S,S),.88))
# 7 painted / moulded panel: near white, faint scuffs ------------------------
st=n01(fbm(5,5,700,6)); sc=ss(.6,.75,n01(fbm(60,3,710,3)))*ss(.5,.8,n01(fbm(5,5,711,4)))
save(7,np.repeat((.90+.08*st-.10*sc)[...,None],3,-1),.05*st+.02*n01(fbm(90,90,720,2)),.012,.45+.25*sc+.12*st)

# foam: R = lacy foam, G = bubbles, B = soft noise -----------------------------
wx=X+.05*fbm(5,5,800,5);wy=Y+.05*fbm(5,5,810,5)
lace=np.zeros((S,S))
for n,sd,k in((7,820,1.),(15,821,.75),(33,822,.5)):
    d,_=worley(n,sd,2,x=wx,y=wy);lace=np.maximum(lace,k*(1-ss(.02,.30,d[1]-d[0])))
lace*=.55+.45*n01(fbm(6,6,830,5)); d,_=worley(60,840,1);bub=np.clip(1-d[0]*1.7,0,1)
f=np.stack([n01(lace),bub,n01(fbm(4,4,850,7))],-1);Image.fromarray((f*255).astype(np.uint8)).resize((512,512),Image.LANCZOS).save(f'{OUT}/foam.png')
# cloud noise: R perlin-worley, G detail fbm, B big fbm --------------------------
def pw(n,sd):
    s=0
    for i,a in enumerate((.6,.28,.12)): d,_=worley(n<<i,sd+i,1);s=s+a*(1-np.clip(d[0],0,1))
    return s
cl=np.stack([n01(.62*pw(5,900)+.38*n01(fbm(4,4,910,6))),n01(pw(16,920)+.3*fbm(24,24,921,4)),n01(fbm(3,3,930,7))],-1)
Image.fromarray((cl*255).astype(np.uint8)).resize((512,512),Image.LANCZOS).save(f'{OUT}/noise.png')

# splash atlas 2x2 (alpha in L), droplets thrown from a core -----------------------
T=256;sheet=np.zeros((T*2,T*2))
for q in range(4):
    im=np.zeros((T,T)); yy,xx=np.mgrid[0:T,0:T]
    if q<3:
        for _ in range(420):
            a_=rng.random()*6.283;r=abs(rng.normal(0,.36 if q else .28))*T*.5;x,y=T/2+np.cos(a_)*r,T/2+np.sin(a_)*r
            rr=rng.uniform(.8,5.5)*(1-min(r/(T*.5),1))+.7
            if r<T*.44:
                x0,x1=int(max(0,x-12)),int(min(T,x+12));y0,y1=int(max(0,y-12)),int(min(T,y+12))
                im[y0:y1,x0:x1]+=np.exp(-((xx[y0:y1,x0:x1]-x)**2+(yy[y0:y1,x0:x1]-y)**2)/(rr*rr))*rng.uniform(.25,.8)
        r=np.hypot(xx-T/2,yy-T/2)/(T/2);im=np.clip(im+.30*np.exp(-(r/.38)**2),0,1)
    else:
        r=np.hypot(xx-T/2,yy-T/2)/(T/2);nx=(xx/T);ny=(yy/T)
        im=np.exp(-(r/.45)**2)*(.35+1.0*n01(fbm(4,4,950,6,x=nx,y=ny)))
    r=np.hypot(xx-T/2,yy-T/2)/(T/2);im*=1-ss(.75,.98,r)
    sheet[(q//2)*T:(q//2+1)*T,(q%2)*T:(q%2+1)*T]=np.clip(im,0,1)
Image.fromarray((sheet*255).astype(np.uint8)).save(f'{OUT}/splash.png')
if __name__=='__main__':
    W=Image.new('RGB',(4*384,3*384))
    for i in range(8): W.paste(Image.open(f'{OUT}/alb_{i}.png').resize((384,384)),((i%4)*384,(i//4)*384))
    for i,n in enumerate(['foam','noise','splash','nrm_0']): W.paste(Image.open(f'{OUT}/{n}.png').convert('RGB').resize((384,384)),(i*384,768))
    W.save(f'{OUT}/_tex.png')
