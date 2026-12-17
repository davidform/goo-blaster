"""v0.9.101 冒險頁＝B「果凍群島」：釘住配色、字的對比，以及「只換顏色、版面一點都沒動」。

為什麼要這支：既有的版面測試（py_viewport_layout / py_no_scroll / py_stage_view…）只管
「排得下、不重疊、不捲動」，整頁換一套顏色照樣全綠——它們抓不到這次可能壞掉的東西：
  1. 字跟底色太接近（紫底白字、白卡紫字、黃鈕深字）→ 用**實際畫面的像素**量對比，不看原始碼
  2. 換色時順手動到尺寸（加粗外框、換粗體讓按鈕字折行）→ 拿掉這一段樣式再量一次，版面要一模一樣
  3. 關卡圓點的五種狀態（已通關／下一關／Boss／選中／鎖住、付費鎖）要分得出來
  4. 安全區遮罩在冒險頁跟著變紫，進到強化／庭院／設定、開始遊戲後要變回來；
     而且不可以用 .ui:has(…)：實測讓主畫面靜置時的樣式重算多一倍（v0.9.100 的寫法，這版改成切 class）
v0.9.100 上跑這支一定紅（背景不是紫色、開始鈕不是黃色）；v0.9.101 綠。
"""
import base64, json, os
from pathlib import Path
from playwright.sync_api import sync_playwright
from test_paths import ARTIFACTS, GAME_ROOT, BROWSER_CHANNEL

SIZES = [(320, 568), (390, 844), (844, 390), (568, 320), (640, 360), (1024, 768), (1280, 900)]
PURPLE = 'rgb(104, 68, 189)'
fails = []
def check(ok, *msg):
    if not ok: fails.append(' '.join(str(m) for m in msg))

# 版面：每個看得見的元素的方框（四捨五入到 0.5px）
BOXES = r"""()=>{
  const sels=['#menu>h1','#chapterTurns','#chapterTurns button','#galaxyWrap','#galaxyInner .gnode','#stageInfo','#stageInfo .stageView',
    '#stageInfo .st','#stageInfo .nm','#stageInfo .ds','#stageInfo .mt','#stageInfo .storyBrief','#stageInfo .storyGoal','#stageInfo summary',
    '#stageInfo .startingLoadout','#stageInfo .folioNav','#btnPlay','#diag'];
  const q=v=>Math.round(v*2)/2,out={};
  for(const s of sels)out[s]=[...document.querySelectorAll(s)].filter(e=>e.getClientRects().length).map(e=>{const r=e.getBoundingClientRect();return [q(r.left),q(r.top),q(r.width),q(r.height)]});
  const sp=document.querySelector('#chapterTurns span'),bt=[...document.querySelectorAll('#chapterTurns button')];
  if(sp){const r=sp.getBoundingClientRect(),cs=getComputedStyle(sp);
    out.label={h:q(r.height),lines:Math.round(r.height/parseFloat(cs.lineHeight||r.height)),clear:bt.every(b=>{const x=b.getBoundingClientRect();return r.right<=x.left+0.5||r.left>=x.right-0.5})};}
  return out;}"""

# 找到 v0.9.101 那一段樣式（--jelly-adv:start … end），拿掉／放回
TOGGLE = r"""on=>{
  for(const sh of document.styleSheets){let rules;try{rules=sh.cssRules}catch(e){continue}
    const idx=m=>[...rules].findIndex(r=>r.style&&r.style.getPropertyValue('--jelly-adv').trim()===m);
    if(on){if(!window.__jellyCut||window.__jellyCut.sheet!==sh)continue;window.__jellyCut.rules.forEach((t,k)=>sh.insertRule(t,window.__jellyCut.at+k));window.__jellyCut=null;return 'restored';}
    const a=idx('start'),b=idx('end');if(a<0||b<a)continue;
    const saved=[];for(let k=a;k<=b;k++)saved.push(rules[k].cssText);for(let k=b;k>=a;k--)sh.deleteRule(k);
    window.__jellyCut={sheet:sh,at:a,rules:saved};return saved.length;}
  return 0;}"""

# 對比：先記下每段字的顏色與字的方框，把字藏起來截圖，量字後面真正的底色
TEXT_SELS = ['#chapterTurns span', '#stageInfo .st', '#stageInfo .nm', '#stageInfo .ds', '#stageInfo .mt', '#storyGoalLabel',
             '#stageInfo .storyGoal', '#stageInfo summary', '#btnPlay', '#diag', '#stageInfo .folioNav span']
