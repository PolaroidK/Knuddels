from PIL import Image, ImageDraw, ImageFont
import math, os, sys
U=os.environ.get('CARD_DECK_TEMPLATE_DIR',r'C:\\Users\\alexk\\Desktop\\Vorlagen')+os.sep
SS=2; W,H=500*SS,700*SS
RED=(205,32,48,255); BLK=(28,28,36,255)
FB='/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf'
def F(s): return ImageFont.truetype(FB,int(s))
def load(p):
    im=Image.open(p).convert('RGBA'); bb=im.getchannel('A').point(lambda v:255 if v>40 else 0).getbbox(); return im.crop(bb)
blue=load(U+'1791150750962_knuddels-figur-blau.png'); yellow=load(U+'1791150750962_knuddels-figur-gelb.png')
pink=load(U+'1791150750963_knuddels-figur-pink-schleife.png'); james=load(U+'knuddels-portrait-james.png')
rose_r=load(U+'knuddels-rose.png'); rose_b=load(U+'knuddels-rose-schwarz.png')
def fit(im,w=None,h=None):
    r=im.width/im.height
    if w is not None and (h is None or w/r<=h): return im.resize((int(w),int(w/r)),Image.LANCZOS)
    return im.resize((int(h*r),int(h)),Image.LANCZOS)
def glyph(suit,s,color):
    s=int(s); t=Image.new('RGBA',(s,s),(0,0,0,0)); d=ImageDraw.Draw(t)
    def heart(flip):
        k=s/(38 if flip else 34); pts=[]
        for i in range(240):
            a=2*math.pi*i/240; x=16*math.sin(a)**3
            y=-(13*math.cos(a)-5*math.cos(2*a)-2*math.cos(3*a)-math.cos(4*a))
            if flip: pts.append((s/2+x*k, s*0.43-(y-2.5)*k))
            else: pts.append((s/2+x*k, s/2+(y-2.5)*k))
        return pts
    if suit=='H': d.polygon(heart(False),fill=color)
    elif suit=='D': d.polygon([(s/2,s*.03),(s*.87,s/2),(s/2,s*.97),(s*.13,s/2)],fill=color)
    elif suit=='S':
        d.polygon(heart(True),fill=color); d.polygon([(s/2,s*.50),(s*.37,s*.97),(s*.63,s*.97)],fill=color)
    else:
        r=s*.215
        for cx,cy in [(s/2,s*.28),(s*.27,s*.57),(s*.73,s*.57)]: d.ellipse([cx-r,cy-r,cx+r,cy+r],fill=color)
        d.ellipse([s/2-r*.8,s*.42,s/2+r*.8,s*.42+2*r*.8],fill=color)
        d.polygon([(s/2,s*.52),(s*.37,s*.97),(s*.63,s*.97)],fill=color)
    return t
def paste_c(base,im,cx,cy):
    base.alpha_composite(im,(int(cx-im.width/2),int(cy-im.height/2)))
def faint(im,a):
    im=im.copy(); al=im.getchannel('A').point(lambda v:int(v*a/255)); im.putalpha(al); return im
def base_card():
    c=Image.new('RGBA',(W,H),(0,0,0,0)); d=ImageDraw.Draw(c)
    d.rounded_rectangle([2*SS,2*SS,W-2*SS,H-2*SS],radius=34*SS,fill=(253,252,247,255),outline=(150,150,165,255),width=3*SS)
    return c
def sc(suit): return RED if suit in 'HD' else BLK
RANKS=['A','2','3','4','5','6','7','8','9','10','J','Q','K']
DISP={'J':'B','Q':'D','K':'K','A':'A'}
def index(card,suit,label,color,vertical=None):
    tw,th=110*SS,(270 if vertical else 190)*SS; t=Image.new('RGBA',(tw,th),(0,0,0,0)); d=ImageDraw.Draw(t)
    if vertical:
        for i,ch in enumerate(vertical): d.text((tw/2,(34+i*46)*SS),ch,font=F(38*SS),fill=color,anchor='mm')
    else:
        fs=66*SS if len(label)==1 else 54*SS
        d.text((tw/2,52*SS),label,font=F(fs),fill=color,anchor='mm')
        t.alpha_composite(glyph(suit,46*SS,color),(int(tw/2-23*SS),int(96*SS)))
    card.alpha_composite(t,(4*SS,6*SS))
    card.alpha_composite(t.rotate(180),(W-4*SS-tw,H-6*SS-th))
