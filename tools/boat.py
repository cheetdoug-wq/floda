from bl import *
reset(); L=6.6; OY=2.55   # origin sits 2.55 m ahead of the transom, z=0 = resting waterline
WHITE=spec((.86,.87,.89),.16); DARK=spec((.035,.042,.060),.20); GRAPH=spec((.10,.115,.145),.22,.35); SILV=spec((.42,.45,.50),.24,.55); RUB=spec((.02,.02,.024),.55)
DECK=spec((.74,.76,.79),.38); FLOOR=spec((.17,.18,.20),.85,0,'canvas'); BLK=spec((.022,.024,.028),.42); VIN=spec((.055,.06,.072),.55,0,'canvas'); VINL=spec((.62,.63,.65),.5); CHR=spec((.80,.82,.85),.14,1.)
GLASS=spec((.05,.07,.09),.03,0); RED=spec((.65,.03,.025),.3); GRN=spec((.02,.5,.12),.3); GLOW=spec((.10,.24,.34),.3,0,'panel',.35); COWL=spec((.018,.021,.030),.17); PIN=spec((.75,.42,.07),.3,.4)
def lerp(a,b,t):return a+(b-a)*t
def B(t): return 1.13-.15*((.42-t)/.42)**2 if t<.42 else 1.13*(max(0,1-((t-.42)/.58)**2.35))**.72
def C(t): return 1.0-.09*((.36-t)/.36)**2 if t<.36 else 1.0*(max(0,1-((t-.36)/.62)**2.0))**.92 if t<.98 else 0
def K(t): return -.40+ (0 if t<.48 else 1.02*((t-.48)/.52)**2.7)
def CZ(t): return -.12+.70*max(0,(t-.30)/.70)**2.1
def S(t): return .60+.05*math.sin(t*3.0)+.24*t**1.7
def I(t): return B(t)-.215
def Y(t): return t*L-OY
def W(t):
    c,cz,k=C(t),CZ(t),K(t); return min(I(t)-.10,c-.10,(c*(FL-k)/(cz-k)*.93) if cz>FL-.03 else 9)
FL=-.06
hull=Part(); N=46; ts=[(i/(N-1))**.92 for i in range(N)]; ts[-1]=.999
def section(t):
    b,c,k,cz,s=B(t),min(C(t),B(t)*.97),K(t),CZ(t),S(t); cz=max(cz,k+.004); h=s-cz; b=max(b,.006);c=max(c,.004)
    f1=.13+.33*t**1.2; f2=min(.76,f1+.10+.26*math.sin(min(1,t*1.05)*math.pi)**1.2); f3=.82
    def side(f): # flare: concave low, tumble at top
        return lerp(c+.035*(1-t),b,(f**.80 if t<.6 else f**lerp(.8,1.25,(t-.6)/.4)))+.030*math.sin(f*math.pi)*(1-t)
    p=[(0,k),(c*.36,lerp(k,cz,.36)),(c*.37,lerp(k,cz,.36)+.022*(1-t)),(c*.68,lerp(k,cz,.68)),(c*.69,lerp(k,cz,.68)+.022*(1-t)),(c,cz),(c+.035*(1-t),cz+.012)]
    for f in(f1*.55,f1,f1+(f2-f1)*.30,f2,(f2+f3)/2,f3,f3+.035,.93): p.append((side(f)-(.016 if f>f3 else 0),cz+h*f))
    p+=[(b-.012,s-.035),(b+.022,s-.030),(b+.026,s-.005),(b,s+.006)]
    return p
R=len(section(.2)); cols=[DARK]*6+[DARK,DARK,WHITE,SILV,WHITE,WHITE,GRAPH,WHITE,WHITE,RUB,CHR,RUB][:R-1-6]
vs=[]
for t in ts: vs+=[V((x,Y(t),z)) for x,z in section(t)]
fs=[];sp=[]
for i in range(N-1):
    for j in range(R-1): fs.append([i*R+j,(i+1)*R+j,(i+1)*R+j+1,i*R+j+1]);sp.append(cols[j])
