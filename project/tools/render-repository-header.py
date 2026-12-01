from PIL import Image, ImageDraw, ImageFont
from pathlib import Path
root = Path(__file__).resolve().parents[2]
w,h=1600,420
im=Image.new('RGB',(w,h)); p=im.load()
for y in range(h):
 for x in range(w):
  glow=max(0,1-(((x-240)/650)**2+((y-190)/400)**2)**0.5)
  p[x,y]=(int(14+22*glow),int(20+13*glow),int(28+4*glow))
d=ImageDraw.Draw(im)
d.rounded_rectangle((36,32,1564,388),radius=28,outline=(128,99,55),width=2)
logo=Image.open(root/'project/android-radio/project/assets/logos/mischwerk-logo-freigestellt.png').convert('RGBA'); logo.thumbnail((300,300),Image.Resampling.LANCZOS); im.paste(logo,(100+(300-logo.width)//2,60+(300-logo.height)//2),logo)
bold=ImageFont.truetype(r'C:\Windows\Fonts\bahnschrift.ttf',64); small=ImageFont.truetype(r'C:\Windows\Fonts\bahnschrift.ttf',30)
d.text((460,94),'MischWerk',font=bold,fill=(251,237,207))
d.text((462,184),'Studio  ·  Musikredaktion  ·  Verwaltung',font=small,fill=(229,194,127))
d.text((462,235),'Radio  ·  Android  ·  Wear OS  ·  Web',font=small,fill=(229,194,127))
d.text((462,296),'Gemeinsam senden, gestalten und hören',font=small,fill=(198,204,206))
out=root/'project/assets'; out.mkdir(parents=True,exist_ok=True); im.save(out/'mischwerk-repository-header.png',optimize=True)