L,C,R_=.31,.5,.69
PIPS={'2':[(C,.17,0),(C,.83,1)],'3':[(C,.17,0),(C,.5,0),(C,.83,1)],
'4':[(L,.17,0),(R_,.17,0),(L,.83,1),(R_,.83,1)],
'5':[(L,.17,0),(R_,.17,0),(C,.5,0),(L,.83,1),(R_,.83,1)],
'6':[(L,.17,0),(R_,.17,0),(L,.5,0),(R_,.5,0),(L,.83,1),(R_,.83,1)],
'7':[(L,.17,0),(R_,.17,0),(C,.335,0),(L,.5,0),(R_,.5,0),(L,.83,1),(R_,.83,1)],
'8':[(L,.17,0),(R_,.17,0),(C,.335,0),(L,.5,0),(R_,.5,0),(C,.665,1),(L,.83,1),(R_,.83,1)],
'9':[(L,.17,0),(R_,.17,0),(L,.39,0),(R_,.39,0),(C,.5,0),(L,.61,1),(R_,.61,1),(L,.83,1),(R_,.83,1)],
'10':[(L,.17,0),(R_,.17,0),(C,.28,0),(L,.39,0),(R_,.39,0),(L,.61,1),(R_,.61,1),(C,.72,1),(L,.83,1),(R_,.83,1)]}
def number_card(suit,rank):
    c=base_card(); col=sc(suit); index(c,suit,rank,col)
    g=glyph(suit,88*SS,col)
    for fx,fy,fl in PIPS[rank]:
        paste_c(c,g.rotate(180) if fl else g,fx*W,fy*H)
    return c
from acc import crown, cap
def star(d,cx,cy,r,fill):
    pts=[]
    for i in range(10):
        a=-math.pi/2+i*math.pi/5; rr=r if i%2==0 else r*.45; pts.append((cx+rr*math.cos(a),cy+rr*math.sin(a)))
    d.polygon(pts,fill=fill)
def framed(suit,fig,label,accent,acc=None,vertical=None,idxsuit=None,variant=1):
    c=base_card(); col=accent
    index(c,suit,label,col,vertical)
    fx0,fy0,fx1,fy1=.19*W,.115*H,.81*W,.885*H
    tint=(255,238,238,255) if col==RED else (236,236,246,255)
    d=ImageDraw.Draw(c); d.rounded_rectangle([fx0,fy0,fx1,fy1],radius=24*SS,fill=tint,outline=col,width=6*SS)
    d.rounded_rectangle([fx0+11*SS,fy0+11*SS,fx1-11*SS,fy1-11*SS],radius=16*SS,outline=col[:3]+(110,),width=2*SS)
    if suit: paste_c(c,faint(glyph(suit,330*SS,col),60),W/2,H/2)
    else:
        d=ImageDraw.Draw(c)
        for (x,y,r) in ([(.30,.20,16),(.70,.80,16),(.72,.23,10),(.28,.77,10)] if variant==1 else [(.70,.20,16),(.30,.80,16),(.28,.23,10),(.72,.77,10)]): star(d,x*W,y*H,r*SS,col[:3]+(150,))
    img=fit(fig,w=.60*W,h=.54*H); cy=H*.52
    paste_c(c,img,W/2,cy)
    top=cy-img.height/2
    if acc=='crown':
        cr,by=crown(int(img.width*.56)); c.alpha_composite(cr,(int(W/2-cr.width/2+img.width*.03),int(top+.10*img.height-by)))
    if acc=='cap':
        cp,by,bx=cap(int(img.width*.60)); c.alpha_composite(cp,(int(W/2-bx+img.width*.02),int(top+.12*img.height-by)))
    if suit:
        sg=glyph(suit,44*SS,col); c.alpha_composite(sg,(int(fx0+22*SS),int(fy0+22*SS)))
        c.alpha_composite(sg.rotate(180),(int(fx1-22*SS-sg.width),int(fy1-22*SS-sg.height)))
    return c
