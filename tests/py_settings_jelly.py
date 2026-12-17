"""v0.9.104 設定頁＝B「果凍群島」：釘住配色、字的對比、按鈕狀態、鍵盤焦點框，以及「只換顏色、版面一點都沒動」。

為什麼要這支（同 py_upgrades_jelly／py_garden_jelly 的理由，換成設定頁會壞的地方）：
  1. 紫底白字（說明、頁碼）、白鈕紫字、薄荷「音效開」、粉紅「重來」→ 用**實際畫面的像素**量對比
  2. 換色時順手動到尺寸 → 拿掉 v0.9.104 這段樣式（--jelly-settings:start…end）再量一次，每個方框要一模一樣
  3. 音效開／關要分得出來（開＝薄荷、關＝一般白鈕，不是停用）；重來鈕只在玩過第 1 關之後出現，粉紅
  4. 鍵盤焦點框：原本的 #496e80 在紫底上對比只有約 1.2 → 改黃；用像素量焦點框和旁邊背景的對比（≥ 3，WCAG 1.4.11）
  5. 語言／備份碼／重來確認三個彈窗這一版不動 → 拿掉新樣式前後顏色一樣
  6. 安全區遮罩在設定頁變紫；還沒換的節慶小遊戲頁、開始遊戲後不紫
v0.9.103 上跑這支一定紅（背景不是紫色、找不到新樣式）；v0.9.104 綠。
"""
import base64, json, os
from pathlib import Path
from playwright.sync_api import sync_playwright
from test_paths import ARTIFACTS, GAME_ROOT, BROWSER_CHANNEL

# 480×300：寬 < 501、又很矮 → 一頁一顆鈕（4～5 頁），翻頁鈕只在這種螢幕出現（其他 9 種螢幕 × 11 語言都不翻頁、不捲動）
SIZES = [(320, 568), (390, 844), (844, 390), (568, 320), (640, 360), (480, 300), (1024, 768), (1280, 900)]
PURPLE = 'rgb(104, 68, 189)'
fails = []
def check(ok, *msg):
    if not ok: fails.append(' '.join(str(m) for m in msg))

BOXES = r"""()=>{
  const q=v=>Math.round(v*2)/2,out={};
  for(const e of document.querySelectorAll('#settings, #settings *')){
    if(!e.getClientRects().length||e.closest('svg'))continue;
    const r=e.getBoundingClientRect(),k=e.id?'#'+e.id:e.tagName.toLowerCase()+'.'+(typeof e.className==='string'?e.className:'');
    (out[k]=out[k]||[]).push(e.tagName==='H1'?[q(r.top),q(r.height)]:[q(r.left),q(r.top),q(r.width),q(r.height)]);}   // 標題換圓體斜體：字寬差一點（自己置中）→ 只比上緣與高度
  out.pages=document.getElementById('settingsActions').dataset.pages;
  return out;}"""

TOGGLE = r"""on=>{
  for(const sh of document.styleSheets){let rules;try{rules=sh.cssRules}catch(e){continue}
    const idx=m=>[...rules].findIndex(r=>r.style&&r.style.getPropertyValue('--jelly-settings').trim()===m);
    if(on){if(!window.__jellyCut||window.__jellyCut.sheet!==sh)continue;window.__jellyCut.rules.forEach((t,k)=>sh.insertRule(t,window.__jellyCut.at+k));window.__jellyCut=null;return 'restored';}
    const a=idx('start'),b=idx('end');if(a<0||b<a)continue;
    const saved=[];for(let k=a;k<=b;k++)saved.push(rules[k].cssText);for(let k=b;k>=a;k--)sh.deleteRule(k);
    window.__jellyCut={sheet:sh,at:a,rules:saved};return saved.length;}
  return 0;}"""

# 進度 1＝還沒有「重來」鈕；12＝有。muted＝音效關
STATE = r"""([pr,muted])=>{PROGRESS=pr;renderStage();if(SFX.isMuted()!==muted)SFX.toggle();setHubPage('settings');layoutFolios();}"""
GOTO = r"""k=>{const r=document.getElementById('settingsActions');layoutFolios();turnFolio(r,-99);turnFolio(r,k);return +(r.dataset.pages||1)}"""
STATES = {'fresh': [1, False], 'played': [12, True]}

