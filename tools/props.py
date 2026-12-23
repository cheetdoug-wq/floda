from bl import *
reset(); PV={}
W1=spec((.95,.90,.85),.85,0,'wood');W2=spec((.72,.66,.60),.88,0,'wood');W3=spec((.50,.44,.40),.9,0,'wood');W4=spec((1.05,.98,.88),.85,0,'wood');WET=spec((.30,.29,.24),.6,0,'wood')
SH=[spec((.50,.45,.42),.9,0,'wood'),spec((.62,.55,.50),.9,0,'wood'),spec((.42,.40,.40),.9,0,'wood'),spec((.56,.57,.45),.95,0,'wood')]
ST=[spec((1.05,1.0,.92),.88,0,'rock'),spec((.88,.85,.80),.88,0,'rock'),spec((1.2,1.12,1.0),.88,0,'rock'),spec((.72,.78,.62),.92,0,'rock')]
IRON=spec((.10,.10,.11),.55,.8);RUST=spec((.26,.13,.07),.8,.3);WIN=spec((1.0,.62,.24),.2,0,'panel',.35);DK=spec((.02,.018,.016),.9)
RED=spec((.72,.045,.03),.35);WHT=spec((.88,.88,.86),.35);YEL=spec((.85,.55,.05),.4);LAMP=spec((1,.35,.15),.3,0,'panel',1.);BLK=spec((.03,.03,.035),.6)
TENT=spec((.26,.33,.12),.85,0,'canvas');TENTD=spec((.10,.13,.05),.9,0,'canvas');ROPE=spec((.55,.45,.28),.9,0,'canvas');PAP=spec((.75,.70,.58),.8);CHAR=spec((.03,.026,.024),.95,0,'bark');EMB=spec((1,.28,.05),.9,0,'panel',.9);LINEN=spec((.5,.12,.08),.9,0,'canvas')
def pick(*a): return rnd.choice(a)
def done(name,p,dist=1.2,ang=35,extra=()):
    o=to_obj(p,name,ang);bake_ao([o],dist,32);export(name,[o]);PV[name]=[o]
def planks(p,x0,x1,y0,y1,z,axis,w=.19,t=.045,sp=(W1,W2,W4),gap=.014,miss=0.,over=.05):
    """deck boards; axis = direction boards run along"""
    a0,a1=(y0,y1) if axis=='x' else (x0,x1); n=round((a1-a0)/(w+gap)); w=(a1-a0)/n-gap
    for i in range(n):
        if rnd.random()<miss: continue
        c=a0+(i+.5)*(w+gap); e0,e1=rnd.uniform(-over,over),rnd.uniform(-over,over);r=Matrix.Rotation(rnd.uniform(-.012,.012),3,'Z')@Matrix.Rotation(rnd.uniform(-.02,.02),3,'X' if axis=='x' else 'Y'); dz=rnd.uniform(-.006,.006)
        if axis=='x': p.box(((x0+x1)/2+(e0+e1)/2,c,z+dz),(x1-x0+e1-e0,w,t),pick(*sp),r,-.008)
        else: p.box((c,(y0+y1)/2+(e0+e1)/2,z+dz),(w,y1-y0+e1-e0,t),pick(*sp),r,-.008)
def post(p,x,y,z0,z1,r=.11,sp=W2):
    p.tube([(x,y,z0),(x+rnd.uniform(-.03,.03),y+rnd.uniform(-.03,.03),(z0+z1)/2),(x,y,z1-.03),(x,y,z1)],[r*1.12,r*1.04,r,r*.82],sp,9,True,1,.12)
