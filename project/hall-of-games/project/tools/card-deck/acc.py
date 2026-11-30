from PIL import Image, ImageDraw, ImageOps
import math
K=(12,12,16,255)
def vgrad(w,h,c1,c2):
    g=Image.linear_gradient('L').resize((w,h)); return ImageOps.colorize(g,c1[:3],c2[:3]).convert('RGBA')
def gfill(t,shape,c1,c2,y0=0,y1=None):
    """fill shape (callable drawing on a mask) with vertical gradient from y0..y1"""
    m=Image.new('L',t.size,0); shape(ImageDraw.Draw(m)); y1=y1 or t.height
    gr=Image.new('RGBA',t.size); gr.paste(vgrad(t.width,max(1,y1-y0),c1,c2),(0,y0));
    if y0>0: gr.paste(vgrad(t.width,1,c1,c1).resize((t.width,y0)),(0,0))
    if y1<t.height: gr.paste(vgrad(t.width,1,c2,c2).resize((t.width,t.height-y1)),(0,y1))
    t.paste(gr,(0,0),m)
def bez(p0,p1,p2,n=40):
    return [((1-s)**2*p0[0]+2*(1-s)*s*p1[0]+s*s*p2[0],(1-s)**2*p0[1]+2*(1-s)*s*p1[1]+s*s*p2[1]) for s in [i/n for i in range(n+1)]]
def ball(d,cx,cy,r,fill,lw,hl=True):
    d.ellipse([cx-r,cy-r,cx+r,cy+r],fill=fill,outline=K,width=lw)
    if hl: d.ellipse([cx-r*.5,cy-r*.55,cx-r*.05,cy-r*.1],fill=(255,255,255,235))
