"""v0.9.103 庭院＝B「果凍群島」：釘住配色、字的對比、按鈕狀態，以及「只換顏色、版面一點都沒動」。

為什麼要這支（同 py_adventure_jelly／py_upgrades_jelly 的理由，換成庭院會壞的地方）：
  1. 紫底白字、白卡紫字、黃鈕深字、淡紫「不能按」鈕 → 用**實際畫面的像素**量對比（四個工作區的每一頁＋田地小視窗）
  2. 換色時順手動到尺寸 → 拿掉 v0.9.103 這段樣式（--jelly-garden:start…end）再量一次，每一頁每個方框要一模一樣
  3. 按鈕：主要動作＝黃、次要＝白、不能按＝淡紫不透明；分頁鈕／訪客分頁／裝飾工具「選中」要分得出來
  4. 節慶小遊戲頁（.themePage）這一版刻意不動 → 拿掉新樣式前後，那一頁每個元素的顏色都要一樣
  5. 安全區遮罩：庭院四個工作區變紫；節慶頁、設定、開始遊戲後不紫（兩條路進節慶頁：主畫面的島、從庭院分頁回來）
v0.9.102 上跑這支一定紅（背景不是紫色、找不到新樣式）；v0.9.103 綠。
"""
import base64, json, os
from pathlib import Path
from playwright.sync_api import sync_playwright
from test_paths import ARTIFACTS, GAME_ROOT, BROWSER_CHANNEL
from ui_pages import reveal

SIZES = [(320, 568), (390, 844), (844, 390), (568, 320), (640, 360), (1024, 768), (1280, 900)]
TABS = ['farm', 'kitchen', 'community', 'decorate']
PURPLE = 'rgb(104, 68, 189)'
fails = []
def check(ok, *msg):
    if not ok: fails.append(' '.join(str(m) for m in msg))

# 版面：庭院裡每個看得見的元素（畫布、svg 內部不算）的方框，依 DOM 順序；每一頁都量
BOXES = r"""()=>{const q=v=>Math.round(v*2)/2,out=[];
  for(const e of document.querySelectorAll('#garden, #garden *')){
    if(e.closest('svg')&&e.tagName.toLowerCase()!=='svg')continue;if(!e.getClientRects().length)continue;
    const r=e.getBoundingClientRect(),k=e.id?'#'+e.id:e.tagName.toLowerCase()+(e.classList[0]?'.'+e.classList[0]:'');
    // 標題換成圓體斜體：字寬差 1px 左右（自己置中、不推擠別人）→ 只比上緣與高度
    out.push(e.matches('#garden>h1')?[k,q(r.top),q(r.height)]:[k,q(r.left),q(r.top),q(r.width),q(r.height)]);}
  return out;}"""
NAV = r"""()=>[...document.querySelectorAll('#garden .folioNav')].find(n=>n.getClientRects().length)"""
FIRST_PAGE = r"""()=>{const nav=(%s)();if(!nav)return 0;let g=0;const b=nav.querySelector('button');while(!b.disabled&&g++<30)b.click();return g}""" % NAV
NEXT_PAGE = r"""()=>{const nav=(%s)();if(!nav)return false;const b=nav.querySelectorAll('button')[1];if(b.disabled)return false;b.click();return true}""" % NAV

TOGGLE = r"""on=>{
  for(const sh of document.styleSheets){let rules;try{rules=sh.cssRules}catch(e){continue}
    const idx=m=>[...rules].findIndex(r=>r.style&&r.style.getPropertyValue('--jelly-garden').trim()===m);
    if(on){if(!window.__jellyCut||window.__jellyCut.sheet!==sh)continue;window.__jellyCut.rules.forEach((t,k)=>sh.insertRule(t,window.__jellyCut.at+k));window.__jellyCut=null;return 'restored';}
    const a=idx('start'),b=idx('end');if(a<0||b<a)continue;
    const saved=[];for(let k=a;k<=b;k++)saved.push(rules[k].cssText);for(let k=b;k>=a;k--)sh.deleteRule(k);
    window.__jellyCut={sheet:sh,at:a,rules:saved};return saved.length;}
  return 0;}"""

