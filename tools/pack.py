"""Pack build/ into assets/*.js (base64, so the game also runs from a double-clicked index.html)."""
import base64,io,json,os,zlib
from PIL import Image
B=os.path.join(os.path.dirname(os.path.abspath(__file__)),'..','build');W=os.path.join(B,'..','assets')
def uri(im,q,**k): b=io.BytesIO();im.save(b,'WEBP',quality=q,method=6,**k);return 'data:image/webp;base64,'+base64.b64encode(b.getvalue()).decode()
def out(fn,d):
    s='window.FA=window.FA||{};\n'+''.join(f'FA[{json.dumps(k)}]={json.dumps(v)};\n' for k,v in d.items());open(f'{W}/{fn}','w').write(s);print(fn,len(s)//1024,'KB')
op=lambda n:Image.open(f'{B}/{n}.png')
out('tex-albedo.js',{f'alb{i}':uri(op(f'alb_{i}').convert('RGB'),80) for i in range(8)})
out('tex-normal.js',{f'nrm{i}':uri(op(f'nrm_{i}').convert('RGB'),78) for i in range(8)})
out('tex-misc.js',{'foliage':uri(op('foliage'),84,exact=True,alpha_quality=90),'foam':uri(op('foam').convert('RGB'),82),'noise':uri(op('noise').convert('RGB'),86),'splash':uri(op('splash').convert('RGB'),84),'canopy':uri(op('canopy').convert('RGB'),80)})
b64=lambda b:base64.b64encode(b).decode()
for n in('boat','nature','props'): out(f'models-{n}.js',{f'{n}_meta':json.load(open(f'{B}/{n}.json')),f'{n}_bin':b64(zlib.compress(open(f'{B}/{n}.bin','rb').read(),9))})
out('world.js',{'world':json.load(open(f'{B}/world.json')),'height':b64(open(f'{B}/height.z','rb').read()),'inst':b64(open(f'{B}/inst.z','rb').read())})