TEXT_SELS = ['#settings>h1', '#settingsHint', '#settingsActions .btn', '#settings .folioNav span', '#settings .folioNav button:not(:disabled)']
TEXT_RECTS = r"""sels=>sels.flatMap(s=>[...document.querySelectorAll(s)].filter(e=>e.getClientRects().length).map((e,k)=>{
  const rects=[],emo=/[\p{Extended_Pictographic}\uFE0F\u200D]/u,w=document.createTreeWalker(e,NodeFilter.SHOW_TEXT);let n;
  while((n=w.nextNode())){const t=n.data;let i=0;
    while(i<t.length){while(i<t.length&&(emo.test(t[i])||/[\uD800-\uDFFF]/.test(t[i])))i++;let j=i;while(j<t.length&&!emo.test(t[j])&&!/[\uD800-\uDFFF]/.test(t[j]))j++;
      if(j>i){const rg=document.createRange();rg.setStart(n,i);rg.setEnd(n,j);for(const r of rg.getClientRects())if(r.width>2&&r.height>4&&r.bottom>0&&r.top<innerHeight)rects.push([r.left,r.top,r.width,r.height]);}
      i=j;}}
  const p=e.getAttribute('aria-pressed');
  return {s:(e.id?'#'+e.id:s)+(p==='true'?':on':p==='false'?':off':''),k,color:getComputedStyle(e).color,rects};}))"""
HIDE = "#settings,#settings *{color:transparent!important;text-shadow:none!important;-webkit-text-stroke-color:transparent!important;}"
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

def contrast_pass(p, tag, worst):
    items = p.evaluate(TEXT_RECTS, TEXT_SELS)
    p.add_style_tag(content=HIDE)
    p.evaluate("document.querySelectorAll('style').forEach(s=>{if(s.textContent.includes('#settings,#settings *{color:transparent'))s.id='__hide'})")
    png = base64.b64encode(p.screenshot()).decode()
    p.evaluate("document.getElementById('__hide').remove()")
    for r in p.evaluate(PIXELS, [png, items]):
        if r.get('skip'): continue
        check(r['contrast'] >= 4.5, '字的對比不足', tag, r['s'], r['contrast'])
        worst[r['s']] = min(worst.get(r['s'], 99), r['contrast'])

# 彈窗的顏色指紋（這一版不動）
PAINT = r"""id=>[...document.querySelectorAll('#'+id+', #'+id+' *')].filter(e=>e.getClientRects().length).map(e=>{const s=getComputedStyle(e);
  return [e.id||e.tagName,s.color,s.backgroundColor,s.backgroundImage,s.borderTopColor,s.boxShadow].join('|')})"""
LUM = "c=>{const f=v=>{v/=255;return v<=.03928?v/12.92:((v+.055)/1.055)**2.4};return .2126*f(c[0])+.7152*f(c[1])+.0722*f(c[2])}"