def shingles(p,xa,xb,eave,ridge,rows,ov=.0):
    """roof slope between eave (y,z) and ridge (y,z) running x"""
    ey,ez=eave;ry,rz=ridge;d=V((0,ry-ey,rz-ez));L=d.length;d.normalize();nr=V((0,-d.z,d.y));nr=nr if nr.z>0 else -nr;rot=Matrix((V((1,0,0)),d,V((1,0,0)).cross(d))).transposed()
    p.box(((xa+xb)/2,(ey+ry)/2,(ez+rz)/2),(xb-xa-.06,L,.04),W3,rot,0)
    for r in range(rows):
        x=xa-rnd.uniform(0,.15)
        while x<xb:
            w=rnd.uniform(.22,.44);x1=min(x+w,xb+.04);
            if x1-x>.07:
                l=L/rows*1.55;c=V(((x+x1)/2,ey,ez))+d*(L*(r+.62)/rows+rnd.uniform(-.03,.02))+nr*(.045+rnd.uniform(0,.012));p.box(c,(x1-x-.012,l,.028),pick(*SH),rot@Matrix.Rotation(-.055,3,'X')@Matrix.Rotation(rnd.uniform(-.02,.02),3,'Z'),0,1,0,1)
            x=x1
# pier / dock modules (deck top z=.75, y length)
def pier(L,Wd,miss,rail=False,posts=.85):
    p=Part();n=max(2,round(L/2.6))
    for i in range(n+1):
        y=-L/2+.25+(L-.5)*i/n
        for s in(-1,1): post(p,s*(Wd/2-.10),y,-4.5,rnd.choice([posts,1.25,1.45]) if i%2==0 else .72)
        p.beam((-Wd/2-.08,y,.60),(Wd/2+.08,y,.60),.14,.16,W3)
        if i<n and i%2==0:
            y2=-L/2+.25+(L-.5)*(i+1)/n
            for s in(-1,1): p.beam((s*(Wd/2-.1),y,-.35),(s*(Wd/2-.1),y2,.55),.10,.05,W3)
    for s in(-1,0,1): p.beam((s*(Wd/2-.22),-L/2,.665),(s*(Wd/2-.22),L/2,.665),.10,.10,W3)
    planks(p,-Wd/2,Wd/2,-L/2,L/2,.74,'x',.20,.05,miss=miss); return p
done('dock',pier(12,2.4,.0)); done('pier',pier(9,2.2,.10,posts=1.0))
# boat dock with roof -----------------------------------------------------------
p=Part();LX,LY=6.4,7.6
for s in(-1,1):
    planks(p,s*LX/2-.65,s*LX/2+.65,-LY/2,LY/2,.74,'x',.20);
    for y in(-LY/2+.3,0,LY/2-.3):
        for q in(-.5,.5):post(p,s*LX/2+q,y,-4.5,3.0 if q*s<0 else 1.25,.12)
        p.beam((s*LX/2-.7,y,.6),(s*LX/2+.7,y,.6),.14,.16,W3)
        p.beam((s*(LX/2-.5),y,2.35),(s*(LX/2-1.15),y,2.98),.10,.10,W2)
planks(p,-LX/2+.6,LX/2-.6,-LY/2,-LY/2+1.3,.74,'y',.20)
for y in(-LY/2+.3,0,LY/2-.3):
    p.beam((-LX/2+.2,y,3.0),(LX/2-.2,y,3.0),.15,.18,W2);p.beam((0,y,3.0),(0,y,4.45),.13,.13,W2)
    for s in(-1,1):p.beam((s*(LX/2+.45),y,2.72),(0,y,4.50),.12,.14,W2)
for s in(-1,1):p.beam((s*(LX/2-.5),-LY/2-.3,3.10),(s*(LX/2-.5),LY/2+.3,3.10),.14,.16,W2)
p.beam((0,-LY/2-.4,4.55),(0,LY/2+.4,4.55),.12,.16,W2)
q=Part();shingles(q,-LY/2-.45,LY/2+.45,(-LX/2-.65,2.72),(0,4.68),9);shingles(q,-LY/2-.45,LY/2+.45,(LX/2+.65,2.72),(0,4.68),9);q.box((0,0,4.74),(LY+.9,.26,.05),W3,None,.01)
q.v=[(-v[1],v[0],v[2]) for v in q.v]; p.add([V(v) for v in q.v],q.f,q.sp,q.uv)
p.box((-LX/2,2.2,1.05),(.55,.55,.55),W4,None,.02);
for z in(1.0,1.55):p.beam((LX/2+.45,-LY/2+.3,z),(LX/2+.45,LY/2-.3,z),.05,.12,W2)
done('boathouse',p,1.8)
# cabin ------------------------------------------------------------------------
p=Part();CX,CY,Hh=6.2,4.8,2.55
for x in(-CX/2+.2,0,CX/2-.2):
    for y in(-CY/2+.2,CY/2-.2): p.box((x,y,-.6),(.55,.55,1.9),pick(*ST),Matrix.Rotation(rnd.uniform(-.2,.2),3,'Z'),.05,1,.04)
