from playwright.sync_api import sync_playwright
from PIL import Image
import io, os
frames=[]
def grab(page, ms):
    img=Image.open(io.BytesIO(page.locator("#stage").screenshot())).convert("RGB")
    frames.append((img,ms))
with sync_playwright() as p:
    b=p.chromium.launch(executable_path="/usr/bin/google-chrome",args=["--no-sandbox"])
    pg=b.new_page(viewport={"width":1000,"height":710})
    pg.goto("file:///tmp/gif.html")
    st=lambda **k: pg.evaluate("s=>setState(s)",k)
    n=pg.evaluate("D.issues.length")
    st(mode="without",hover=False,rows=0); grab(pg,800)
    st(mode="without",hover=True,rows=0);  grab(pg,1500)
    st(mode="without",hover=True,rows=0,spot=True); grab(pg,4800)
    st(mode="with",hover=False,rows=0);    grab(pg,1000)
    for _ in range(3):
        st(mode="with",hover=True,rows=n,pulse=0); grab(pg,1500)
        st(mode="with",hover=True,rows=n,pulse=1); grab(pg,900)
    b.close()
os.makedirs("/tmp/gifframes",exist_ok=True)
for f in os.listdir("/tmp/gifframes"): os.remove("/tmp/gifframes/"+f)
for i,(c,ms) in enumerate(frames): c.save(f"/tmp/gifframes/f{i:02d}.png")
pal=[c.quantize(colors=160,method=Image.Quantize.MEDIANCUT,dither=Image.Dither.NONE) for c,_ in frames]
pal[0].save("/tmp/typetangle-demo.gif",save_all=True,append_images=pal[1:],duration=[ms for _,ms in frames],loop=0,optimize=True,disposal=1)
print(len(frames),"frames",os.path.getsize("/tmp/typetangle-demo.gif")//1024,"KB",frames[0][0].size)