with sync_playwright() as pw:
    b = pw.chromium.launch(channel=BROWSER_CHANNEL)
    c = b.new_context(viewport={'width': 390, 'height': 844}, has_touch=True); c.set_offline(True)
    p = c.new_page(); errors = []; p.on('pageerror', lambda e: errors.append(str(e)))
    c.new_cdp_session(p).send('Emulation.setCPUThrottlingRate', {'rate': int(os.getenv('GOO_UI_CPU', '1'))})
    p.goto((Path(GAME_ROOT) / 'index.html').as_uri())
    p.wait_for_function("typeof BUILD!=='undefined' && document.querySelectorAll('.townPlace').length===6")
    g = lambda js: p.evaluate(js)
    p.locator('#navSettings').tap()
    p.wait_for_function("!document.getElementById('settings').classList.contains('hide')")

    # ── 1. 設計本體 ──
    p.evaluate(STATE, STATES['played'])
    look = p.evaluate("""()=>{const s=(sel,prop,pseudo)=>{const e=document.querySelector(sel);return e?getComputedStyle(e,pseudo||null)[prop]:'(missing)'};
        return {bg:s('#settings','backgroundImage'),title:s('#settings>h1','color'),hint:s('#settingsHint','color'),
          lang:s('#btnLang','backgroundImage'),langEdge:s('#btnLang','borderTopColor'),langInk:s('#btnLang','color'),
          privacy:s('#btnPrivacy','backgroundImage'),mask:s('.ui','backgroundColor','::before'),hub:document.querySelector('.ui').classList.contains('jellyHub')}}""")
    check('gradient' in look['bg'] and PURPLE in look['bg'], '設定頁背景＝紫色漸層（同其他頁）', look['bg'])
    check(look['title'] == 'rgb(255, 248, 252)' and look['hint'] == 'rgb(255, 248, 252)', '標題、說明白字', look['title'], look['hint'])
    check(look['lang'].startswith('linear-gradient(rgb(255, 255, 255)') and look['langEdge'] == 'rgb(81, 41, 102)' and look['langInk'] == 'rgb(57, 32, 82)',
          '一般鈕＝白色果凍鈕＋深紫邊、深紫字', look['lang'], look['langEdge'], look['langInk'])
    check(look['privacy'] == look['lang'], '隱私政策連結（<a>）跟其他鈕一樣', look['privacy'])
    check(look['mask'] == PURPLE and look['hub'], '設定頁的安全區遮罩跟著變紫（.ui.jellyHub）', look['mask'], look['hub'])

    # ── 2. 按鈕狀態：音效開／關、重來、立體底邊 ──
    st = lambda sel: p.evaluate("""s=>{const e=document.querySelector(s);if(!e||!e.getClientRects().length)return null;const c=getComputedStyle(e);
        return {img:c.backgroundImage,bg:c.backgroundColor,ink:c.color,edge:c.borderTopColor,sh:c.boxShadow,pressed:e.getAttribute('aria-pressed'),txt:e.textContent}}""", sel)
    p.evaluate(STATE, [12, False]); on = st('#btnSound'); lang = st('#btnLang')
    p.locator('#btnSound').tap(); off = st('#btnSound')
    check(on and on['pressed'] == 'true' and 'rgb(142, 238, 221)' in on['img'] and on['ink'] == 'rgb(7, 51, 49)', '音效開＝薄荷', on)
    check(off and off['pressed'] == 'false' and off['img'] == lang['img'] and off['ink'] == lang['ink'], '音效關＝一般白鈕（不是停用，還能按）', off)
    check(on and off and on['bg'] != off['bg'] and on['txt'] != off['txt'], '開／關的底色與文字都要不一樣', on and on['bg'], off and off['bg'])
    check(g('SFX.isMuted()'), '點了音效鈕要真的靜音')
    p.locator('#btnSound').tap(); check(not g('SFX.isMuted()') and st('#btnSound')['pressed'] == 'true', '再點一次恢復音效、變回薄荷')
    rs = st('#btnReset')
    check(rs and 'rgb(255, 203, 216)' in rs['img'] and rs['ink'] == 'rgb(110, 31, 60)' and rs['edge'] == 'rgb(141, 62, 85)', '重來＝粉紅果凍', rs)
    for sel in ['#btnSound', '#btnLang', '#btnCode', '#btnPrivacy', '#btnReset']:
        s = st(sel); check(s and '0px 4px 0px' in s['sh'], '每顆鈕都要立體（實心底邊）', sel, s and s['sh'])
    p.evaluate(STATE, [1, False]); check(st('#btnReset') is None, '還沒玩過第 1 關：沒有重來鈕')

    # ── 3. 只換顏色：拿掉 v0.9.104 這段樣式，版面一模一樣（8 種螢幕 × 4 語言 × 2 種狀態 × 每一頁） ──
    combos = pages = 0; shots = ARTIFACTS / 'settings-jelly'; shots.mkdir(exist_ok=True)
    for w, h in SIZES:
        p.set_viewport_size({'width': w, 'height': h})
        for lang_ in ['en', 'de', 'ru', 'ja']:
            for name, stv in STATES.items():
                p.evaluate("l=>applyLanguage(l)", lang_); p.evaluate(STATE, stv)
                n = p.evaluate(GOTO, 0); combos += 1
                for k in range(n):
                    p.evaluate(GOTO, k); styled = p.evaluate(BOXES)
                    cut = p.evaluate(TOGGLE, False)
                    check(isinstance(cut, int) and cut >= 10, '找不到 v0.9.104 那段樣式（--jelly-settings 標記）', cut)
                    p.evaluate(GOTO, k); plain = p.evaluate(BOXES)
                    p.evaluate(TOGGLE, True); p.evaluate(GOTO, k); pages += 1
                    for key in set(styled) | set(plain):
                        if styled.get(key) != plain.get(key):
                            check(False, '版面變了（換色不可動尺寸）', (w, h, lang_, name, k), key, str(styled.get(key))[:90], str(plain.get(key))[:90])
        p.evaluate("applyLanguage('en')"); p.evaluate(STATE, STATES['played']); p.evaluate(GOTO, 0)
        p.screenshot(path=str(shots / f'settings-{w}x{h}.png'))
    check(pages > combos, '要量到翻頁（480×300 一頁一顆鈕）', combos, pages)

    # ── 4. 字的對比（實際像素）：每一頁 ──
    worst = {}
    plan = [((w, h), l, s) for (w, h) in [(390, 844), (320, 568), (844, 390), (568, 320), (480, 300)] for l in ['en', 'ja'] for s in STATES] + [((1280, 900), 'de', 'played')]
    for (w, h), lang_, name in plan:
        p.set_viewport_size({'width': w, 'height': h})
        p.evaluate("l=>applyLanguage(l)", lang_); p.evaluate(STATE, STATES[name])
        n = p.evaluate(GOTO, 0)
        for k in range(n):
            p.evaluate(GOTO, k); contrast_pass(p, (w, h, lang_, name, k), worst)
    for need in ['#settingsTitle', '#settingsHint', '#btnSound:on', '#btnSound:off', '#btnLang', '#btnCode', '#btnPrivacy', '#btnReset', '.folioNav span', '.folioNav button']:
        check(any(need in s for s in worst), '對比要量到', need, sorted(worst))

    # ── 5. 鍵盤焦點框：黃色；有焦點／沒焦點兩張截圖逐像素比，焦點框跟它蓋住的顏色對比 ≥ 3（WCAG 2.4.13 的量法） ──
    #    不直接取「框外一點」：#settingsActions 是 overflow:clip，貼邊的那一側焦點框會被裁掉（v0.9.103 一樣），改量真的畫出來的像素
    p.set_viewport_size({'width': 844, 'height': 390})
    p.evaluate("applyLanguage('en')"); p.evaluate(STATE, STATES['played']); p.evaluate(GOTO, 0)
    ring = {}
    for sel in ['#btnLang', '#btnReset']:
        info = p.evaluate("""s=>{const e=document.querySelector(s);e.focus({focusVisible:true});const c=getComputedStyle(e),r=e.getBoundingClientRect();
            return {fv:e.matches(':focus-visible'),color:c.outlineColor,style:c.outlineStyle,off:parseFloat(c.outlineOffset),wid:parseFloat(c.outlineWidth),r:[r.left,r.top,r.right,r.bottom]}}""", sel)
        pad = info['off'] + info['wid'] + 2; r = info['r']
        clip = {'x': max(0, r[0] - pad), 'y': max(0, r[1] - pad), 'width': r[2] - r[0] + 2 * pad, 'height': r[3] - r[1] + 2 * pad}
        on_png = base64.b64encode(p.screenshot(clip=clip)).decode()
        p.evaluate("s=>document.querySelector(s).blur()", sel)
        off_png = base64.b64encode(p.screenshot(clip=clip)).decode()
        res = p.evaluate("""async ([a,b])=>{const rd=async s=>{const bm=await createImageBitmap(await (await fetch('data:image/png;base64,'+s)).blob());
            const cv=new OffscreenCanvas(bm.width,bm.height),x=cv.getContext('2d');x.drawImage(bm,0,0);return x.getImageData(0,0,bm.width,bm.height).data};
            const A=await rd(a),B=await rd(b),L=(%s),out=[];
            for(let k=0;k<A.length;k+=4){if(Math.abs(A[k]-B[k])+Math.abs(A[k+1]-B[k+1])+Math.abs(A[k+2]-B[k+2])<40)continue;
              const x=L([A[k],A[k+1],A[k+2]]),y=L([B[k],B[k+1],B[k+2]]);out.push((Math.max(x,y)+.05)/(Math.min(x,y)+.05));}
            out.sort((m,n)=>m-n);return {n:out.length,median:out.length?Math.round(out[out.length>>1]*100)/100:0}}""" % LUM, [on_png, off_png])
        ring[sel] = res['median']
        check(info['fv'] and info['color'] == 'rgb(255, 244, 158)' and info['style'] == 'solid', '鍵盤焦點框＝黃色實線', sel, info)
        check(res['n'] >= 100 and res['median'] >= 3, '焦點框要看得到：跟它蓋住的顏色對比 ≥ 3（中位數）', sel, res)

    # ── 6. 三個彈窗這一版不動（拿掉新樣式前後顏色一樣）；點得開、關得掉 ──
    p.set_viewport_size({'width': 390, 'height': 844}); p.evaluate(GOTO, 0)
    p.locator('#btnLang').tap(); p.wait_for_function("!document.getElementById('langBox').classList.contains('hide')")
    a = p.evaluate(PAINT, 'langBox'); p.evaluate(TOGGLE, False); z = p.evaluate(PAINT, 'langBox'); p.evaluate(TOGGLE, True)
    check(a == z and len(a) > 5, '語言彈窗被新樣式改到了', len(a), str(next(((x, y) for x, y in zip(a, z) if x != y), ''))[:200])
    p.locator('#langBox .lrow').nth(5).tap()
    check(g('LANG') == 'de' and g("document.getElementById('langBox').classList.contains('hide')"), '選語言要切過去、彈窗關掉', g('LANG'))
    check(p.locator('#settingsTitle').text_content() != 'Settings', '換語言後設定頁標題跟著變', p.locator('#settingsTitle').text_content())
    p.evaluate("applyLanguage('en');setHubPage('settings')")
    p.locator('#btnCode').tap(); p.wait_for_function("!document.getElementById('codeBox').classList.contains('hide')")
    a = p.evaluate(PAINT, 'codeBox'); p.evaluate(TOGGLE, False); z = p.evaluate(PAINT, 'codeBox'); p.evaluate(TOGGLE, True)
    check(a == z and len(a) > 5, '備份碼彈窗被新樣式改到了', len(a))
    check(len(p.locator('#codeExportArea').input_value()) > 20, '備份碼要產生得出來')
    p.locator('#btnCodeClose').tap()
    prog0 = g('PROGRESS')
    p.locator('#btnReset').tap(); p.wait_for_function("!document.getElementById('confirmBox').classList.contains('hide')")
    a = p.evaluate(PAINT, 'confirmBox'); p.evaluate(TOGGLE, False); z = p.evaluate(PAINT, 'confirmBox'); p.evaluate(TOGGLE, True)
    check(a == z and len(a) > 3, '重來確認彈窗被新樣式改到了', len(a))
    p.locator('#btnResetCancel').tap()
    check(g('PROGRESS') == prog0 and g("document.getElementById('confirmBox').classList.contains('hide')"), '重來按取消：進度不變、彈窗關掉', prog0, g('PROGRESS'))
    check(p.locator('#btnPrivacy').get_attribute('href') == 'https://davidform.github.io/goo-blaster/privacy.html', '隱私政策連結不變')

    # ── 7. 遮罩：設定紫；還沒換的節慶頁不紫；開始遊戲後不紫 ──
    mask = lambda: p.evaluate("getComputedStyle(document.querySelector('.ui'),'::before').backgroundColor")
    check(mask() == PURPLE, '設定頁（開過彈窗之後）遮罩仍紫', mask())
    p.locator('#btnHome').tap(); p.locator('.townPlace[data-place="picnic"]').tap()
    p.wait_for_function("document.getElementById('garden').classList.contains('themePage')")
    check(mask() != PURPLE, '還沒換的節慶頁遮罩不可是紫色', mask())
    p.locator('#navSettings').tap(); check(mask() == PURPLE and g("document.querySelector('.ui').classList.contains('jellyHub')"), '從節慶頁回設定：遮罩紫', mask())
    p.locator('#navAdventure').tap(); p.locator('#btnPlay').tap()
    p.wait_for_function('G && G.running && G.t>0.3', timeout=60000)
    check(mask() != PURPLE, '開始遊戲後遮罩不可是紫色', mask())
    check(not errors, '頁面錯誤', errors)

    report = {'build': g('BUILD'), 'combos': combos, 'pages': pages, 'worst_contrast': worst, 'focus_ring': ring, 'fails': len(fails)}
    (ARTIFACTS / 'settings-jelly.json').write_text(json.dumps(report, ensure_ascii=False))
    b.close()

if fails:
    for f in fails[:40]: print('❌', f)
    print(f'FAIL {len(fails)} 項（只列前 40）')
    raise SystemExit(1)
low = min((v, k) for k, v in worst.items())
print(f"PASS {report['build']}：版面 {combos} 組／{pages} 頁（螢幕×語言×狀態）拿掉新樣式前後一致；最低字對比 {low[0]}（{low[1]}）；"
      f"焦點框對比 {min(ring.values())}；音效開關、重來、三個彈窗不受影響、遮罩全對")
