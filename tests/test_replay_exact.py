"""exact_test.py : 12 different crossings played in the page at uneven frame times (some won by the sea); each is run again from its link. State at the outcome (position, speed, soup) must be equal to the last bit."""
import pathlib
from playwright.sync_api import sync_playwright
here=pathlib.Path(__file__).resolve().parent.parent
with sync_playwright() as p:
    b=p.chromium.launch(channel='chrome',headless=True,args=['--use-angle=swiftshader','--enable-unsafe-swiftshader','--mute-audio']); pg=b.new_page(viewport=dict(width=96,height=54)); pg.goto((here/'page/dist/index.html').as_uri()+'?manual&mute'); pg.wait_for_function('window.SEA',timeout=90000); n=bad=0; modes=[]
    for k in range(12):
        r=pg.evaluate('''(k)=>{const S=SEA,st=S.st,a=S.ag;let r=k*7919+3,R=()=>(r=r*16807%2147483647)/2147483647;st.touched=true;S.restart(0);st.mode='cross';st.tm=0;st.wipeTo=0;st.wipe=0;st.wall=0;a.last=null;const h=[],d=k%4;let g=0;while(!a.last&&g++<6000){h.push(S.sim.dphi);const w=k%3==2?Math.sin(st.t*1.5)*.9:Math.sign((h[Math.max(0,h.length-1-d*3)]||0)+1e-4);st.wind=k%3==1?1:0;st.push+=(w-st.push)*.2;S.skip(.008+R()*.02)}
          if(!a.last)return null;const e=a.end,t=S.fromLink(S.toLink(a.last));t.x=1;S.enter(t);const L=a.lanes[2];g=0;while(L.mode=='cross'&&g++<9000)S.skip(.004);const f=L.out;a.on=false;return [e[0],f[0],Math.max(...e.slice(1).map((v,i)=>Math.abs(v-f[i+1])))]}''',k); n+=1; ok=bool(r) and r[0]==r[1] and r[2]==0; bad+=not ok; modes.append(r)
    b.close(); print(modes,'\n',n-bad,'of',n,'identical')
