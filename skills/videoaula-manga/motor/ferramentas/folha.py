import sys,glob,os
from PIL import Image,ImageDraw
fs=sorted(glob.glob(sys.argv[1]+'/*.jpeg'));ims=[Image.open(f) for f in fs];w,h=ims[0].size;n=max(1,min(len(fs),1900//w));o=Image.new('RGB',(n*w,-(-len(fs)//n)*(h+16)));d=ImageDraw.Draw(o)
for i,(f,im) in enumerate(zip(fs,ims)): o.paste(im,(i%n*w,i//n*(h+16)));d.text((i%n*w+4,i//n*(h+16)+h+2),os.path.basename(f)[:5],fill='white')
o.save(sys.argv[2],quality=88)