def crown(wt):
    Q=3; w=wt*Q; h=int(w*.66); lw=max(4,int(w*.022)); pad=int(w*.06); top=int(h*.30)
    t=Image.new('RGBA',(w+2*pad,h+top+pad),(0,0,0,0)); d=ImageDraw.Draw(t); ox,oy=pad,top
    P=lambda x,y:(ox+x*w,oy+y*h)
    # samtrote Haube hinter den Zacken
    gfill(t,lambda m:m.ellipse([ox+.07*w,oy+.10*h,ox+.93*w,oy+.95*h],fill=255),(215,40,70),(120,10,40),oy,oy+h)
    d.ellipse([ox+.07*w,oy+.10*h,ox+.93*w,oy+.95*h],outline=K,width=lw)
    # Krone
    pts=[P(0,1),P(0,.30),P(.12,.58),P(.25,.16),P(.38,.55),P(.5,0),P(.62,.55),P(.75,.16),P(.88,.58),P(1,.30),P(1,1)]
    gfill(t,lambda m:m.polygon(pts,fill=255),(255,240,150),(236,150,20),oy,oy+h)
    d.line(pts+[pts[0]],fill=K,width=lw,joint='curve')
    # Glanzlichter auf den Zacken
    for fx,fy in [(.25,.16),(.5,0),(.75,.16)]:
        a=P(fx-.015,fy+.06); b=P(fx-.07,fy+.38); c=P(fx-.035,fy+.40)
        d.polygon([a,b,c],fill=(255,252,215,235))
    # Band
    bt=oy+.74*h
    gfill(t,lambda m:m.rectangle([ox,bt,ox+w,oy+h],fill=255),(246,172,30),(205,115,10),int(bt),oy+h)
    d.rectangle([ox,bt,ox+w,oy+h],outline=K,width=lw)
    d.line([(ox+lw,bt+lw*.9),(ox+w-lw,bt+lw*.9)],fill=(255,236,150,255),width=max(2,lw//2))
    cols=[(222,36,60),(46,130,240),(40,190,90),(46,130,240),(222,36,60)]
    for i,fx in enumerate([.10,.30,.5,.70,.90]):
        cx,cy=ox+fx*w,oy+.875*h
        d.ellipse([cx-.062*w,cy-.062*w,cx+.062*w,cy+.062*w],fill=(255,214,80,255),outline=K,width=max(3,lw//2))
        ball(d,cx,cy,.044*w,cols[i],max(3,lw//2))
    for fx in [.2,.4,.6,.8]:
        cx,cy=ox+fx*w,oy+.875*h; d.ellipse([cx-.014*w,cy-.014*w,cx+.014*w,cy+.014*w],fill=(255,244,190,255),outline=K,width=max(2,lw//3))
    # Perlen auf den Zacken
    for fx,fy,r in [(0,.30,.052),(.25,.16,.055),(.5,0,.07),(.75,.16,.055),(1,.30,.052)]:
        cx,cy=P(fx,fy); ball(d,cx,cy-r*.3,r*w,(252,250,244,255),max(3,int(lw*.8)))
    # kleines Kreuz oben
    cx,cy=P(.5,0); cy-=.07*w
    for rect in ([cx-.016*w,cy-.075*w,cx+.016*w,cy+.05*w],[cx-.05*w,cy-.04*w,cx+.05*w,cy-.01*w]):
        d.rounded_rectangle(rect,radius=3,fill=(255,214,70,255),outline=K,width=max(3,lw//2))
    d.rounded_rectangle([cx-.016*w+lw//2,cy-.075*w+lw//2,cx+.016*w-lw//2,cy+.05*w-lw//2],radius=2,fill=(255,214,70,255))
    t=t.resize((t.width//Q,t.height//Q),Image.LANCZOS)
    return t,(oy+h)//Q
def cap(wt):
    Q=3; w=wt*Q; h=int(w*.50); lw=max(4,int(w*.026)); padl=int(w*.06); padr=int(w*.42); top=int(h*.55); padb=int(w*.04)
    t=Image.new('RGBA',(w+padl+padr,h+top+padb),(0,0,0,0)); d=ImageDraw.Draw(t); ox,oy=padl,top
    # Feder (hinter der Kappe)
    S=(ox+.70*w,oy+.62*h); E=(ox+1.30*w,oy-.45*h)
    up=bez(S,(ox+1.12*w,oy+.35*h),E); lo=bez(S,(ox+.92*w,oy-.10*h),E)
    feather=up+lo[::-1]
    gfill(t,lambda m:m.polygon(feather,fill=255),(255,255,245),(250,226,120),int(oy-.45*h),int(oy+.62*h))
    d.line(feather+[feather[0]],fill=K,width=lw,joint='curve')
    mid=bez(S,(ox+1.02*w,oy+.12*h),E,30)
    d.line(mid,fill=(214,168,60,255),width=max(3,lw//2))
    for i in range(3,27,2):
        px,py=mid[i]
        d.line([(px,py),(px+.07*w,py-.035*w)],fill=(214,168,60,200),width=max(2,lw//3))
        d.line([(px,py),(px-.05*w,py+.05*w)],fill=(214,168,60,200),width=max(2,lw//3))
    # Kuppel
    dome=[ox+.06*w,oy,ox+.94*w,oy+1.45*h]
    gfill(t,lambda m:m.ellipse(dome,fill=255),(244,84,84),(168,18,36),oy,oy+h)
    d.ellipse(dome,outline=K,width=lw)
    t.paste((0,0,0,0),(0,int(oy+h),t.width,t.height))
    d=ImageDraw.Draw(t)
    for bb in ([ox+.30*w,oy+.02*h,ox+.70*w,oy+1.45*h],[ox+.50*w,oy+.02*h,ox+.50*w+2,oy+1.45*h]):
        d.arc(bb,200,340,fill=(120,10,26,255),width=max(3,lw//2))
    d.arc([ox+.13*w,oy+.10*h,ox+.87*w,oy+1.38*h],208,246,fill=(255,196,186,225),width=max(6,int(w*.04)))
    ball(d,ox+.5*w,oy+.03*h,.045*w,(255,214,70,255),max(3,lw//2))
    # Krempe
    bt=oy+.66*h
    gfill(t,lambda m:m.rounded_rectangle([ox,bt,ox+w,oy+h],radius=int(h*.2),fill=255),(206,28,46),(128,10,28),int(bt),oy+h)
    d.rounded_rectangle([ox,bt,ox+w,oy+h],radius=int(h*.2),outline=K,width=lw)
    for yy in (bt+.09*h,oy+h-.09*h):
        d.line([(ox+.05*w,yy),(ox+.95*w,yy)],fill=(255,206,70,255),width=max(3,lw//2))
    # Schnalle
    bx,by=ox+.70*w,(bt+oy+h)/2; bw,bh=.13*w,.30*h
    d.rounded_rectangle([bx-bw/2,by-bh/2,bx+bw/2,by+bh/2],radius=int(bh*.2),fill=(255,214,70,255),outline=K,width=max(3,lw//2))
    d.rounded_rectangle([bx-bw*.28,by-bh*.28,bx+bw*.28,by+bh*.28],radius=3,fill=(150,12,30,255),outline=K,width=max(2,lw//3))
    t=t.resize((t.width//Q,t.height//Q),Image.LANCZOS)
    return t,(oy+h)//Q,(ox+w/2)//Q