hull.add(vs,fs,sp); hull.add([V((-v.x,v.y,v.z)) for v in vs],[f[::-1] for f in fs],sp)
# transom
tr=section(ts[0]); pts=[V((x,Y(0),z)) for x,z in tr]; n=len(pts); vv=pts+[V((-p.x,p.y,p.z)) for p in pts]
hull.add(vv,[[i,i+1,n+i+1,n+i] if i else [0,1,n+1] for i in range(n-1)],[DARK if pts[i].z<.10 else WHITE for i in range(n-1)])
# deck -----------------------------------------------------------------
T0,T1=.115,.575; FL=-.06
def crown(t,u): # u 0 edge..1 centre
    w=max(0,(t-.56)/.44); return S(t)+.006+.13*math.sin(min(1,u*1.05)*math.pi/2)*(1-w)**.55*min(1,B(t)*1.2)
dt=[T1+(1-T1)*(i/22) for i in range(23)];dt[-1]=.999; M=13
for sgn in(1,-1):
    vs=[];fs=[];sp=[]
    for t in dt:
        for j in range(M): u=j/(M-1); e=max(0,1-abs(u-.62)/.05); vs.append(V((sgn*B(t)*(1-u),Y(t),crown(t,u)-(.012*e if t<.93 else 0))))
    for i in range(len(dt)-1):
        for j in range(M-1): f=[i*M+j,(i+1)*M+j,(i+1)*M+j+1,i*M+j+1]; fs.append(f if sgn>0 else f[::-1]);sp.append(DECK if j<7 else WHITE)
    hull.add(vs,fs,sp)
    # gunwales, coaming, cockpit wall
    ct=[T0+(T1-T0)*(i/18) for i in range(19)];vs=[];fs=[];sp=[]
    rows=[(lambda t:(B(t),S(t)+.006)),(lambda t:(B(t)-.05,S(t)+.030)),(lambda t:(I(t)+.035,S(t)+.034)),(lambda t:(I(t),S(t)+.010)),(lambda t:(I(t)-.015,S(t)-.10)),(lambda t:(I(t)+.015,S(t)-.12)),(lambda t:(min(I(t),C(t)+.02)-.03,.20)),(lambda t:(W(t),FL))]
    for t in ct:
        for r in rows: x,z=r(t);vs.append(V((sgn*x,Y(t),z)))
    q=len(rows)
    for i in range(len(ct)-1):
        for j in range(q-1): f=[i*q+j,(i+1)*q+j,(i+1)*q+j+1,i*q+j+1];fs.append(f if sgn>0 else f[::-1]);sp.append([WHITE,DECK,WHITE,VINL,BLK,VIN,FLOOR][j])
    hull.add(vs,fs,sp)
    # stern quarter decks
    vs=[];fs=[]
    for i in range(5):
        t=T0*i/4
        for x,z in((B(t),S(t)+.006),(B(t)-.05,S(t)+.030),(.50,S(t)+.030),(.46,S(t)+.0),(.45,.30)): vs.append(V((sgn*x,Y(t),z)))
    for i in range(4):
        for j in range(4): f=[i*5+j,(i+1)*5+j,(i+1)*5+j+1,i*5+j+1];fs.append(f if sgn>0 else f[::-1])
    hull.add(vs,fs,WHITE)