# 節慶頁「顏色指紋」：拿掉新樣式前後要一樣（這一版刻意不動那一頁）
PAINT = r"""()=>[...document.querySelectorAll('#garden, #garden *')].filter(e=>e.getClientRects().length&&!(e.closest('svg')&&e.tagName.toLowerCase()!=='svg')).map(e=>{
  const c=getComputedStyle(e);return [e.id||e.className&&String(e.className).slice(0,30)||e.tagName,c.color,c.backgroundColor,c.backgroundImage.slice(0,80),c.borderTopColor,c.boxShadow.slice(0,80),c.opacity,c.outlineColor].join('|')})"""

# 對比：每段字記下顏色與字的方框 → 把字藏起來截圖 → 讀字後面真正的像素
TEXT_RECTS = r"""root=>{const out=[],emo=/[\p{Extended_Pictographic}\uFE0F\u200D]/u,sur=/[\uD800-\uDFFF]/;
  const w=document.createTreeWalker(document.getElementById(root||'garden'),NodeFilter.SHOW_TEXT);let n;
  while((n=w.nextNode())){const e=n.parentElement;if(!e||!n.data.trim()||e.closest('svg,canvas,option,select'))continue;if(!e.getClientRects().length)continue;
    const cs=getComputedStyle(e);if(cs.visibility==='hidden'||+cs.opacity===0)continue;
    const p=e.closest('[id]'),btn=e.closest('button');
    // 停用的翻頁箭頭（‹ ›，半透明）不量：WCAG 1.4.3 不要求「不能操作的元件」，強化頁的測試也沒量它；淡紫的「不能按」鈕照樣量
    if(btn&&btn.disabled&&btn.closest('.folioNav'))continue;
    let s=(p&&p!==e?'#'+p.id+' ':'')+(e.closest('.folioNav')?'.folioNav ':'')+(e.id?'#'+e.id:e.tagName.toLowerCase()+(e.classList[0]?'.'+e.classList[0]:''));
    if(btn&&btn.disabled)s+=':disabled';if(btn&&btn.getAttribute('aria-pressed')==='true')s+=':pressed';
    const rects=[],t=n.data;let i=0;
    while(i<t.length){while(i<t.length&&(emo.test(t[i])||sur.test(t[i])))i++;let j=i;while(j<t.length&&!emo.test(t[j])&&!sur.test(t[j]))j++;
      if(j>i&&t.slice(i,j).trim()){const rg=document.createRange();rg.setStart(n,i);rg.setEnd(n,j);for(const r of rg.getClientRects())if(r.width>2&&r.height>4&&r.bottom>0&&r.top<innerHeight&&r.right>0&&r.left<innerWidth)rects.push([r.left,r.top,r.width,r.height]);}
      i=j;}
    if(rects.length)out.push({s,color:cs.color,rects});}
  return out;}"""
HIDE = "#garden,#garden *{color:transparent!important;text-shadow:none!important;-webkit-text-stroke-color:transparent!important;}"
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

def contrast_pass(p, tag, worst, root='garden'):
    items = p.evaluate(TEXT_RECTS, root)   # 小視窗打開時只量小視窗：被它蓋住的東西量到的是小視窗的底色
    p.add_style_tag(content=HIDE)
    p.evaluate("document.querySelectorAll('style').forEach(s=>{if(s.textContent.includes('#garden,#garden *{color:transparent'))s.id='__hide'})")
    png = base64.b64encode(p.screenshot()).decode()
    p.evaluate("document.getElementById('__hide').remove()")
    for r in p.evaluate(PIXELS, [png, items]):
        if r.get('skip'): continue
        check(r['contrast'] >= 4.5, '字的對比不足', tag, r['s'], r['contrast'])
        worst[r['s']] = min(worst.get(r['s'], 99), r['contrast'])

