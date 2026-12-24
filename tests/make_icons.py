from PIL import Image, ImageDraw, ImageFilter
import os
import random, sys
OUT=sys.argv[1]
S=1024
def ridge_points(pts, S):
    return [(x*S, y*S) for x,y in pts]
def make(stars=True, size=1024):
    img=Image.new('RGBA',(S,S),(0,0,0,0))
    # background gradient in rounded square
    bg=Image.new('RGBA',(S,S))
    d=ImageDraw.Draw(bg)
    top=(16,28,64); bot=(8,14,34)
    for y in range(S):
        t=y/S
        c=tuple(int(top[i]*(1-t)+bot[i]*t) for i in range(3))
        d.line([(0,y),(S,y)],fill=c+(255,))
    # glow around moon
    glow=Image.new('RGBA',(S,S),(0,0,0,0)); g=ImageDraw.Draw(glow)
    cx,cy,r=0.68*S,0.30*S,0.12*S
    g.ellipse([cx-r*2.3,cy-r*2.3,cx+r*2.3,cy+r*2.3],fill=(120,150,230,70))
    glow=glow.filter(ImageFilter.GaussianBlur(S*0.06))
    bg=Image.alpha_composite(bg,glow); d=ImageDraw.Draw(bg)
    if stars:
        rnd=random.Random(7)
        for _ in range(26):
            x=rnd.uniform(0.1,0.92)*S; y=rnd.uniform(0.08,0.5)*S
            if (x-cx)**2+(y-cy)**2 < (r*1.8)**2: continue
            rr=rnd.uniform(3,7)
            d.ellipse([x-rr,y-rr,x+rr,y+rr],fill=(220,228,255,rnd.randint(140,230)))
    # moon (crescent)
    moon=Image.new('L',(S,S),0); md=ImageDraw.Draw(moon)
    md.ellipse([cx-r,cy-r,cx+r,cy+r],fill=255)
    md.ellipse([cx-r+0.42*r,cy-r-0.18*r,cx+r+0.42*r,cy+r-0.18*r],fill=0)
    bg.paste((246,236,200,255),(0,0),moon)
    # back ridge
    back=[(0,0.62),(0.12,0.55),(0.22,0.6),(0.36,0.47),(0.47,0.56),(0.58,0.5),(0.7,0.58),(0.82,0.52),(1,0.6),(1,1),(0,1)]
    d.polygon(ridge_points(back,S),fill=(40,60,112,255))
    # front ridge
    front=[(0,0.78),(0.14,0.66),(0.24,0.72),(0.38,0.58),(0.5,0.7),(0.6,0.64),(0.74,0.76),(0.86,0.68),(1,0.74),(1,1),(0,1)]
    d.polygon(ridge_points(front,S),fill=(9,15,36,255))
    # rounded mask
    mask=Image.new('L',(S,S),0); ImageDraw.Draw(mask).rounded_rectangle([0,0,S-1,S-1],radius=int(S*0.22),fill=255)
    img.paste(bg,(0,0),mask)
    return img
big=make(True)
small=make(False)
big.resize((512,512),Image.LANCZOS).save(f'{OUT}/logo.png')
for n in (128,48):
    big.resize((n,n),Image.LANCZOS).save(f'{OUT}/icon{n}.png')
for n in (32,16):
    small.resize((n,n),Image.LANCZOS).save(f'{OUT}/icon{n}.png')
small.resize((32,32),Image.LANCZOS).save(f'{OUT}/favicon.png')
# preview sheet
sheet=Image.new('RGBA',(760,300),(230,230,230,255))
x=10
for n,im in [(256,big.resize((256,256),Image.LANCZOS)),(128,big.resize((128,128),Image.LANCZOS)),(48,Image.open(f'{OUT}/icon48.png')),(32,Image.open(f'{OUT}/icon32.png')),(16,Image.open(f'{OUT}/icon16.png'))]:
    sheet.paste(im,(x,10),im); x+=n+20
sheet.save('/tmp/icon-sheet.png')