x0=C(.3)
ft=[T0+(T1+.015-T0)*i/10 for i in range(11)]; hull.add([V((q*W(t),Y(t),FL+.001)) for t in ft for q in(-1,1)],[[i*2,i*2+1,i*2+3,i*2+2] for i in range(10)],FLOOR)
# splash well floor, rear bulkhead and sun-pad
hull.box((0,Y(.055),.29),(.93,L*.125,.03),WHITE,None,.006); hull.box((0,Y(T0)+.015,.28),(2*I(T0)+.1,.03,.68),WHITE,None,.004)
tb=T1+.012; bp=[(W(tb),FL),(min(I(tb),C(tb))-.03,.20),(I(tb),S(tb)-.10),(I(tb),S(tb)+.02)]; bp=bp+[(-x,z) for x,z in bp[::-1]]; hull.add([V((x,Y(tb),z)) for x,z in bp],[[0,1,6,7],[1,2,5,6],[2,3,4,5]],BLK)
# rear bench
def seat(cx,cy,w,back=True,h=.27):
    hull.soft((cx,cy,FL+h*.5),(w,.50,h),VINL,None,2,.22); hull.soft((cx,cy+.02,FL+h+.055),(w*.96,.54,.15),VIN,None,2,.42)
    hull.soft((cx,cy+.03,FL+h+.085),(w*.60,.42,.13),VINL,None,2,.45)
    if back:
        r=Matrix.Rotation(math.radians(12),3,'X'); hull.soft((cx,cy-.27,FL+h+.33),(w*.98,.15,.62),VIN,r,2,.42); hull.soft((cx,cy-.235,FL+h+.34),(w*.58,.13,.52),VINL,r,2,.45); hull.soft((cx,cy-.345,FL+h+.30),(w*.9,.07,.56),GRAPH,r,2,.4)
hull.soft((0,Y(.20),FL+.14),(1.70,.52,.30),VINL,None,2,.2)
for cx in(-.56,0,.56): hull.soft((cx,Y(.20)+.02,FL+.33),(.54,.52,.15),VIN,None,2,.4); hull.soft((cx,Y(.145)+.03,FL+.62),(.54,.15,.50),VIN,Matrix.Rotation(math.radians(10),3,'X'),2,.42); hull.soft((cx,Y(.145)+.062,FL+.62),(.30,.13,.40),VINL,Matrix.Rotation(math.radians(10),3,'X'),2,.45)
seat(.44,Y(.395),.56); seat(-.44,Y(.395),.56)
# dash + instruments
rd=Matrix.Rotation(math.radians(-32),3,'X')
hull.soft((0,Y(T1)+.02,.60),(1.80,.52,.24),BLK,Matrix.Rotation(math.radians(-10),3,'X'),2,.3)
hull.soft((.44,Y(T1)-.17,.635),(.66,.20,.22),GRAPH,rd,2,.35); hull.soft((-.44,Y(T1)-.15,.55),(.62,.16,.22),VIN,rd,2,.35)
for gx,r in((.30,.062),(.44,.075),(.58,.062)):
    c=V((gx,Y(T1)-.262,.690)); MM=Matrix.Rotation(math.radians(58),3,'X'); hull.lathe([(r+.012,-.02),(r+.012,.012),(r,.014),(r,.004),(0,.004)],CHR,18,c,MM); hull.lathe([(r*.96,.006),(r*.90,.007),(.0,.007)],GLOW,18,c,MM)
    hull.box(c+MM@V((.01,.012,.010)),(.006,r*1.2,.003),RED,MM@Matrix.Rotation(.7,3,'Z'))
for k in range(5): hull.box((.72+.045*(k%2),Y(T1)-.245+.004*k,.60+.03*k),(.030,.012,.018),CHR,rd,.003)
hull.box((.83,Y(.46),.44),(.06,.22,.16),BLK,None,.015); hull.beam((.80,Y(.46),.50),(.77,Y(.46)+.07,.68),.022,.022,CHR); hull.soft((.765,Y(.46)+.075,.70),(.06,.05,.09),BLK,None,2,.4)
# rails, cleats, lights, antenna
for s in(1,-1):
    P=[];ww=[.64,.68,.74,.80,.86,.92,.96]
    for t in ww: P.append(V((s*(B(t)*.86),Y(t),S(t)+.135)))
    P=[V((s*B(.61)*.87,Y(.61),S(.61)+.05))]+P+[V((s*.05,Y(.982),S(.98)+.10))]; hull.tube(P,.0135,CHR,8)
    for t in(.68,.80,.92): hull.tube([V((s*B(t)*.86,Y(t),S(t)+.02)),V((s*B(t)*.86,Y(t),S(t)+.135))],.011,CHR,6)
    for t in(.06,.52,.90): hull.tube([V((s*(B(t)-.075),Y(t)-.10,S(t)+.065)),V((s*(B(t)-.075),Y(t)-.05,S(t)+.058)),V((s*(B(t)-.075),Y(t)+.05,S(t)+.058)),V((s*(B(t)-.075),Y(t)+.10,S(t)+.065))],[.007,.012,.012,.007],CHR,6); hull.box((s*(B(t)-.075),Y(t),S(t)+.04),(.03,.07,.05),CHR)
