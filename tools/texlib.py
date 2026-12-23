"""Tileable PBR layers for FLODA. Writes build/alb_N.png, build/nrm_N.png, foam, noise, splash."""
import numpy as np, os
from PIL import Image
from scipy import ndimage as ni
OUT=os.path.join(os.path.dirname(__file__),'..','build'); S=1024
rng=np.random.default_rng(7)
Y,X=np.mgrid[0:S,0:S].astype(np.float32)/S

def perlin(fx,fy,seed,x=X,y=Y):
    r=np.random.default_rng(seed); a=r.random((fy,fx))*2*np.pi; gx,gy=np.cos(a),np.sin(a)
    px,py=x*fx,y*fy; x0=np.floor(px).astype(int);y0=np.floor(py).astype(int); dx=px-x0;dy=py-y0
    f=lambda t:t*t*t*(t*(t*6-15)+10)
    def g(ix,iy,ax,ay): return gx[iy%fy,ix%fx]*ax+gy[iy%fy,ix%fx]*ay
    u,v=f(dx),f(dy)
    a=g(x0,y0,dx,dy)*(1-u)+g(x0+1,y0,dx-1,dy)*u; b=g(x0,y0+1,dx,dy-1)*(1-u)+g(x0+1,y0+1,dx-1,dy-1)*u
    return (a*(1-v)+b*v)*1.4
def fbm(fx,fy,seed,o=6,ridge=False,x=X,y=Y):
    s=0;a=1;t=0
    for i in range(o):
        n=perlin(fx<<i,fy<<i,seed+i*17,x,y)
        if ridge:n=1-2*np.abs(n)
        s=s+n*a;t+=a;a*=.5
    return s/t
def worley(n,seed,k=2,sx=1.,x=X,y=Y,ny=None):
    """periodic; returns k nearest distances + id of the nearest"""
    ny=ny or n; r=np.random.default_rng(seed); ox=r.random((ny,n));oy=r.random((ny,n)); idv=r.random((ny,n))
    px=(x%1)*n;py=(y%1)*ny;cx=np.floor(px).astype(int);cy=np.floor(py).astype(int)
    D=[];I=[]
    for j in(-1,0,1):
        for i in(-1,0,1):
            u=(cx+i)%n;v=(cy+j)%ny
            D.append(np.hypot((cx+i+ox[v,u]-px)*sx,cy+j+oy[v,u]-py));I.append(idv[v,u])
    D=np.stack(D);I=np.stack(I);o=np.argsort(D,0)[:k]
    return np.take_along_axis(D,o,0),np.take_along_axis(I,o[:1],0)[0]
def n01(a): return (a-a.min())/(a.max()-a.min())
def ss(a,b,x): t=np.clip((x-a)/(b-a),0,1);return t*t*(3-2*t)
def ramp(t,stops):
    p=[s[0] for s in stops]; c=np.array([s[1] for s in stops],float)
    return np.stack([np.interp(t,p,c[:,i]) for i in range(3)],-1)
def normal(h,k):
    dx=(np.roll(h,-1,1)-np.roll(h,1,1))*.5*S;dy=(np.roll(h,-1,0)-np.roll(h,1,0))*.5*S
    n=np.stack([-dx*k,-dy*k,np.ones_like(h)],-1); return n/np.linalg.norm(n,axis=-1,keepdims=True)
def cavity(h,s=6):
    return np.clip(.5+(h-ni.gaussian_filter(h,s,mode='wrap'))*6,0,1)
def save(i,alb,h,k,rough):
    c=cavity(h)[...,None]; alb=np.clip(alb*(.62+.76*c),0,1)
    Image.fromarray((alb*255).astype(np.uint8)).save(f'{OUT}/alb_{i}.png')
    n=normal(h,k); o=np.stack([n[...,0]*.5+.5,n[...,1]*.5+.5,np.clip(rough,0,1)],-1)
    Image.fromarray((o*255).astype(np.uint8)).save(f'{OUT}/nrm_{i}.png')

