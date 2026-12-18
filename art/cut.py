# 商品の写真（緑背景 3x2）を抜いて1品ずつ webp に。venv の python で: python cut.py
import numpy as np, os
from PIL import Image, ImageFilter
D=os.path.dirname(os.path.abspath(__file__)); OUT=D+'/../img/'
NAMES={'items_a':['onigiri','melonpan','tea','coffee','chips','noodle'],
       'items_b':['bento','ice','eggs','milk','gyoza','tissue'],
       'items_c':['sand','pudding',None,'banana','choco','umbrella']}
def key(a):
    r,g,b=a[...,0],a[...,1],a[...,2]
    k=g-np.maximum(r,b); al=1-np.clip((k-18)/(70-18),0,1)
    lim=np.maximum(r,b); g=np.where(g>lim,lim,g)
    return np.dstack([r,g,b,al*255]).clip(0,255).astype(np.uint8)
for sheet,names in NAMES.items():
    a=np.asarray(Image.open(f'{D}/raw/{sheet}.png').convert('RGB')).astype(np.float32)
    H,W=a.shape[:2]
    for i,n in enumerate(names):
        if not n: continue
        cx,cy=i%3,i//3; c=a[cy*H//2:(cy+1)*H//2, cx*W//3:(cx+1)*W//3]
        im=Image.fromarray(key(c),'RGBA')
        A=im.split()[3].filter(ImageFilter.MinFilter(3)).filter(ImageFilter.GaussianBlur(0.7)); im.putalpha(A)
        bb=im.split()[3].point(lambda v:255 if v>40 else 0).getbbox(); im=im.crop(bb)
        im.thumbnail((280,280),Image.LANCZOS)
        im.save(f'{OUT}i_{n}.webp',quality=84); print(n,im.size)
