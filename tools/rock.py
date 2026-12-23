from texlib import *
# 0 rock --------------------------------------------------------------
def rock():
    wx=X+.11*fbm(3,3,5,6);wy=Y+.11*fbm(3,3,9,6)
    d,cid=worley(4,3,2,x=wx,y=wy); d2,c2=worley(11,4,2,x=wx,y=wy)
    m1=ss(.35,.65,n01(fbm(4,4,33,4))); m2=ss(.45,.7,n01(fbm(5,5,34,4)))
    crack=1-(1-ss(0,.07,d[1]-d[0]))*m1; crack2=1-(1-ss(0,.08,d2[1]-d2[0]))*m2
    strata=fbm(2,12,31,6,x=wx,y=wy); rid=n01(fbm(4,4,21,9,True,x=wx,y=wy)); fine=n01(fbm(24,24,77,6))
    h=.26*cid+.10*c2+.42*rid+.12*crack+.05*crack2+.22*n01(strata)+.14*fine
    tone=n01(fbm(3,3,50,7)*.8+strata*.35+(cid-.5)*.22+(fine-.5)*.5+(rid-.5)*.6)
    a=ramp(tone,[(0,(.21,.215,.235)),(.35,(.345,.345,.355)),(.65,(.47,.46,.445)),(1,(.66,.64,.61))])
    lich=ss(.60,.78,n01(fbm(6,6,91,6)))*ss(.4,.7,n01(fbm(24,24,92,4)))
    a=a*(1-lich[...,None]*.5)+np.array([.55,.56,.44])*lich[...,None]*.5
    a*=(.62+.38*crack[...,None])*(.80+.20*crack2[...,None])
    save(0,a,h,.10,.78+.15*n01(fbm(8,8,3,4)))
rock()