TEXT_RECTS = r"""sels=>sels.map(s=>{const e=document.querySelector(s);if(!e||!e.getClientRects().length)return {s,rects:[]};
  const rg=document.createRange();rg.selectNodeContents(e);
  const rects=[...rg.getClientRects()].filter(r=>r.width>2&&r.height>4&&r.bottom>0&&r.top<innerHeight).map(r=>[r.left,r.top,r.width,r.height]);
  return {s,color:getComputedStyle(e).color,rects};})"""
HIDE = ("#menu,#menu *,#menu *::marker{color:transparent!important;text-shadow:none!important;"
        "-webkit-text-stroke-color:transparent!important;}")
PIXELS = r"""async ([png,items])=>{
  const bm=await createImageBitmap(await (await fetch('data:image/png;base64,'+png)).blob());
  const cv=new OffscreenCanvas(bm.width,bm.height),x=cv.getContext('2d');x.drawImage(bm,0,0);
  const lum=(r,g,b)=>{const f=v=>{v/=255;return v<=.03928?v/12.92:((v+.055)/1.055)**2.4};return .2126*f(r)+.7152*f(g)+.0722*f(b)};
  return items.map(it=>{let lo=1,hi=0,n=0;
    for(const [l,t,w,h] of it.rects){const d=x.getImageData(Math.max(0,Math.floor(l)),Math.max(0,Math.floor(t)),Math.max(1,Math.ceil(w)),Math.max(1,Math.ceil(h))).data;
      for(let k=0;k<d.length;k+=4){const L=lum(d[k],d[k+1],d[k+2]);lo=Math.min(lo,L);hi=Math.max(hi,L);n++;}}
    const m=/rgba?\((\d+), (\d+), (\d+)/.exec(it.color||'');if(!n||!m)return {s:it.s,skip:true};
    const F=lum(+m[1],+m[2],+m[3]),cr=B=>(Math.max(F,B)+.05)/(Math.min(F,B)+.05);
    return {s:it.s,contrast:Math.round(Math.min(cr(lo),cr(hi))*100)/100};});}"""

def contrast_pass(p, tag):
    items = p.evaluate(TEXT_RECTS, TEXT_SELS)
    p.add_style_tag(content=HIDE)
    p.evaluate("document.querySelectorAll('style').forEach(s=>{if(s.textContent.includes('-webkit-text-stroke-color:transparent!important'))s.id='__hide'})")
    png = base64.b64encode(p.screenshot()).decode()
    p.evaluate("document.getElementById('__hide').remove()")
    out = p.evaluate(PIXELS, [png, items])
    for r in out:
        if r.get('skip'): continue
        # 階級色（.st 用的是 TIER_COLOR 行內顏色，這一版沒動）：記錄用，門檻 4.0；其餘一律 WCAG AA 4.5
        need = 4.0 if r['s'] == '#stageInfo .st' else 4.5
        check(r['contrast'] >= need, '字的對比不足', tag, r['s'], r['contrast'], '需要', need)
    return {r['s']: r.get('contrast') for r in out}

