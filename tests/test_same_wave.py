"""again_test.py : 'same wave again' end to end, live page, software GL: a real touch crossing, automatic replay, exactness, link in a second browser, exit, sound silent before touch. Clipboard is stubbed."""
import pathlib, sys, time
from playwright.sync_api import sync_playwright
here=pathlib.Path(__file__).resolve().parent.parent; U=(here/'page/dist/index.html').as_uri(); bad=0
def ok(n,c,x=''):
    global bad; bad+=not c; print('PASS' if c else 'FAIL',n,x,flush=True)
with sync_playwright() as p:
    b=p.chromium.launch(channel='chrome',headless=True,args=['--use-angle=swiftshader','--enable-unsafe-swiftshader','--mute-audio']); c=b.new_context(viewport=dict(width=200,height=430),has_touch=True); pg=c.new_page(); err=[]
    pg.add_init_script("window.CTX=0;const A=window.AudioContext;window.AudioContext=class extends A{constructor(...a){super(...a);window.CTX++}};Object.defineProperty(navigator,'share',{value:undefined});Object.defineProperty(navigator,'clipboard',{value:{writeText:async t=>{window.CLIP=t}}})")
    for q in (pg,): q.on('pageerror',lambda e:err.append(str(e)[:300])); q.on('console',lambda m:err.append(m.text[:300]) if m.type=='error' else None)
    pg.goto(U); pg.wait_for_function('window.SEA',timeout=60000); E=pg.evaluate; pg.wait_for_timeout(700); ok('no audio before the first touch',E('CTX')==0)
    E('SEA.pause=true'); s=c.new_cdp_session(pg); T=lambda k,x:s.send('Input.dispatchTouchEvent',dict(type=k,touchPoints=[] if k=='touchEnd' else [dict(x=x,y=150)])); T('touchStart',100); T('touchMove',150); T('touchMove',195); ok('audio starts with the touch',E('CTX')==1)
    # the page's own step functions, faster than real time; the finger rocks
    for i in range(26):
        T('touchMove',195 if i%2 else 5)
        if E("()=>{for(let i=0;i<54&&SEA.st.mode=='cross';i++)SEA.skip(1/60);return SEA.st.mode!='cross'}"): break
    T('touchEnd',0); live=E('SEA.ag.end'); n=E('SEA.ag.last&&SEA.ag.last.n'); ok('crossing recorded',bool(n),(live[0],n))
    E('()=>{let i=0;while(!SEA.ag.on&&i++<600)SEA.dry(1/60)}'); ok('replay starts by itself after the first crossing',E('SEA.ag.on'))
    r=E('()=>{const a=SEA.ag;let i=0;while(a.i<a.tape.n&&i++<2000)SEA.dry(1/60);return [a.i-a.tape.n,...a.lanes.map(l=>l.mode)]}'); print('   lanes at the end:',r)
    link=E('SEA.toLink(SEA.ag.last)'); x=E('''(l)=>{const a=SEA.ag,t=SEA.fromLink(l);a.on=false;SEA.enter(t);const L=a.lanes[2];let g=0;while(L.mode=='cross'&&g++<9000)SEA.dry(.004);return L.out}''',link); ok('final brain repeats the live run bit by bit, through the link',max(abs(u-v) for u,v in zip(live[1:],x[1:]))==0 and x[0]==live[0],(len(link),'characters',live[0]))
    E('SEA.pause=false'); pg.locator('#bw').click(); url=pg.locator('#url').input_value(); pg.locator('#bc').click(); pg.wait_for_timeout(200); ok('send: link shown and copied',url.endswith('?wave='+link) and E('CLIP')==url,len(url.split('?')[1]))
    p2=c.new_page(); p2.on('pageerror',lambda e:err.append('friend '+str(e)[:300])); p2.goto(url+''); p2.wait_for_function('window.SEA&&SEA.ag.on',timeout=60000); ok('friend sees the wave at once',p2.locator('#agt').inner_text()=='A friend made this wave'); f=p2.evaluate("()=>{SEA.pause=true;const L=SEA.ag.lanes[2];let g=0;while(L.mode=='cross'&&g++<9000)SEA.dry(.004);return L.out}"); ok('friend sees the same crossing',f==x); p2.close()
    pg.locator('#by').click(); pg.wait_for_function('!SEA.ag.on',timeout=20000); ok('your turn: play goes on',E("SEA.st.mode")=='cross'); ok('button stays for later',pg.locator('#ba').is_visible())
    p3=c.new_page(); w=[]; p3.on('pageerror',lambda e:w.append(str(e))); p3.goto(U+'?mute#w=zz!broken'); p3.wait_for_function('window.SEA',timeout=60000); ok('broken link: the game just starts',not p3.evaluate('SEA.ag.on') and not w,w); ok('no page error',not err,err); b.close()
print('failed:',bad); sys.exit(bad)