p.box((0,0,.32),(CX+.1,CY+.1,.20),W3,None,.01)
rows=11;rh=Hh/rows
def wall(a,b,holes,z0=.42,ht=Hh,gable=0):
    a,b=V(a),V(b);L=(b-a).length;d=(b-a).normalized();n=V((d.y,-d.x,0));rot=Matrix((d,n*-1,V((0,0,1)))).transposed();k=0;z=z0
    while z<z0+ht+gable-.05:
        lo,hi=0,L
        if z>z0+ht-.02: f=(z+rh*.5-z0-ht)/gable*L/2;lo,hi=f,L-f
        segs=[(lo,hi)]
        for h0,h1,hz0,hz1 in holes:
            if z+rh*.6>hz0 and z+rh*.4<hz1: segs=[s for q in segs for s in((q[0],min(q[1],h0)),(max(q[0],h1),q[1])) if s[1]-s[0]>.04]
        for s0,s1 in segs: p.box(a+d*(s0+s1)/2+V((0,0,z+rh/2))+n*rnd.uniform(-.006,.006),(s1-s0-.004,.075,rh-.008),pick(W1,W2,W2,W4),rot@Matrix.Rotation(.10,3,'X'),0,1,0,0)
        z+=rh;k+=1
F=-CY/2
wall((-CX/2,F,0),(CX/2,F,0),[(.85,1.95,1.25,2.25),(2.55,3.55,0,2.50),(4.25,5.35,1.25,2.25)])
wall((CX/2,CY/2,0),(-CX/2,CY/2,0),[(2.4,3.6,1.25,2.25)])
wall((CX/2,F,0),(CX/2,CY/2,0),[(1.8,3.0,1.25,2.25)],gable=1.75);wall((-CX/2,CY/2,0),(-CX/2,F,0),[(1.8,3.0,1.25,2.25)],gable=1.75)
p.box((0,0,.42+Hh/2),(CX-.24,CY-.24,Hh),DK)
for x in(-1,1):
    for y in(-1,1):p.box((x*CX/2,y*CY/2,.42+Hh/2),(.20,.20,Hh+.1),W3,None,.02)
def window(c,w,h,nx):
    r=Matrix.Identity(3) if nx[0]==0 else Matrix.Rotation(math.pi/2,3,'Z');c=V(c);n=V(nx)
    p.box(c-n*.03,(w,.02,h),WIN,r)
    for s in(-1,1):p.box(c+r@V((s*w/2,0,0))+n*.03,(.09,.10,h+.16),W4,r,.008);p.box(c+V((0,0,s*h/2))+n*.03,(w+.20,.12,.09),W4,r,.008)
    p.box(c+n*.015,(.035,.04,h),W4,r);p.box(c+n*.015,(w,.04,.035),W4,r)
    for s in(-1,1):p.box(c+r@V((s*(w/2+.27),0,0))+n*.05,(.40,.04,h+.06),W3,r,.008,1,0,2)
for x in(-CX/2+1.4,CX/2-1.4):window((x,F,1.75),1.0,.95,(0,-1,0))
window((0,CY/2,1.75),1.1,.95,(0,1,0));window((CX/2,0,1.75),1.1,.95,(1,0,0));window((-CX/2,0,1.75),1.1,.95,(-1,0,0))
for i in range(5):p.box((-CX/2+2.65+i*.20,F,1.45),(.19,.06,2.0),W3,None,.008)
p.box((-CX/2+3.05,F-.04,1.0),(.9,.03,.12),W2);p.box((-CX/2+3.05,F-.04,1.95),(.9,.03,.12),W2);p.lathe([(0,.0),(.03,.0),(.035,.04),(0,.05)],IRON,8,(-CX/2+3.38,F-.05,1.4),Matrix.Rotation(math.pi/2,3,'X'))
shingles(p,-CX/2-.55,CX/2+.55,(F-.55,2.72),(0,4.82),11);shingles(p,-CX/2-.55,CX/2+.55,(CY/2+.55,2.72),(0,4.82),11);p.box((0,0,4.90),(CX+1.1,.30,.05),W3,None,.01)
for x in(-CX/2-.5,CX/2+.5):
    for s in(-1,1):p.beam((x,s*(CY/2+.55),2.66),(x,0,4.80),.07,.20,W3)