# 狀態：新存檔（多數鈕不能按）／富有（鈕都能按、有成熟與生長中的田、通知、已有訪客）
STATES = {
  'fresh': "GARDEN=cleanGarden({});GARDEN_NOTICE=null;",
  'rich': "GARDEN=cleanGarden({seeds:50,petals:5000,pantry:[9,9,9,5,5,5],orders:[2,2,2],stamps:30,projects:2,house:2,medals:[1,2,0],guests:[0,1],"
          "plots:[{crop:0,growth:0,readyAt:Date.now()-1000},{crop:1,growth:0,readyAt:Date.now()+600000},null]});GARDEN_NOTICE={key:'gardenBuilt',args:[{key:'gardenBuild0'}]};",
}
def show(p, lang, state, tab):
    p.evaluate("([lang,js,tab])=>{gardenContextClose();applyLanguage(lang);eval(js);GARDEN_TAB='farm';setHubPage('garden');gardenOpen(tab);layoutFolios()}", [lang, STATES[state], tab])

SETTLE = "gardenWorldPaint(0)"   # 翻到有田地畫面的那一頁時，熱點位置要等下一幀（ResizeObserver）才更新 → 量之前先畫一次，不然量到上一個螢幕尺寸的舊位置
def pages(p):
    """回到第一頁，每一頁量一次版面。"""
    p.evaluate(FIRST_PAGE); p.evaluate(SETTLE); out = [p.evaluate(BOXES)]
    while p.evaluate(NEXT_PAGE): p.evaluate(SETTLE); out.append(p.evaluate(BOXES))
    return out