hull.soft((.045,Y(.975),S(.97)+.045),(.07,.10,.05),GRN,None,2,.5); hull.soft((-.045,Y(.975),S(.97)+.045),(.07,.10,.05),RED,None,2,.5)
hull.tube([(-.80,Y(.10),S(.1)),(-.82,Y(.10)-.10,1.55),(-.83,Y(.10)-.16,2.25)],[.011,.006,.003],WHITE,6)
hull.tube([(.80,Y(.06),S(.06)),(.80,Y(.06),1.20)],.010,CHR,6); hull.soft((.80,Y(.06),1.23),(.06,.06,.08),spec((1,.95,.8),.3,0,'panel',.9),None,2,.5)
# swim platform + ladder
for s in(1,-1): hull.box((s*.72,Y(0)-.20,.10),(.52,.42,.05),DECK,None,.015); hull.box((s*.72,Y(0)-.20,.128),(.42,.32,.01),VIN)
for x in(-.62,-.84): hull.tube([(x,Y(0)-.06,.36),(x,Y(0)-.10,.45),(x,Y(0)-.38,.42),(x,Y(0)-.43,.20)],.012,CHR,6)
# windshield frame
def ws(a,k): # a -1..1 around, k 0 base..1 top
    t=.688-.185*abs(a)**2.3; x=a*(I(.52)+.10); z0=(crown(max(t,.576),max(0,1-abs(x)/max(B(t),.1))) if abs(a)<.86 else S(t)+.03)
    return V((x*(1-.13*k),Y(t)-.36*k,z0+.40*k*(1-.25*abs(a)**3)))
n=24; hull.tube([ws(-1+2*i/n,1) for i in range(n+1)],.016,BLK,8); hull.tube([ws(-1+2*i/n,.01) for i in range(n+1)],.017,BLK,8)
for a in(-1,-.52,-.12,.12,.52,1): hull.tube([ws(a,0),ws(a,.5),ws(a,1)],.012 if abs(a)<1 else .018,BLK,6)
glass=Part(); g=[ws(-1+2*i/n,k/3) for i in range(n+1) for k in range(4)]; glass.add(g,[[i*4+k,(i+1)*4+k,(i+1)*4+k+1,i*4+k+1] for i in range(n) for k in range(3)],GLASS)
# steering wheel (separate so it turns) ------------------------------------
wheel=Part(); WC=V((.44,Y(T1)-.37,.62)); WM=Matrix.Rotation(math.radians(62),3,'X'); circ=[WC+WM@V((.17*math.cos(i/28*6.2832),.17*math.sin(i/28*6.2832),0)) for i in range(29)]
wheel.tube(circ,.0165,VIN,8,False)
for a in(-90,30,150): r=math.radians(a); wheel.beam(WC+WM@V((.03*math.cos(r),.03*math.sin(r),-.012)),WC+WM@V((.16*math.cos(r),.16*math.sin(r),0)),.035,.010,CHR,.003)
wheel.lathe([(.0,.012),(.035,.012),(.05,-.005),(.05,-.02),(.02,-.03),(.02,-.12),(0,-.12)],BLK,14,WC,WM)
# outboard ------------------------------------------------------------------
mot=Part(); MY=Y(0)-.30; MP=(0,Y(0)-.10,.45)
def cowl(q): 
    z=q.z+.5; w=1-.20*z**2-.10*(1-z)**2; return (q.x*w*(1-.10*(q.y<0)*abs(q.y)*2),q.y*(1-.10*z)-.05*z,q.z+(.07*(q.y) if z>.5 else 0))