with sync_playwright() as pw:
    b = pw.chromium.launch(channel=BROWSER_CHANNEL)
    c = b.new_context(viewport={'width': 390, 'height': 844}, has_touch=True); c.set_offline(True)
    p = c.new_page(); errors = []; p.on('pageerror', lambda e: errors.append(str(e)))
    c.new_cdp_session(p).send('Emulation.setCPUThrottlingRate', {'rate': int(os.getenv('GOO_UI_CPU', '1'))})
    p.goto((Path(GAME_ROOT) / 'index.html').as_uri())
    p.wait_for_function("typeof BUILD!=='undefined' && document.querySelectorAll('.townPlace').length===6")
    initial = p.evaluate('JSON.stringify([PROGRESS,COINS,META,GARDEN])')
    p.locator('#navAdventure').tap()
    p.wait_for_function("document.querySelector('#btnPlay').getClientRects().length>0")

    # ── 1. 設計本體 ──
    look = p.evaluate("""()=>{const g=(sel,prop,pseudo)=>{const e=document.querySelector(sel);return e?getComputedStyle(e,pseudo||null)[prop]:'(missing)'};
        return {bg:g('#menu','backgroundImage'),goo:g('#menu>h1 .logoGoo','color'),title:document.querySelector('#menu>h1').textContent,
        play:g('#btnPlay','backgroundImage'),card:g('#stageInfo','backgroundImage'),cardEdge:g('#stageInfo','borderTopColor'),
        turn:g('#chapterTurns button','backgroundImage'),route:g('#galaxyWrap','backgroundImage'),mask:g('.ui','backgroundColor','::before')}}""")
    check('gradient' in look['bg'] and PURPLE in look['bg'], '冒險頁背景＝紫色漸層（同主畫面）', look['bg'])
    check(look['goo'] == 'rgb(255, 223, 90)', '標題 GOO 是黃色', look['goo'])
    check(look['title'] == 'GOO BLASTER', '標題文字不可變', look['title'])
    check('rgb(255, 222, 81)' in look['play'], '開始遊戲＝黃色果凍鈕（同主畫面的冒險入口）', look['play'])
    check(look['card'].startswith('linear-gradient(rgb(255, 255, 255)') and look['cardEdge'] == 'rgb(81, 41, 102)', '關卡卡片＝白色果凍卡＋深紫邊', look['card'], look['cardEdge'])
    check('rgb(255, 255, 255)' in look['turn'], '章節切換鈕＝白色藥丸', look['turn'])
    check('radial-gradient' in look['route'] and 'rgb(180, 141, 244)' in look['route'], '關卡列＝薰衣草果凍海', look['route'])
    check(look['mask'] == PURPLE, '冒險頁的安全區遮罩跟著變紫', look['mask'])

    # ── 2. 關卡圓點五種狀態：分得出來，數字／✓ 跟底色對比夠 ──
    NODE = r"""k=>{const e=document.querySelector('.gnode[data-k="'+k+'"]');if(!e)return null;const cs=getComputedStyle(e),t=e.querySelector('.gnum');
      const cols=[cs.backgroundColor,...(cs.backgroundImage.match(/rgba?\([^)]*\)/g)||[])].filter(v=>!/rgba\(0, 0, 0, 0\)/.test(v));
      const lum=s=>{const m=s.match(/[\d.]+/g).map(Number),f=v=>{v/=255;return v<=.03928?v/12.92:((v+.055)/1.055)**2.4};return .2126*f(m[0])+.7152*f(m[1])+.0722*f(m[2])};
      const F=lum(cs.color);const cr=cols.filter(v=>!/rgba\([^)]*, 0\.\d+\)/.test(v)).map(v=>{const B=lum(v);return (Math.max(F,B)+.05)/(Math.min(F,B)+.05)});
      return {cls:e.className,bg:cs.backgroundColor,img:cs.backgroundImage,txt:t?t.textContent:'',worst:cr.length?Math.min(...cr):null};}"""
    p.evaluate("PROGRESS=13;SEL_IDX=10;ROUTE_CHAPTER=null;renderStage()")
    sel, done, cur, locked = (p.evaluate(NODE, k) for k in (10, 11, 12, 13))
    check(sel and 'sel' in sel['cls'] and sel['bg'] == 'rgb(108, 62, 185)', '選中的關卡＝葡萄紫（同底部導覽的目前頁）', sel)
    check(done and 'rgb(101, 228, 211)' in done['img'], '已通關＝薄荷果凍', done)
    check(cur and 'cur' in cur['cls'] and 'rgb(255, 219, 90)' in cur['img'], '下一關＝檸檬果凍', cur)
    check(locked and 'locked' in locked['cls'] and locked['img'] == 'none' and locked['bg'].startswith('rgba(255, 255, 255, 0.'), '還沒解鎖＝半透明', locked)
    for n in (sel, done, cur):
        check(n and n['worst'] is not None and n['worst'] >= 4.5, '圓點上的數字／✓ 對比不足', n)
    check(len({sel['bg'] + sel['img'], done['img'], cur['img'], locked['bg']}) == 4, '四種狀態的外觀要互不相同')
    p.evaluate("PROGRESS=5;SEL_IDX=0;ROUTE_CHAPTER=null;renderStage()")
    boss = p.evaluate(NODE, 4)
    check(boss and 'boss' in boss['cls'] and 'rgb(255, 131, 189)' in boss['img'], 'Boss 關＝草莓果凍', boss)
    # 付費鎖只在 demo 版出現（EDITION／isLocked 都是常數）→ 另外載入一份只換 EDITION 的副本，跟 py_v0927 同一招
    src = (Path(GAME_ROOT) / 'index.html').read_text(encoding='utf-8')
    demo_dir = ARTIFACTS / 'adventure-jelly-demo'; demo_dir.mkdir(exist_ok=True)
    (demo_dir / 'index.html').write_text(src.replace("const EDITION='full';", "const EDITION='demo';", 1), encoding='utf-8')
    d = c.new_page(); d.on('pageerror', lambda e: errors.append('demo: ' + str(e)))
    d.goto((demo_dir / 'index.html').as_uri()); d.wait_for_function("typeof BUILD!=='undefined' && EDITION==='demo'")
    d.evaluate("PROGRESS=17;SEL_IDX=14;ROUTE_CHAPTER=3;setHubPage('adventure')")
    pl = d.evaluate(NODE, 16); d.close()
    check(pl and 'plock' in pl['cls'] and pl['bg'] == 'rgb(59, 33, 96)' and pl['txt'] == '🔒', '付費鎖＝深紫底金框（跟進度鎖分得開）', pl)
    p.evaluate("PROGRESS=1;SEL_IDX=0;ROUTE_CHAPTER=null;renderStage()")

    # ── 3. 只換顏色：拿掉 v0.9.101 這段樣式，版面要一模一樣（7 種螢幕 × 4 種語言 × 3 種關卡狀態） ──
    STATES = [('fresh', 'PROGRESS=1;SEL_IDX=0'), ('replay', 'PROGRESS=13;SEL_IDX=11'), ('final', 'PROGRESS=50;SEL_IDX=49')]
    combos = 0; shots = ARTIFACTS / 'adventure-jelly'; shots.mkdir(exist_ok=True)
    for w, h in SIZES:
        p.set_viewport_size({'width': w, 'height': h})
        for lang in ['en', 'de', 'ru', 'ja']:
            for name, js in STATES:
                p.evaluate("([lang,js])=>{applyLanguage(lang);setHubPage('adventure');eval(js);ROUTE_CHAPTER=null;renderStage();layoutFolios()}", [lang, js])
                styled = p.evaluate(BOXES)
                cut = p.evaluate(TOGGLE, False)
                check(isinstance(cut, int) and cut >= 20, '找不到 v0.9.101 那段樣式（--jelly-adv 標記）', cut)
                p.evaluate('renderStage();layoutFolios()'); plain = p.evaluate(BOXES)
                p.evaluate(TOGGLE, True); p.evaluate('renderStage();layoutFolios()')
                combos += 1; tag = (w, h, lang, name)
                # 標題換成圓體斜體：字寬會差 1px 左右（標題自己置中、不推擠別人）→ 只比高度與上緣
                styled['#menu>h1'] = [[x[1], x[3]] for x in styled.get('#menu>h1', [])]; plain['#menu>h1'] = [[x[1], x[3]] for x in plain.get('#menu>h1', [])]
                for k in styled:
                    if k == 'label': continue
                    check(styled[k] == plain.get(k), '版面變了（換色不可動尺寸）', tag, k, styled[k][:3], plain.get(k, [])[:3])
                lb = styled.get('label')
                check(lb and lb['clear'] and lb['h'] == plain['label']['h'], '章節名稱不可折行或碰到左右鈕', tag, lb, plain.get('label'))
        p.evaluate("applyLanguage('en');setHubPage('adventure');PROGRESS=13;SEL_IDX=11;ROUTE_CHAPTER=null;renderStage()")
        p.screenshot(path=str(shots / f'adventure-{w}x{h}.png'))

    # ── 4. 字的對比：量實際畫面（字藏起來截圖），3 種螢幕 × 2 種語言，加上 10 個章節的階級色 ──
    worst = {}
    for w, h in [(390, 844), (844, 390), (320, 568)]:
        p.set_viewport_size({'width': w, 'height': h})
        for lang in ['en', 'ja']:
            p.evaluate("lang=>{applyLanguage(lang);setHubPage('adventure');PROGRESS=13;SEL_IDX=11;ROUTE_CHAPTER=null;renderStage();layoutFolios()}", lang)
            for s, v in contrast_pass(p, (w, h, lang)).items():
                if v is not None: worst[s] = min(worst.get(s, 99), v)
    p.set_viewport_size({'width': 390, 'height': 844})
    for i in range(0, 50, 5):
        p.evaluate("i=>{applyLanguage('en');PROGRESS=50;SEL_IDX=i;ROUTE_CHAPTER=null;renderStage();layoutFolios()}", i)
        for s, v in contrast_pass(p, ('tier', i)).items():
            if v is not None: worst[s] = min(worst.get(s, 99), v)

    # ── 5. 遮罩：其他分頁變回來；主畫面仍是紫色（v0.9.100）；開始遊戲後不是紫色 ──
    mask = lambda: p.evaluate("getComputedStyle(document.querySelector('.ui'),'::before').backgroundColor")
    cls = lambda: p.evaluate("document.querySelector('.ui').classList.contains('jellyHub')")
    p.evaluate("PROGRESS=1;SEL_IDX=0;ROUTE_CHAPTER=null;setHubPage('adventure')")
    # v0.9.104 起五個分頁都是果凍群島（各頁的 py_*_jelly 自己檢查）；只剩節慶小遊戲頁沒換 → 從主畫面的野餐島進去，遮罩不可紫
    p.locator('#btnHome').tap(); p.locator('.townPlace[data-place="picnic"]').tap()
    p.wait_for_function("document.getElementById('garden').classList.contains('themePage')")
    check(mask() != PURPLE, '還沒換的節慶頁遮罩不可是紫色', mask())
    check(not cls(), '節慶頁 .ui 不可有 jellyHub')
    p.locator('#btnHome').tap(); check(mask() == PURPLE, '主畫面遮罩仍是紫色', mask())
    # v0.9.101：遮罩改用 .ui.jellyHub（:has() 讓主畫面靜置時樣式重算 80→175ms／6 秒）。不可以再退回 :has()
    hasRules = p.evaluate("""()=>{const out=[];for(const sh of document.styleSheets){let r;try{r=sh.cssRules}catch(e){continue}
        const walk=rs=>{for(const x of rs){if(x.selectorText&&/(^|,)\\s*\\.ui:has\\(/.test(x.selectorText))out.push(x.selectorText);if(x.cssRules)walk(x.cssRules)}};walk(r)}return out}""")
    check(not hasRules, '.ui 不可用 :has()（每次樣式重算都會多做一輪）', hasRules)
    check(cls(), '主畫面 .ui 要有 jellyHub')

    # ── 6. 點下去仍然做對的事：選關、換章、開始遊戲；只是看冒險頁，存檔不變 ──
    p.locator('#navAdventure').tap()
    p.evaluate("PROGRESS=13;SEL_IDX=12;ROUTE_CHAPTER=null;renderStage()")
    p.locator('.gnode[data-k="10"]').tap(); check(p.evaluate('SEL_IDX') == 10, '點圓點要選到那一關', p.evaluate('SEL_IDX'))
    before = p.locator('#chapterTurns span').text_content()
    p.locator('#chapterTurns button').first.tap(); check(p.locator('#chapterTurns span').text_content() != before, '左右鈕要能換章')
    p.evaluate("PROGRESS=1;SEL_IDX=0;ROUTE_CHAPTER=null;renderStage()")
    check(p.evaluate('JSON.stringify([PROGRESS,COINS,META,GARDEN])') == initial, '只是看冒險頁，存檔不可變')
    p.locator('#btnPlay').tap()
    p.wait_for_function('G && G.running && G.t>0.3', timeout=60000)
    check(mask() != PURPLE, '開始遊戲後遮罩不可是紫色', mask())
    check(not cls(), '開始遊戲後 .ui 不可有 jellyHub')
    check(not errors, '頁面錯誤', errors)

    report = {'build': p.evaluate('BUILD'), 'combos': combos, 'worst_contrast': worst, 'fails': len(fails)}
    (ARTIFACTS / 'adventure-jelly.json').write_text(json.dumps(report, ensure_ascii=False))
    b.close()

if fails:
    for f in fails[:40]: print('❌', f)
    print(f'FAIL {len(fails)} 項（只列前 40）')
    raise SystemExit(1)
low = min((v, k) for k, v in worst.items())
print(f"PASS {report['build']}：版面 {combos} 組（螢幕×語言×關卡狀態）拿掉新樣式前後一致；最低字對比 {low[0]}（{low[1]}）；圓點五種狀態、遮罩、點擊路徑全對")