# porch
planks(p,-CX/2,CX/2,F-1.9,F,.44,'y',.20);
for x in(-CX/2+.1,-1.0,1.0,CX/2-.1):post(p,x,F-1.8,-2.0,2.55,.085);
p.beam((-CX/2-.2,F-1.8,2.52),(CX/2+.2,F-1.8,2.52),.12,.14,W3);shingles(p,-CX/2-.35,CX/2+.35,(F-2.25,2.42),(F-.35,3.02),4)
for a,b in((-CX/2+.1,-1.0),(1.0,CX/2-.1)):
    p.beam((a,F-1.8,1.30),(b,F-1.8,1.30),.07,.10,W2);k=a+.2
    while k<b-.1:p.beam((k,F-1.8,.46),(k,F-1.8,1.28),.04,.04,W2,.0);k+=.22
for i in range(3):p.box((0,F-2.05-.28*i,.30-.20*i),(1.7,.30,.06),W1,None,.01)
# chimney
for z in range(15):
    for sx in(-1,1):
        for sy in(-1,1):p.box((CX/2-1.2+sx*.17+rnd.uniform(-.02,.02),.95+sy*.17+rnd.uniform(-.02,.02),3.0+z*.19),(.36,.36,.18),pick(*ST),Matrix.Rotation(rnd.uniform(-.1,.1),3,'Z'),.025,1,.012)
p.box((CX/2-1.2,.95,5.80),(.85,.85,.10),ST[1],None,.02)
done('cabin',p,2.0)
# watchtower ----------------------------------------------------------------------
p=Part();T=9.0
def leg(s,q,z):k=lambda z:2.0-.85*max(0,z)/T;return V((s*k(z),q*k(z),z))
for s in(-1,1):
    for q in(-1,1):p.beam(leg(s,q,-3)+V((s*.2,q*.2,0)),leg(s,q,T),.24,.24,W2,.02)
lv=[.4,3.2,6.0,8.8]
for a,b in zip(lv,lv[1:]):
    for (s1,q1),(s2,q2) in(((-1,-1),(1,-1)),((1,-1),(1,1)),((1,1),(-1,1)),((-1,1),(-1,-1))):
        p.beam(leg(s1,q1,a),leg(s2,q2,b),.10,.14,W3);p.beam(leg(s2,q2,a),leg(s1,q1,b),.10,.14,W3);p.beam(leg(s1,q1,b),leg(s2,q2,b),.13,.17,W2)
for y in(-1.2,-.4,.4,1.2):p.beam((-2.0,y,T-.12),(2.0,y,T-.12),.12,.18,W3)
planks(p,-2.0,2.0,-2.0,2.0,T,'y',.2)
for a,b in(((-1.95,-1.95),(1.95,-1.95)),((1.95,-1.95),(1.95,1.95)),((-1.95,1.95),(-1.95,-1.95))):
    for z in(.55,1.05):p.beam((*a,T+z),(*b,T+z),.06,.11,W2)
    for i in range(5):t=i/4;x=a[0]+(b[0]-a[0])*t;y=a[1]+(b[1]-a[1])*t;p.beam((x,y,T-.1),(x,y,T+1.08),.08,.08,W2)
for s in(-1,1):
    for q in(-1,1):p.beam((s*1.45,q*1.45,T),(s*1.45,q*1.45,T+2.75),.14,.14,W2)
for s,rot in((-1,0),(1,0)):
    for i in range(5):p.box((s*1.45,0,T+.12+i*.19),(.05,2.9,.18),pick(W1,W2),None,.006)