mot.soft((0,MY-.10,.93),(.46,.64,.66),COWL,None,3,.42,cowl); mot.soft((0,MY-.10,.665),(.475,.655,.10),GRAPH,None,3,.38); 
for s in(1,-1):
    for k in range(3): mot.box((s*.212,MY-.13-.07*k,.98+.018*k),(.012,.10,.020),PIN if k==0 else CHR,Matrix.Rotation(.35,3,'X'),.004)
mot.soft((0,MY-.40,1.02),(.24,.10,.18),BLK,None,2,.4); mot.soft((0,MY-.06,.44),(.30,.42,.46),BLK,None,2,.35,lambda q:(q.x*(.8+.4*(q.z+.5)),q.y*(.72+.5*(q.z+.5)),q.z))
mot.soft((0,MY-.05,.02),(.15,.34,.62),COWL,None,2,.45); mot.box((0,MY-.16,-.24),(.30,.52,.022),COWL,None,.008)
mot.soft((0,MY-.07,-.40),(.085,.30,.40),COWL,None,2,.45); mot.lathe([(0,-.40),(.045,-.36),(.075,-.25),(.082,-.05),(.075,.12),(.055,.20)],COWL,14,(0,MY-.02,-.53),Matrix.Rotation(math.radians(90),3,'X'))
mot.add([V((-.012,MY+.12,-.56)),V((.012,MY+.12,-.56)),V((.012,MY-.20,-.56)),V((-.012,MY-.20,-.56)),V((-.004,MY-.10,-.80)),V((.004,MY-.10,-.80)),V((.004,MY-.24,-.78)),V((-.004,MY-.24,-.78))],[[0,1,5,4],[1,2,6,5],[2,3,7,6],[3,0,4,7],[4,5,6,7]],COWL)
mot.box((0,Y(0)-.07,.42),(.26,.14,.34),GRAPH,None,.02); mot.box((0,Y(0)-.02,.55),(.34,.12,.10),GRAPH,None,.02)
prop=Part(); PP=V((0,MY-.29,-.53)); RX=Matrix.Rotation(math.radians(90),3,'X'); prop.lathe([(.055,-.06),(.055,.06),(.03,.12),(0,.13)],CHR,12,PP,RX)
for k in range(3):
    vs=[]; 
    for r,w,tw in((.045,.05,1.0),(.10,.085,.85),(.15,.095,.68),(.185,.05,.55)):
        for e in(-1,1): a=k*2.0944+e*w/r*.42; vs.append(PP+V((r*math.cos(a),e*w*math.sin(tw)*.6,r*math.sin(a))))
    prop.add(vs,[[0,1,3,2],[2,3,5,4],[4,5,7,6]],CHR); prop.add(vs,[[2,3,1,0],[4,5,3,2],[6,7,5,4]],CHR)
# water mask: hides lake water inside the hull --------------------------------
mask=Part(); mt=[i/24 for i in range(25)]; mt[-1]=.985; mv=[V((s*max(.01,B(t)-.03),Y(t)+(.02 if t==0 else 0),S(t)-.04)) for t in mt for s in(1,-1)]; mask.add(mv,[[i*2,(i+1)*2,(i+1)*2+1,i*2+1] for i in range(24)],WHITE)
O=[to_obj(hull,'hull',32),to_obj(wheel,'wheel',40),to_obj(mot,'motor',38),to_obj(prop,'prop',40),to_obj(glass,'glass',60),to_obj(mask,'mask',60)]
def rec(o): # consistent outward normals on closed upholstery is guaranteed by construction; hull shells are explicit
    return o
if __name__=='__main__':
    O[4].hide_render=True;O[5].hide_render=True;O[5].location.z=-50;bpy.context.view_layer.update(); bake_ao(O[:4],.9,64); O[5].location.z=0
    export('boat',O,pivots={1:tuple(WC),2:MP,3:tuple(PP)},ao_pow=.9); write('boat')
    bpy.ops.wm.save_as_mainfile(filepath=OUT+'/floda_boat.blend')