def ace(suit):
    c=base_card(); col=sc(suit); index(c,suit,'A',col)
    paste_c(c,faint(glyph(suit,360*SS,col),55),W/2,H/2)
    rose=rose_r if suit in 'HD' else rose_b
    r=fit(rose,w=540*SS).rotate(-62,expand=True,resample=Image.BICUBIC)
    r=r.crop(r.getbbox()); r=fit(r,h=.66*H)
    paste_c(c,r,W/2+8*SS,H/2+6*SS); return c
def joker(kind,variant=1):
    col=RED if kind=='R' else BLK
    return framed(None,james,'',col,vertical='JOKER',variant=variant)
def back():
    c=Image.new('RGBA',(W,H),(0,0,0,0)); d=ImageDraw.Draw(c)
    d.rounded_rectangle([2*SS,2*SS,W-2*SS,H-2*SS],radius=34*SS,fill=(253,252,247,255),outline=(150,150,165,255),width=3*SS)
    inner=Image.new('RGBA',(W,H),(0,0,0,0)); di=ImageDraw.Draw(inner)
    di.rounded_rectangle([22*SS,22*SS,W-22*SS,H-22*SS],radius=20*SS,fill=(40,30,100,255))
    step=44*SS
    for i in range(-H,W+H,step):
        di.line([(i,0),(i+H,H)],fill=(78,62,168,255),width=3*SS); di.line([(i+H,0),(i,H)],fill=(78,62,168,255),width=3*SS)
    mask=Image.new('L',(W,H),0); ImageDraw.Draw(mask).rounded_rectangle([22*SS,22*SS,W-22*SS,H-22*SS],radius=20*SS,fill=255)
    inner.putalpha(Image.composite(inner.getchannel('A'),Image.new('L',(W,H),0),mask)); c.alpha_composite(inner)
    d=ImageDraw.Draw(c); d.rounded_rectangle([34*SS,34*SS,W-34*SS,H-34*SS],radius=14*SS,outline=(255,214,80,255),width=4*SS)
    cx,cy,r=W/2,H/2,172*SS
    d.ellipse([cx-r,cy-r,cx+r,cy+r],fill=(252,246,230,255),outline=(255,214,80,255),width=8*SS)
    d.ellipse([cx-r+16*SS,cy-r+16*SS,cx+r-16*SS,cy+r-16*SS],outline=(40,30,100,255),width=3*SS)
    paste_c(c,fit(yellow,w=122*SS),cx,cy-52*SS)
    paste_c(c,fit(blue,w=112*SS),cx-62*SS,cy+54*SS)
    paste_c(c,fit(pink,w=108*SS),cx+62*SS,cy+54*SS)
    return c
def save(c,name,out):
    c.resize((500,700),Image.LANCZOS).save(os.path.join(out,name))
if __name__=='__main__':
    out=sys.argv[1]; os.makedirs(out,exist_ok=True)
    only=sys.argv[2] if len(sys.argv)>2 else None
    for s in 'HDSC':
        for rk in RANKS:
            name=f'{s}-{rk}.png'
            if only and only!='all' and name[:-4] not in only.split(','): continue
            if rk=='A': c=ace(s)
            elif rk=='J': c=framed(s,yellow,'B',sc(s),'cap')
            elif rk=='Q': c=framed(s,pink,'D',sc(s))
            elif rk=='K': c=framed(s,blue,'K',sc(s),'crown')
            else: c=number_card(s,rk)
            save(c,name,out)
    for k in 'RB':
        for n in (1,2):
            if not only or only=='all' or 'JOKER' in only: save(joker(k,n),f'JOKER-{k}{n}.png',out)
    if not only or only=='all' or 'back' in only: save(back(),'back.png',out)