for i in range(5):p.box((0,-1.45,T+.12+i*.19),(2.9,.05,.18),pick(W1,W2),None,.006)
shingles(p,-2.05,2.05,(-2.05,T+2.62),(0,T+3.95),6);shingles(p,-2.05,2.05,(2.05,T+2.62),(0,T+3.95),6);p.box((0,0,T+4.02),(4.1,.24,.05),W3)
for s in(-1,1):
    for i in range(6):zz=T+2.75+i*.2;hw=2.0*(1-(i+.6)/6.4);p.box((s*1.55,0,zz),(.05,hw*2*.95,.19),pick(W1,W2,W3),None,.005)
for s in(-1,1):p.beam((s*.28,2.95,-1),(s*.28,2.02,T+.95),.07,.09,W2)
for i in range(29):z=.05+i*.33;y=2.95-.93*(z+1)/(T+1.95);p.beam((-.30,y,z),(.30,y,z),.05,.05,W4,.0)
done('tower',p,2.0)
# ruins ------------------------------------------------------------------------------
def block(p,c,s,j=.03,rot=0):p.box(c,s,pick(*ST),Matrix.Rotation(rot+rnd.uniform(-.03,.03),3,'Z')@Matrix.Rotation(rnd.uniform(-.02,.02),3,'X'),.045,1,j)
p=Part()
def pillar(p,x,y,z1,w=1.05,d=1.0):
    z=-3.0
    while z<z1:
        h=rnd.uniform(.38,.62)
        if rnd.random()<.5:block(p,(x,y,z+h/2),(w,d,h*.97))
        else:
            f=rnd.uniform(.35,.65);block(p,(x-w/2+w*f/2,y,z+h/2),(w*f*.98,d,h*.97));block(p,(x+w/2-w*(1-f)/2,y,z+h/2),(w*(1-f)*.98,d,h*.97))
        z+=h
    return z
