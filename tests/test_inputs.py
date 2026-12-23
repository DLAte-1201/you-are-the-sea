"""Live page (not stepped), software GL, small window: mouse, keyboard, touch, wind, practice slider, numbers panel, offline."""
import pathlib
from playwright.sync_api import sync_playwright
here=pathlib.Path(__file__).resolve().parent.parent; U=(here/'page/dist/index.html').as_uri()+'?mute'
def ok(n,c,x=''): print('PASS' if c else 'FAIL',n,x)
with sync_playwright() as p:
    b=p.chromium.launch(channel='chrome',headless=True,args=['--use-angle=swiftshader','--enable-unsafe-swiftshader','--mute-audio']); c=b.new_context(viewport=dict(width=420,height=300),has_touch=True); c.set_offline(True); pg=c.new_page(); err=[]; req=[]
    pg.on('pageerror',lambda e:err.append(str(e)[:200])); pg.on('console',lambda m:err.append(m.text[:200]) if m.type=='error' else None); pg.on('request',lambda r:req.append(r.url[:60]) if not r.url.startswith(('file:','data:','blob:')) else None)
    pg.goto(U); pg.wait_for_function('window.SEA',timeout=60000); E=pg.evaluate; pg.wait_for_timeout(1500); E('SEA.st.t=2.1'); g=[]
    for _ in range(12): pg.wait_for_timeout(150); g.append(E('[SEA.st.push,SEA.st.touched]'))
    ok('ghost hand moves the sea before any touch',max(abs(x[0]) for x in g)>.3 and not any(x[1] for x in g),[round(x[0],2) for x in g])
    pg.mouse.move(200,150); pg.mouse.down(); pg.mouse.move(330,150,steps=4); pg.wait_for_timeout(500); a=E('SEA.st.push'); pg.mouse.up(); pg.wait_for_timeout(100); z=E('new Promise(r=>{const t=performance.now(),f=()=>Math.abs(SEA.st.push)<.25?r(performance.now()-t):performance.now()-t>4000?r(-1):setTimeout(f,30);f()})'); ok('mouse drag right pushes, release lets go',a>.5 and z>=0,(a,'ms to let go',z))
    pg.keyboard.down('ArrowLeft'); pg.wait_for_timeout(500); a=E('SEA.st.push'); pg.keyboard.up('ArrowLeft'); ok('arrow left',a<-.4,a); w=E('SEA.st.wind'); pg.keyboard.press('ArrowUp'); pg.keyboard.press('ArrowUp'); ok('arrow up = wind',E('SEA.st.wind')>w+.15,E('SEA.st.wind'))
    pg.wait_for_timeout(600); s=c.new_cdp_session(pg); t=lambda k,x:s.send('Input.dispatchTouchEvent',dict(type=k,touchPoints=[] if k=='touchEnd' else [dict(x=x,y=150)])); t('touchStart',200)
    for x in (170,130,90,60): t('touchMove',x)
    pg.wait_for_timeout(500); a=E('SEA.st.push'); t('touchEnd',0); ok('touch drag left',a<-.4,a)
    pg.locator('#bn').click(); ok('numbers panel opens',pg.locator('#nums.on').count()==1); pg.keyboard.press('Escape'); ok('escape closes it',pg.locator('#nums.on').count()==0)
    pg.locator('#stage').evaluate("e=>{e.value=0;e.dispatchEvent(new Event('input'))}"); pg.wait_for_function("SEA.st.mode=='fallen'",timeout=15000); ok('practice slider: untrained robot falls',True,(E('SEA.st.mode'),E('SEA.st.n'),pg.locator('#stl').inner_text()))
    ok('no network request',not req,req); ok('no page error',not err,err); ok('best not polluted by novices',E('SEA.st.best')<100,E('SEA.st.best')); b.close()
