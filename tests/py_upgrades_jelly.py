"""v0.9.102 強化頁＝B「果凍群島」：釘住配色、字的對比、購買鈕三種狀態，以及「只換顏色、版面一點都沒動」。

為什麼要這支（同 py_adventure_jelly 的理由，換成強化頁會壞的地方）：
  1. 紫底白字（糖果幣、說明）、白卡紫字、黃鈕深字、淡紫「錢不夠」鈕 → 用**實際畫面的像素**量對比
  2. 換色時順手動到尺寸 → 拿掉 v0.9.102 這段樣式（--jelly-shop:start…end）再量一次，每個方框要一模一樣
  3. 購買鈕：買得起＝黃、錢不夠＝淡紫扁平、滿級＝薄荷，三種要分得出來；點了真的買得到
  4. 安全區遮罩在強化頁變紫（.ui.jellyHub），節慶小遊戲頁、開始遊戲後不紫
v0.9.101 上跑這支一定紅（背景不是紫色、找不到新樣式）；v0.9.102 綠。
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

BOXES = r"""()=>{
  const sels=['#shop>h1','#shopCoins','#shopHint','#shopList','#shopList .mrow','#shopList .mic','#shopList .mn','#shopList .md','#shopList .mpip','#shopList .mpip i',
    '#shopList .mbuy','#shop .folioNav','#shop .folioNav button','#shop .folioNav span'];
  const q=v=>Math.round(v*2)/2,out={};
  for(const s of sels)out[s]=[...document.querySelectorAll(s)].filter(e=>e.getClientRects().length).map(e=>{const r=e.getBoundingClientRect();return [q(r.left),q(r.top),q(r.width),q(r.height)]});
  out['#shop>h1']=out['#shop>h1'].map(x=>[x[1],x[3]]);   // 標題換成圓體斜體：字寬差 1px 左右（自己置中、不推擠別人）→ 只比上緣與高度
  out.page=[...document.querySelectorAll('#shopList .mrow')].filter(e=>e.getClientRects().length).length;
  return out;}"""

TOGGLE = r"""on=>{
  for(const sh of document.styleSheets){let rules;try{rules=sh.cssRules}catch(e){continue}
    const idx=m=>[...rules].findIndex(r=>r.style&&r.style.getPropertyValue('--jelly-shop').trim()===m);
    if(on){if(!window.__jellyCut||window.__jellyCut.sheet!==sh)continue;window.__jellyCut.rules.forEach((t,k)=>sh.insertRule(t,window.__jellyCut.at+k));window.__jellyCut=null;return 'restored';}
    const a=idx('start'),b=idx('end');if(a<0||b<a)continue;
    const saved=[];for(let k=a;k<=b;k++)saved.push(rules[k].cssText);for(let k=b;k>=a;k--)sh.deleteRule(k);
    window.__jellyCut={sheet:sh,at:a,rules:saved};return saved.length;}
  return 0;}"""

# 對比：每段字記下顏色與字的方框 → 把字藏起來截圖 → 讀字後面真正的像素
TEXT_SELS = ['#shopCoins', '#shopHint', '#shopList .mn', '#shopList .md', '#shopList .mbuy', '#shop .folioNav span']
TEXT_RECTS = r"""sels=>sels.flatMap(s=>[...document.querySelectorAll(s)].filter(e=>e.getClientRects().length).map((e,k)=>{
  // 只量「字」：🍬 這類表情符號是彩色圖，藏字時照樣畫出來 → 把它們排除在量測範圍外
  const rects=[],emo=/[\p{Extended_Pictographic}\uFE0F\u200D]/u,w=document.createTreeWalker(e,NodeFilter.SHOW_TEXT);let n;
  while((n=w.nextNode())){const t=n.data;let i=0;
    while(i<t.length){while(i<t.length&&(emo.test(t[i])||/[\uD800-\uDFFF]/.test(t[i])))i++;let j=i;while(j<t.length&&!emo.test(t[j])&&!/[\uD800-\uDFFF]/.test(t[j]))j++;
      if(j>i){const rg=document.createRange();rg.setStart(n,i);rg.setEnd(n,j);for(const r of rg.getClientRects())if(r.width>2&&r.height>4&&r.bottom>0&&r.top<innerHeight)rects.push([r.left,r.top,r.width,r.height]);}
      i=j;}}
  return {s:s+(e.classList.contains('cant')?'.cant':e.classList.contains('maxed')?'.maxed':''),k,color:getComputedStyle(e).color,rects};}))"""
HIDE = "#shop,#shop *{color:transparent!important;text-shadow:none!important;-webkit-text-stroke-color:transparent!important;}"
PIXELS = r"""async ([png,items])=>{
  const bm=await createImageBitmap(await (await fetch('data:image/png;base64,'+png)).blob());
  const cv=new OffscreenCanvas(bm.width,bm.height),x=cv.getContext('2d');x.drawImage(bm,0,0);
  const lum=(r,g,b)=>{const f=v=>{v/=255;return v<=.03928?v/12.92:((v+.055)/1.055)**2.4};return .2126*f(r)+.7152*f(g)+.0722*f(b)};
  return items.map(it=>{let lo=1,hi=0,n=0;
    for(const [l,t,w,h] of it.rects){const d=x.getImageData(Math.max(0,Math.floor(l)),Math.max(0,Math.floor(t)),Math.max(1,Math.ceil(w)),Math.max(1,Math.ceil(h))).data;
      for(let k=0;k<d.length;k+=4){
        const L=lum(d[k],d[k+1],d[k+2]);lo=Math.min(lo,L);hi=Math.max(hi,L);n++;}}
    const m=/rgba?\((\d+), (\d+), (\d+)/.exec(it.color||'');if(!n||!m)return {s:it.s,skip:true};
    const F=lum(+m[1],+m[2],+m[3]),cr=B=>(Math.max(F,B)+.05)/(Math.min(F,B)+.05);
    return {s:it.s,contrast:Math.round(Math.min(cr(lo),cr(hi))*100)/100};});}"""

def contrast_pass(p, tag, worst):
    items = p.evaluate(TEXT_RECTS, TEXT_SELS)
    p.add_style_tag(content=HIDE)
    p.evaluate("document.querySelectorAll('style').forEach(s=>{if(s.textContent.includes('#shop,#shop *{color:transparent'))s.id='__hide'})")
    png = base64.b64encode(p.screenshot()).decode()
    p.evaluate("document.getElementById('__hide').remove()")
    for r in p.evaluate(PIXELS, [png, items]):
        if r.get('skip'): continue
        check(r['contrast'] >= 4.5, '字的對比不足', tag, r['s'], r['contrast'])
        worst[r['s']] = min(worst.get(r['s'], 99), r['contrast'])

# 狀態：第 1 項滿級、COINS 剛好夠買便宜的、買不起貴的
STATES = r"""name=>{for(const k in META)delete META[k];
  if(name==='fresh'){COINS=0;}
  if(name==='mixed'){const u=META_UPGRADES[0];META[u.id]=u.max;COINS=55;}
  if(name==='rich'){COINS=999999;META_UPGRADES.forEach((u,i)=>{if(i%2)META[u.id]=u.max;else META[u.id]=Math.min(u.max-1,1)});}
  renderShop();layoutFolios();}"""

with sync_playwright() as pw:
    b = pw.chromium.launch(channel=BROWSER_CHANNEL)
    c = b.new_context(viewport={'width': 390, 'height': 844}, has_touch=True); c.set_offline(True)
    p = c.new_page(); errors = []; p.on('pageerror', lambda e: errors.append(str(e)))
    c.new_cdp_session(p).send('Emulation.setCPUThrottlingRate', {'rate': int(os.getenv('GOO_UI_CPU', '1'))})
    p.goto((Path(GAME_ROOT) / 'index.html').as_uri())
    p.wait_for_function("typeof BUILD!=='undefined' && document.querySelectorAll('.townPlace').length===6")
    p.locator('#btnShop').tap()
    p.wait_for_function("document.querySelector('#shopList .mrow')&&document.querySelector('#shopList .mrow').getClientRects().length>0")

    # ── 1. 設計本體 ──
    look = p.evaluate("""()=>{const g=(sel,prop,pseudo)=>{const e=document.querySelector(sel);return e?getComputedStyle(e,pseudo||null)[prop]:'(missing)'};
        return {bg:g('#shop','backgroundImage'),title:g('#shop>h1','color'),card:g('#shopList .mrow','backgroundImage'),edge:g('#shopList .mrow','borderTopColor'),
        mask:g('.ui','backgroundColor','::before'),hub:document.querySelector('.ui').classList.contains('jellyHub')}}""")
    check('gradient' in look['bg'] and PURPLE in look['bg'], '強化頁背景＝紫色漸層（同主畫面）', look['bg'])
    check(look['title'] == 'rgb(255, 248, 252)', '標題白字', look['title'])
    check(look['card'].startswith('linear-gradient(rgb(255, 255, 255)') and look['edge'] == 'rgb(81, 41, 102)', '強化卡＝白色果凍卡＋深紫邊', look['card'], look['edge'])
    check(look['mask'] == PURPLE and look['hub'], '強化頁的安全區遮罩跟著變紫（.ui.jellyHub）', look['mask'], look['hub'])

    # ── 2. 購買鈕三種狀態＋等級刻度 ──
    p.evaluate(STATES, 'mixed')
    st = p.evaluate("""()=>{const f=sel=>{const e=document.querySelector(sel);if(!e)return null;const cs=getComputedStyle(e);return {img:cs.backgroundImage,bg:cs.backgroundColor,sh:cs.boxShadow,dis:e.disabled}};
        return {can:f('#shopList .mbuy:not(.cant):not(.maxed)'),cant:f('#shopList .mbuy.cant'),max:f('#shopList .mbuy.maxed'),
          on:f('#shopList .mpip i.on'),off:f('#shopList .mpip i:not(.on)')}}""")
    check(st['can'] and 'rgb(255, 222, 81)' in st['can']['img'] and not st['can']['dis'], '買得起＝黃色果凍鈕', st['can'])
    check(st['can'] and '0px 4px 0px' in st['can']['sh'], '買得起的鈕要立體（實心底邊）', st['can'] and st['can']['sh'])
    check(st['cant'] and st['cant']['bg'] == 'rgb(236, 224, 250)' and st['cant']['img'] == 'none' and st['cant']['dis'], '錢不夠＝淡紫、停用', st['cant'])
    check(st['cant'] and '0px 4px 0px' not in st['cant']['sh'], '錢不夠的鈕不立體（停用就扁平）', st['cant'] and st['cant']['sh'])
    check(st['max'] and 'rgb(101, 228, 211)' in st['max']['img'] and st['max']['dis'], '滿級＝薄荷', st['max'])
    check(st['on'] and st['off'] and st['on']['img'] != st['off']['img'] and 'rgb(128, 83, 210)' in st['on']['img'], '等級刻度：已升級的格子要看得出來', st['on'], st['off'])

    # ── 3. 只換顏色：拿掉 v0.9.102 這段樣式，版面一模一樣（7 種螢幕 × 4 語言 × 3 種狀態） ──
    combos = 0; shots = ARTIFACTS / 'upgrades-jelly'; shots.mkdir(exist_ok=True)
    for w, h in SIZES:
        p.set_viewport_size({'width': w, 'height': h})
        for lang in ['en', 'de', 'ru', 'ja']:
            for name in ['fresh', 'mixed', 'rich']:
                p.evaluate("lang=>{applyLanguage(lang);setHubPage('upgrades')}", lang); p.evaluate(STATES, name)
                styled = p.evaluate(BOXES)
                cut = p.evaluate(TOGGLE, False)
                check(isinstance(cut, int) and cut >= 10, '找不到 v0.9.102 那段樣式（--jelly-shop 標記）', cut)
                p.evaluate('renderShop();layoutFolios()'); plain = p.evaluate(BOXES)
                p.evaluate(TOGGLE, True); p.evaluate('renderShop();layoutFolios()')
                combos += 1; tag = (w, h, lang, name)
                for k in styled:
                    check(styled[k] == plain.get(k), '版面變了（換色不可動尺寸）', tag, k, str(styled[k])[:80], str(plain.get(k))[:80])
        p.evaluate("applyLanguage('en');setHubPage('upgrades')"); p.evaluate(STATES, 'mixed')
        p.screenshot(path=str(shots / f'upgrades-{w}x{h}.png'))

    # ── 4. 字的對比（實際像素）：3 種螢幕 × 2 語言 × 2 種狀態 ──
    worst = {}
    for w, h in [(390, 844), (844, 390), (320, 568)]:
        p.set_viewport_size({'width': w, 'height': h})
        for lang in ['en', 'ja']:
            for name in ['mixed', 'rich']:
                p.evaluate("lang=>{applyLanguage(lang);setHubPage('upgrades')}", lang); p.evaluate(STATES, name)
                contrast_pass(p, (w, h, lang, name), worst)
    check(any(k.endswith('.cant') for k in worst) and any(k.endswith('.maxed') for k in worst), '對比要量到「錢不夠」與「滿級」兩種鈕', sorted(worst))

    # ── 5. 點下去真的買得到；存檔跟著變 ──
    p.set_viewport_size({'width': 390, 'height': 844})
    p.evaluate("applyLanguage('en');setHubPage('upgrades')"); p.evaluate(STATES, 'fresh')
    p.evaluate("COINS=1000;renderShop();layoutFolios()")
    before = p.evaluate("({c:COINS,lv:META[META_UPGRADES[0].id]||0,price:META_UPGRADES[0].cost(META[META_UPGRADES[0].id]||0)})")
    p.locator('#shopList .mbuy').first.tap()
    after = p.evaluate("({c:COINS,lv:META[META_UPGRADES[0].id]||0})")
    check(after['c'] == before['c'] - before['price'] and after['lv'] == before['lv'] + 1, '點購買要扣幣、升一級', before, after)
    check(p.locator('#shopCoins').text_content().find(str(after['c'])) >= 0, '糖果幣數字要更新', p.locator('#shopCoins').text_content())

    # ── 6. 遮罩：還沒換的節慶小遊戲頁不是紫色（v0.9.104 起五個分頁都紫，各頁測試自己檢查）；開始遊戲後不是紫色 ──
    mask = lambda: p.evaluate("getComputedStyle(document.querySelector('.ui'),'::before').backgroundColor")
    p.locator('#btnHome').tap(); p.locator('.townPlace[data-place="picnic"]').tap()
    p.wait_for_function("document.getElementById('garden').classList.contains('themePage')")
    check(mask() != PURPLE, '還沒換的節慶頁遮罩不可是紫色', mask())
    p.locator('#btnShop').tap(); check(mask() == PURPLE, '回到強化頁遮罩又變紫', mask())
    p.locator('#navAdventure').tap(); p.locator('#btnPlay').tap()
    p.wait_for_function('G && G.running && G.t>0.3', timeout=60000)
    check(mask() != PURPLE, '開始遊戲後遮罩不可是紫色', mask())
    check(not errors, '頁面錯誤', errors)

    report = {'build': p.evaluate('BUILD'), 'combos': combos, 'worst_contrast': worst, 'fails': len(fails)}
    (ARTIFACTS / 'upgrades-jelly.json').write_text(json.dumps(report, ensure_ascii=False))
    b.close()

if fails:
    for f in fails[:40]: print('❌', f)
    print(f'FAIL {len(fails)} 項（只列前 40）')
    raise SystemExit(1)
low = min((v, k) for k, v in worst.items())
print(f"PASS {report['build']}：版面 {combos} 組（螢幕×語言×狀態）拿掉新樣式前後一致；最低字對比 {low[0]}（{low[1]}）；購買鈕三種狀態、遮罩、買得到")