R=1.75
for s in(-1,1):pillar(p,s*(R+.5),0,2.7);block(p,(s*(R+.5),0,3.05),(1.3,1.2,.26))
nv=11
for i in range(nv):
    a=math.pi*(i+.5)/nv;c=V((math.cos(a)*(R+.42),0,3.2+math.sin(a)*(R+.42)));rot=Matrix.Rotation(-(a-math.pi/2),3,'Y');p.box(c,((R+.42)*math.pi/nv*.98*1.08,.95,.82+(.18 if i==nv//2 else 0)),pick(*ST),rot,.04,1,.02)
z=3.2
for k in range(6):
    zc=z+k*.5+.25;inner=math.sqrt(max(0,(R+.86)**2-(zc-3.2)**2)) if zc-3.2<R+.86 else 0
    for s in(-1,1):
        x=inner; lim=(3.4 if k<3 else 2.6 if k<4 else 1.4)+(-.5 if s>0 and k>2 else 0)
        while x<lim:
            w=min(rnd.uniform(.5,.9),lim-x+.2);block(p,(s*(x+w/2),0,zc),(w*.97,.85,.485));x+=w
    if k>=5:
        break
for s,L in((-1,5),(1,3)):
    for c in range(L):
        ht=(L-c)*.55+.2;z=-2.2
        while z<ht:block(p,(s*(3.3+c*.95),0+rnd.uniform(-.03,.03),z+.24),(.94,.8,.47));z+=.48
for i in range(12):a=rnd.random()*6.28;r=rnd.uniform(1.5,5);p.box((math.cos(a)*r,math.sin(a)*r*.7+1.2,rnd.uniform(-.1,.15)),(rnd.uniform(.4,.9),rnd.uniform(.4,.7),rnd.uniform(.3,.5)),pick(*ST),Matrix.Rotation(rnd.random()*3,3,'Z')@Matrix.Rotation(rnd.uniform(-.5,.5),3,'X'),.05,1,.04)
done('ruins',p,1.8)
p=Part()
for i in range(6):a=i/6*6.283;x,y=math.cos(a)*5,math.sin(a)*5;h=[4.6,2.2,3.6,1.2,4.2,3.0][i];p.lathe([(.62,-3),(.62,.2),(.46,.3),(.44,h*.5),(.40,h),(.0,h+.12)],pick(*ST),12,(x,y,0));(h>3.5) and block(p,(x,y,h+.2),(1.1,1.1,.35))
p.beam((5,0,4.9),(2.5,4.33,4.0),.6,.5,ST[1],.05) if False else None
p.tube([(-1,-1.5,.25),(1.9,-.2,.35)],.42,ST[0],12);p.lathe([(1.6,-3),(1.6,.15),(1.3,.15),(1.3,.45),(0,.45)],ST[1],16)
done('columns',p,1.5)
# props -------------------------------------------------------------------------------
p=Part();p.lathe([(0,-1.0,RED),(.42,-.95,RED),(.92,-.45,RED),(.98,-.1,RED),(.96,.22,RED),(.80,.38,RED),(.50,.42,WHT),(.40,.95,RED),(.345,1.40,WHT),(.29,1.90,RED),(.235,2.38,WHT),(.21,2.60,BLK),(.24,2.62,BLK),(.24,2.70,BLK),(.10,2.72,LAMP),(.115,2.80,LAMP),(.10,3.0,LAMP),(.05,3.07,BLK),(.02,3.12,BLK),(.012,3.45,BLK),(0,3.46,BLK)],RED,20)
for k in range(4):a=k*math.pi/2;p.tube([(math.cos(a)*.8,math.sin(a)*.8,.36),(math.cos(a)*.74,math.sin(a)*.74,.62),(math.cos(a)*.45,math.sin(a)*.45,.62)],.025,IRON,6);p.beam((math.cos(a)*.20,math.sin(a)*.20,2.62),(math.cos(a)*.13,math.sin(a)*.13,3.1),.02,.02,BLK,0)
done('buoy',p,.8,40)
def crate(p,c=(0,0,0),s=.9):
    c=V(c);h=s/2;p.box(c,(s*.92,s*.92,s*.92),W3)
    for ax in range(3):
        for sg in(-1,1):
            M=[Matrix.Rotation(math.pi/2,3,'Y'),Matrix.Rotation(-math.pi/2,3,'X'),Matrix.Identity(3)][ax]
            for i in range(5):p.box(c+M@V((-s*.36+i*s*.18,0,sg*s*.465)),(s*.172,s*.88,s*.03),pick(W1,W4,W2),M,.004)
            if ax<2:
                for q in(-1,1):p.box(c+M@V((q*s*.44,0,sg*s*.495)),(s*.12,s,s*.035),W2,M,.006);p.box(c+M@V((0,q*s*.44,sg*s*.495)),(s*.78,s*.12,s*.035),W2,M,.006)
                a=c+M@V((-s*.38,-s*.38,sg*s*.492));b=c+M@V((s*.38,s*.38,sg*s*.492));n=M@V((0,0,1));d=(b-a).normalized();rot=Matrix((d,n.cross(d),n)).transposed();p.box((a+b)/2,((b-a).length,s*.11,s*.03),W2,rot,.005)
p=Part();crate(p);done('crate',p,.4)
def barrel(p,c=(0,0,0),mat=(W1,W2)):
    c=V(c);n=14
    for k in range(n):
        a0=k/n*6.283;a1=(k+.94)/n*6.283;m=mat[k%2];vs=[];zs=[-.55,-.3,0,.3,.55];rs=[.31,.375,.395,.375,.31]
        for z,r in zip(zs,rs):vs+=[c+V((math.cos(a0)*r,math.sin(a0)*r,z)),c+V((math.cos(a1)*r,math.sin(a1)*r,z))]
        p.add(vs,[[i*2,i*2+1,i*2+3,i*2+2] for i in range(4)],m,[[(k*.13,zs[i]*.8),(k*.13+.11,zs[i]*.8),(k*.13+.11,zs[i+1]*.8),(k*.13,zs[i+1]*.8)] for i in range(4)])
    for z,r in((-.44,.352),(-.22,.392),(.22,.392),(.44,.352)):p.lathe([(r-.01,z-.03),(r+.008,z-.03),(r+.008,z+.03),(r-.01,z+.03)],RUST,20,c)
    for s in(-1,1):p.lathe([(.315,s*.55),(.295,s*.55),(.29,s*.50),(0,s*.50)][::s],W3,14,c)
p=Part();barrel(p);done('barrel',p,.4,40)
p=Part();post(p,0,0,-.8,2.5,.085,W2)
for z,s,r in((2.05,1,.04),(1.62,-1,-.05)):
    vs=[(-.62,.42),(.55,.42),(.82,.0),(.55,-.0-.42*0),(-.62,-.0)];w=.40;pts=[(-.62*s,-w/2),(.55*s,-w/2),(.80*s,0),(.55*s,w/2),(-.62*s,w/2)];pts=pts if s>0 else pts[::-1];R=Matrix.Rotation(r,3,'Y');vv=[R@V((x,-.10,q))+V((0,0,z)) for x,q in pts]+[R@V((x,-.15,q))+V((0,0,z)) for x,q in pts]
    p.add(vv,[[4,3,2,1,0],[5,6,7,8,9]]+[[i,(i+1)%5,5+(i+1)%5,5+i] for i in range(5)],W4,[[(v[2]*.6,v[0]*.7) for v in [vv[k] for k in f]] for f in([[4,3,2,1,0],[5,6,7,8,9]]+[[i,(i+1)%5,5+(i+1)%5,5+i] for i in range(5)])])
    for k in range(5):p.box(R@V((-.40*s+k*.17*s,-.158,.0))+V((0,0,z)),(.095,.008,[.16,.12,.18,.10,.14][k]),CHAR,R)
done('sign',p,.6)
# tent
p=Part();TL,TW,TH=3.0,2.5,1.75
def cloth(a,b,c,d,sp,nx=8,ny=8,sag=.10):
    a,b,c,d=map(V,(a,b,c,d));n=(b-a).cross(d-a).normalized();vs=[];fs=[];uv=[]
    for j in range(ny+1):
        for i in range(nx+1):
            u,v=i/nx,j/ny;q=(a*(1-u)+b*u)*(1-v)+(d*(1-u)+c*u)*v;vs.append(q-n*sag*math.sin(u*math.pi)*math.sin(v*math.pi)+n*.018*math.sin(u*17+v*5)*math.sin(v*math.pi))
    for j in range(ny):
        for i in range(nx):k=j*(nx+1)+i;fs.append([k,k+1,k+nx+2,k+nx+1]);uv.append([(i/nx*2,j/ny*2),((i+1)/nx*2,j/ny*2),((i+1)/nx*2,(j+1)/ny*2),(i/nx*2,(j+1)/ny*2)])
    p.add(vs,fs,sp,uv);p.add([v-n*.012 for v in vs],[f[::-1] for f in fs],TENTD,uv)
for s in(-1,1):
    A=[(s*TW/2,-TL/2,0),(s*TW/2,TL/2,0),(0,TL/2-.1,TH),(0,-TL/2+.1,TH)];cloth(*(A if s>0 else [A[1],A[0],A[3],A[2]]),TENT)
cloth((TW/2,TL/2,0),(-TW/2,TL/2,0),(0,TL/2-.1,TH),(0,TL/2-.1,TH),TENT,6,6,.04)
for s in(-1,1):A=[(s*TW/2,-TL/2,0),(s*.62,-TL/2-.10,0),(s*.10,-TL/2+.08,TH-.10),(0,-TL/2+.1,TH)];cloth(*(A if s<0 else [A[1],A[0],A[3],A[2]]),TENT,5,6,.03)
p.box((0,0,.02),(TW-.1,TL-.1,.03),TENTD);p.soft((-.45,.1,.12),(.65,1.9,.20),LINEN,None,2,.4)
for y in(-TL/2+.08,TL/2-.08):p.tube([(0,y,0),(0,y,TH+.10)],.025,W2,6)
for s in(-1,1):
    for y in(-TL/2,TL/2):p.tube([(0,y*.95,TH+.04),(s*1.9,y*1.35,.0)],.010,ROPE,4);p.beam((s*1.86,y*1.33,-.1),(s*1.98,y*1.38,.12),.03,.03,W2)
done('tent',p,1.,50)
# campfire
p=Part()
for i in range(12):a=i/12*6.283;p.soft((math.cos(a)*.62,math.sin(a)*.62,.10),(rnd.uniform(.28,.38),rnd.uniform(.24,.32),rnd.uniform(.22,.32)),pick(*ST),Matrix.Rotation(rnd.random()*3,3,'Z'),2,.5)
for i in range(7):a=i/7*6.283+.2;p.tube([(math.cos(a)*.44,math.sin(a)*.44,.05),(math.cos(a+2.9)*.10,math.sin(a+2.9)*.10,.48)],[.065,.05],CHAR if i%2 else W3,7,True,1,.2)
p.lathe([(.46,.03),(.25,.07),(0,.08)],EMB,12)
for a in(0,2.1,4.2):p.tube([(math.cos(a)*1.9-.7*math.sin(a),math.sin(a)*1.9+.7*math.cos(a),.18),(math.cos(a)*1.9+.7*math.sin(a),math.sin(a)*1.9-.7*math.cos(a),.18)],.19,W2,9)
done('campfire',p,.5,45)
# jump ramp: a half sunk boat slip (rises toward +Y)
p=Part();RL,RW,RH=13.,5.2,2.7
prof=lambda t:-.75+(RH+.75)*(t**1.25);n=11
for s in(-1,-.34,.34,1):
    for i in range(n):a,b=i/n,(i+1)/n;p.beam((s*(RW/2-.2),-RL/2+a*RL,prof(a)-.14),(s*(RW/2-.2),-RL/2+b*RL+.05,prof(b)-.14),.14,.18,W3)
nb=46
for i in range(nb):
    if i in(7,23): continue
    t=(i+.5)/nb;sl=math.atan2(prof(t+.01)-prof(t-.01),.02*RL);p.box((rnd.uniform(-.05,.05),-RL/2+t*RL,prof(t)-.02),(RW+rnd.uniform(-.1,.1),RL/nb*1.0-.015,.055),WET if t<.42 else pick(W1,W2,W4),Matrix.Rotation(sl+rnd.uniform(-.01,.01),3,'X'),.008)
for t in(.35,.6,.82,.98):
    for s in(-1,1):post(p,s*(RW/2-.05),-RL/2+t*RL,-4.5,prof(t)+.02,.14);
    p.beam((-RW/2-.1,-RL/2+t*RL,prof(t)-.30),(RW/2+.1,-RL/2+t*RL,prof(t)-.30),.16,.18,W3)
    if t>.5:p.beam((-RW/2,-RL/2+t*RL,-.6),(RW/2,-RL/2+t*RL,prof(t)-.4),.10,.12,W3)
for s in(-1,1):
    p.tube([(s*(RW/2+.05),RL/2-.1,prof(1)-.2),(s*(RW/2+.05),RL/2-.1,prof(1)+1.6)],.05,W2,7)
    vs=[V((s*(RW/2+.05),RL/2-.1,prof(1)+1.55)),V((s*(RW/2+.05),RL/2-.1,prof(1)+1.05)),V((s*(RW/2+.95),RL/2-.05,prof(1)+1.32))];p.add(vs,[[0,1,2],[2,1,0]],RED)
    for t in(.55,.7,.85):p.box((s*(RW/2-.12),-RL/2+t*RL,prof(t)+.05),(.22,1.0,.03),RED if t!=.7 else WHT,Matrix.Rotation(math.atan2(prof(t+.01)-prof(t-.01),.02*RL),3,'X'))
done('ramp',p,1.5)
# fuel can
p=Part();p.soft((0,0,.30),(.42,.24,.52),RED,None,2,.2);p.box((0,0,.62),(.26,.05,.04),RED,None,.01);
for x in(-.12,.12):p.box((x,0,.58),(.04,.05,.07),RED)
p.tube([(.15,0,.53),(.21,0,.64)],.035,BLK,8);p.beam((-.12,-.125,.15),(.12,-.125,.42),.03,.01,YEL);p.beam((.12,-.125,.15),(-.12,-.125,.42),.03,.01,YEL);done('fuel',p,.3,45)
if __name__=='__main__':write('props');bpy.ops.wm.save_as_mainfile(filepath=OUT+'/floda_props.blend')