with sync_playwright() as pw:
    b = pw.chromium.launch(channel=BROWSER_CHANNEL)
    c = b.new_context(viewport={'width': 390, 'height': 844}, has_touch=True); c.set_offline(True)
    p = c.new_page(); errors = []; p.on('pageerror', lambda e: errors.append(str(e)))
    c.new_cdp_session(p).send('Emulation.setCPUThrottlingRate', {'rate': int(os.getenv('GOO_UI_CPU', '1'))})
    p.goto((Path(GAME_ROOT) / 'index.html').as_uri())
    p.wait_for_function("typeof BUILD!=='undefined' && document.querySelectorAll('.townPlace').length===6")
    p.locator('#navGarden').tap()
    p.wait_for_function("!document.getElementById('garden').classList.contains('hide')")
    g = lambda js: p.evaluate(js)
    style = """(sel,prop,pseudo)=>{const e=document.querySelector(sel);return e?getComputedStyle(e,pseudo||null)[prop]:'(missing)'}"""
    st = lambda sel, prop, pseudo=None: p.evaluate(f"([a,b,c])=>({style})(a,b,c)", [sel, prop, pseudo])

    # ── 1. 設計本體（富有存檔，種植頁） ──
    show(p, 'en', 'rich', 'farm')
    check('gradient' in st('#garden', 'backgroundImage') and PURPLE in st('#garden', 'backgroundImage'), '庭院背景＝紫色漸層', st('#garden', 'backgroundImage'))
    check(st('#garden>h1', 'color') == 'rgb(255, 248, 252)', '標題白字', st('#garden>h1', 'color'))
    check('rgb(128, 83, 210)' in st('#gardenActions button[aria-pressed=true]', 'backgroundImage'), '目前的工作區鈕＝葡萄紫（同底部導覽）', st('#gardenActions button[aria-pressed=true]', 'backgroundImage'))
    check(st('#gardenActions button[aria-pressed=false]', 'backgroundImage').startswith('linear-gradient(rgb(255, 255, 255)'), '其他工作區鈕＝白色果凍', st('#gardenActions button[aria-pressed=false]', 'backgroundImage'))
    check(st('#gardenActions', 'backgroundColor') != 'rgba(0, 0, 0, 0)', '分頁列要不透明（黏在頂端時底下不透出來）', st('#gardenActions', 'backgroundColor'))
    check(st('#gardenQuest', 'backgroundImage').startswith('linear-gradient(rgb(255, 255, 255)') and st('#gardenQuest', 'borderTopColor') == 'rgb(81, 41, 102)', '任務卡＝白色果凍卡＋深紫邊', st('#gardenQuest', 'backgroundImage'))
    check('rgb(255, 222, 81)' in st('#gardenQuestAction', 'backgroundImage'), '主要動作＝黃色果凍鈕', st('#gardenQuestAction', 'backgroundImage'))
    check(st('.ui', 'backgroundColor', '::before') == PURPLE and g("document.querySelector('.ui').classList.contains('jellyHub')"), '庭院的安全區遮罩變紫（.ui.jellyHub）')
    # ── 2. 按鈕狀態 ──
    show(p, 'en', 'fresh', 'kitchen')
    dis = g("(()=>{const e=[...document.querySelectorAll('#gardenLife .btn')].find(b=>b.disabled&&b.getClientRects().length);if(!e)return null;const c=getComputedStyle(e);return {bg:c.backgroundColor,img:c.backgroundImage,op:c.opacity,sh:c.boxShadow}})()")
    check(dis and dis['bg'] == 'rgb(236, 224, 250)' and dis['img'] == 'none' and dis['op'] == '1' and '0px 4px 0px' not in dis['sh'], '不能按＝淡紫、不透明、扁平（同強化頁「錢不夠」）', dis)
    sec = g("(()=>{const e=[...document.querySelectorAll('#gardenLife .btn+ .btn')].find(b=>!b.disabled&&b.getClientRects().length);return e?getComputedStyle(e).backgroundImage:null})()")
    check(sec and sec.startswith('linear-gradient(rgb(255, 255, 255)'), '次要動作＝白色果凍鈕', sec)
    show(p, 'en', 'rich', 'decorate')
    tabs = g("[...document.querySelectorAll('.gardenWishTabs button')].filter(b=>b.getClientRects().length).map(b=>[b.getAttribute('aria-pressed'),getComputedStyle(b).backgroundImage.slice(0,60),getComputedStyle(b).backgroundColor])")
    check(any(t[0] == 'true' and 'rgb(128, 83, 210)' in t[1] for t in tabs) and any(t[0] != 'true' and t[1] == 'none' for t in tabs), '訪客分頁：選中＝紫、沒選＝淡紫', tabs)
    p.evaluate(NEXT_PAGE)
    tools = g("[...document.querySelectorAll('.gardenTool')].filter(b=>b.getClientRects().length).map(b=>[b.getAttribute('aria-pressed'),getComputedStyle(b).backgroundColor,getComputedStyle(b).borderTopColor])")
    check(any(t[0] == 'true' and t[1] == 'rgb(239, 227, 255)' and t[2] == 'rgb(128, 83, 210)' for t in tools), '裝飾工具：選中要看得出來', tools)

    # ── 3. 只換顏色：7 種螢幕 × 4 語言 × 2 種存檔 × 4 個工作區 × 每一頁 ──
    combos = 0; npages = 0; shots = ARTIFACTS / 'garden-jelly'; shots.mkdir(exist_ok=True)
    # 村民每 50ms 走一步（GV.time），田地上的熱點按鈕跟著動；「拿掉樣式→重畫→再量」會跨好幾步 → 量版面時用「減少動態」讓村民停住，
    # 這樣剩下的差異才一定是樣式造成的（減少動態只停動畫，不影響版面）
    p.emulate_media(reduced_motion='reduce')
    for w, h in SIZES:
        p.set_viewport_size({'width': w, 'height': h})
        for lang in ['en', 'de', 'ru', 'ja']:
            for state in STATES:
                for tab in TABS:
                    show(p, lang, state, tab); styled = pages(p)
                    cut = p.evaluate(TOGGLE, False)
                    check(isinstance(cut, int) and cut >= 20, '找不到 v0.9.103 那段樣式（--jelly-garden 標記）', cut)
                    p.evaluate("renderGarden();layoutFolios()"); plain = pages(p)
                    p.evaluate(TOGGLE, True); p.evaluate("renderGarden();layoutFolios()")
                    combos += 1; npages += len(styled); tag = (w, h, lang, state, tab)
                    check(len(styled) == len(plain), '頁數變了', tag, len(styled), len(plain))
                    for k, (a, z) in enumerate(zip(styled, plain)):
                        if a != z:
                            diff = next(((x, y) for x, y in zip(a, z) if x != y), (len(a), len(z)))
                            check(False, '版面變了（換色不可動尺寸）', tag, '第', k + 1, '頁', str(diff)[:160])
        show(p, 'en', 'rich', 'farm'); p.screenshot(path=str(shots / f'garden-{w}x{h}.png'))

    # ── 4. 字的對比（實際像素）：每個工作區的每一頁 ──
    worst = {}
    plan = [((390, 844), lang, state, True) for lang in ['en', 'ja'] for state in STATES] + \
           [((320, 568), 'de', 'rich', True), ((844, 390), 'en', 'rich', False), ((1280, 900), 'ru', 'fresh', False)] + \
           [((740, 360), 'en', 'rich', True), ((740, 360), 'ja', 'fresh', True)]
    # ↑ 740×360（橫向小手機）：卡片內距只剩 6px，20px 圓角的深紫外框會切進第一行字（第二輪量到 1.08）→ 釘住
    for (w, h), lang, state, every in plan:
        p.set_viewport_size({'width': w, 'height': h})
        for tab in TABS:
            show(p, lang, state, tab); p.evaluate(FIRST_PAGE); k = 0
            while True:
                contrast_pass(p, (w, h, lang, state, tab, k), worst); k += 1
                if not every or not p.evaluate(NEXT_PAGE): break
    need = ['#gardenStock', 'gardenLifeIntro', ':disabled', ':pressed', 'folioNav', '#gardenWorldHint', '#gardenQuestAction', 'strong']
    for n in need: check(any(n in s for s in worst), '對比要量到', n, sorted(worst)[:60])

    # ── 5. 田地小視窗：版面不變、顏色、對比、種得下去 ──
    p.set_viewport_size({'width': 390, 'height': 844})
    def pop(js, sel):
        p.evaluate("js=>{gardenContextClose();applyLanguage('en');eval(js);GARDEN_TAB='farm';setHubPage('garden')}", js)
        reveal(p, p.locator(sel).first).tap()
        p.wait_for_function("document.getElementById('gardenContext').matches(':popover-open')")
    POPS = [('GARDEN=cleanGarden({house:2,seeds:3})', '.gardenSpot.plot[data-index="0"]'),
            ('GARDEN=cleanGarden({house:1,seeds:3,petals:900})', '.gardenSpot.house'),
            ('GARDEN=cleanGarden({house:2,seeds:3,plots:[null,{crop:1,growth:0,readyAt:Date.now()+600000},null]})', '.gardenSpot.plot[data-index="1"]')]
    for js, sel in POPS:
        pop(js, sel); styled = p.evaluate(BOXES)
        p.evaluate(TOGGLE, False); pop(js, sel); plain = p.evaluate(BOXES); p.evaluate(TOGGLE, True); pop(js, sel)
        check(styled == plain, '小視窗版面變了', sel, str(next(((x, y) for x, y in zip(styled, plain) if x != y), ''))[:160])
        check(st('#gardenContext', 'backgroundImage').startswith('linear-gradient(rgb(255, 255, 255)') and st('#gardenContext', 'borderTopColor') == 'rgb(81, 41, 102)', '小視窗＝白色果凍卡', sel)
        contrast_pass(p, ('popup', sel), worst, 'gardenContext')
    pop(*POPS[0])
    p.locator('#gardenContext .gardenCropChoice[data-crop="1"]:visible').tap()
    check(st('#gardenContext .gardenCropChoice[aria-pressed=true]', 'borderTopColor') == 'rgb(128, 83, 210)', '小視窗：選中的作物要看得出來', st('#gardenContext .gardenCropChoice[aria-pressed=true]', 'borderTopColor'))
    seeds = g('GARDEN.seeds'); p.locator('#gardenContext .gardenPlantSubmit:visible').tap()
    check(g('GARDEN.seeds') < seeds and g('GARDEN.plots[0]&&GARDEN.plots[0].crop') == 1, '小視窗按「種下」真的種得下去', seeds, g('GARDEN.seeds'), g('GARDEN.plots[0]'))

    p.emulate_media(reduced_motion='no-preference')   # 量完版面（含小視窗）才恢復動畫
    # ── 6. 節慶小遊戲頁：這一版不動（拿掉新樣式前後顏色一樣），遮罩也不紫 ──
    mask = lambda: p.evaluate("getComputedStyle(document.querySelector('.ui'),'::before').backgroundColor")
    p.evaluate("gardenContextClose()"); p.locator('#btnHome').tap()
    p.locator('.townPlace[data-place="picnic"]').tap()
    p.wait_for_function("document.getElementById('garden').classList.contains('themePage')")
    check(mask() != PURPLE and not g("document.querySelector('.ui').classList.contains('jellyHub')"), '從主畫面的島進節慶頁：遮罩不紫', mask())
    for act in [0, 1, 2]:
        p.evaluate("a=>{GF=null;GF_PICK=a;gardenOpen('play')}", act)
        a = p.evaluate(PAINT); p.evaluate(TOGGLE, False); z = p.evaluate(PAINT); p.evaluate(TOGGLE, True)
        check(a == z, '節慶頁的顏色被新樣式改到了', act, str(next(((x, y) for x, y in zip(a, z) if x != y), ''))[:200])
    p.locator('#navSettings').tap(); check(mask() == PURPLE, '設定頁遮罩紫（v0.9.104 起設定頁也是果凍群島）', mask())
    p.locator('#navGarden').tap()
    check(g('GARDEN_TAB') == 'farm' and mask() == PURPLE, '從節慶頁→設定→底部導覽回庭院：一律回到種植、遮罩紫', g('GARDEN_TAB'), mask())
    p.evaluate("GARDEN_TAB='play';setHubPage('garden')")   # 程式直接帶著節慶頁進庭院（setHubPage 裡的保險）
    check(mask() != PURPLE, 'setHubPage 帶著節慶頁進庭院：遮罩不紫', mask())
    p.locator('#btnHome').tap(); p.locator('.townPlace[data-place="house"]').tap()
    check(mask() == PURPLE, '從主畫面的小屋進庭院：遮罩紫', mask())
    for tab_id, tab in [('#gardenKitchen', 'kitchen'), ('#gardenCommunity', 'community'), ('#gardenArrange', 'decorate'), ('#gardenFarm', 'farm')]:
        p.locator(tab_id).tap()
        check(g('GARDEN_TAB') == tab and p.locator(tab_id).get_attribute('aria-pressed') == 'true' and mask() == PURPLE, '點工作區鈕要切得過去、遮罩維持紫', tab, g('GARDEN_TAB'), mask())
    p.locator('#navAdventure').tap(); p.locator('#btnPlay').tap()
    p.wait_for_function('G && G.running && G.t>0.3', timeout=60000)
    check(mask() != PURPLE, '開始遊戲後遮罩不可是紫色', mask())
    check(not errors, '頁面錯誤', errors)

    report = {'build': g('BUILD'), 'combos': combos, 'pages': npages, 'worst_contrast': worst, 'fails': len(fails)}
    (ARTIFACTS / 'garden-jelly.json').write_text(json.dumps(report, ensure_ascii=False))
    b.close()

if fails:
    for f in fails[:40]: print('❌', f)
    print(f'FAIL {len(fails)} 項（只列前 40）')
    raise SystemExit(1)
low = min((v, k) for k, v in worst.items())
print(f"PASS {report['build']}：版面 {combos} 組／{npages} 頁（螢幕×語言×存檔×工作區）拿掉新樣式前後一致；最低字對比 {low[0]}（{low[1]}）；"
      f"按鈕狀態、小視窗、節慶頁不受影響、遮罩、點擊路徑全對")
