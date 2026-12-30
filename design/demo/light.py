"""Light through bent glass: every colour bends a little differently, and lands on the table.

Makes the pictures in web/public/light: python3 light.py <folder>, then save them as WebP.
"""
import sys, numpy as np
from PIL import Image, ImageFilter
W, H, N, K = 1200, 675, 760, 26
STOPS = np.array([[1,.22,.30],[1,.50,.16],[1,.80,.30],[.45,1,.72],[.20,.84,1],[.26,.42,1],[.62,.26,1]])
def colour(t):
    x = t*(len(STOPS)-1); i = min(int(x), len(STOPS)-2); return STOPS[i]*(1-(x-i)) + STOPS[i+1]*(x-i)
def soft(a, r): return np.asarray(Image.fromarray(a.astype(np.float32)).resize((W, H)).filter(ImageFilter.GaussianBlur(r)) if False else blur(a, r))
def blur(a, r):
    fy = np.fft.fftfreq(H)[:,None]; fx = np.fft.rfftfreq(W)[None]
    return np.fft.irfft2(np.fft.rfft2(a)*np.exp(-2*(np.pi*r)**2*(fx*fx+fy*fy)), s=(H,W))
def make(name, seed, sheets, gain):
    rng = np.random.default_rng(seed); img = np.zeros((H,W,3))
    for (cx, cy, angle, long, thick, spread, fan, bend, power) in sheets:
        u, v = np.meshgrid(np.linspace(-1,1,N*2), np.linspace(-1,1,N//2))
        u = (u+rng.uniform(-1/N,1/N,u.shape)).ravel(); v = (v+rng.uniform(-2/N,2/N,v.shape)).ravel()
        gx = np.zeros_like(u); gy = np.zeros_like(u)
        for _ in range(7):
            f = rng.uniform(1.2, 5.5); p = rng.uniform(0, 6.283); q = rng.uniform(-1.4, 1.4)
            s = np.cos(f*u + q*v + p)/f; gx += s; gy += s*rng.uniform(-.9,.9)
        weight = np.exp(-np.abs(u)**2.4*2.6)*np.exp(-np.abs(v)**3*1.5)*power
        c, s = np.cos(angle), np.sin(angle); part = np.zeros((H*W,3)); total = np.zeros(3)
        for k in range(K):
            t = (k+.5)/K; n = 1+(t-.5)*.7
            x = u*long + gx*bend*n*1.6
            y = v*thick*(1+fan*(u+1)*.5) + gy*bend*n + (t-.5)*spread*(.25+fan*(u+1)*.5)
            X = (x*c-y*s)*H*.5+W*cx; Y = (x*s+y*c)*H*.5+H*cy
            ok = (X>=0)&(X<W-1)&(Y>=0)&(Y<H-1); col = colour(t); total += col
            part += np.bincount(Y[ok].astype(int)*W+X[ok].astype(int), weights=weight[ok], minlength=W*H)[:,None]*col
        img += (part/total*K).reshape(H,W,3)
    img = np.stack([blur(img[...,i],1.6)*.7+blur(img[...,i],9)*.4+blur(img[...,i],40)*.35 for i in range(3)],-1).clip(0)
    img = 1-np.exp(-img*gain/np.percentile(img,99.2))
    g = img.mean(-1,keepdims=True); img = np.clip(g+(img-g)*1.35,0,1)
    yy, xx = np.mgrid[0:H,0:W]; e = np.clip(np.minimum.reduce([xx,W-1-xx,yy*1.4,(H-1-yy)*1.4])/150,0,1); img *= (e*e*(3-2*e))[...,None]
    Image.fromarray(np.clip(img*255+rng.normal(0,.7,(H,W,1)),0,255).astype(np.uint8)).save(f'{sys.argv[1]}/{name}.png')
#            cx  cy  angle long thick spread fan bend power
make('beam', 4, [(.5,.5,-.42,1.5,.035,.34,1.3,.05,1)], 1.6)
make('pool', 9, [(.5,.55,-.10,1.45,.05,.42,1.1,.12,1),(.42,.45,.5,.9,.02,.2,1.2,.08,.35)], 1.6)
make('fan', 21, [(.52,.46,.5,1.5,.03,.6,1.6,.06,1),(.5,.4,.62,1.2,.012,.16,1.2,.03,.3)], 1.6)
