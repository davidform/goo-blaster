# -*- coding: utf-8 -*-
"""v0.9.93：底部導覽標籤加「軟連字號」（U+00AD），讓長字只在音節處換行、並顯示連字號。

背景：導覽按鈕設了 overflow-wrap:anywhere，長字會在任意字母中間被切斷且沒有連字號
（實測 14 處：en 320 寬的 Adventure、de Abenteuer/Verbessern、it Avventura/Potenziamenti、
ru Приключение/Улучшения/Настройки…）。v0.9.93 先嘗試把字縮到 ≥ 9.5px 放進一行；
縮了也放不下的（例如 320 寬的 Potenziamenti 要縮到約 7px），才在這些音節點換行。

軟連字號平常看不見，只有真的在那裡換行時才顯示「-」；這幾個 key 只用在 HTML 文字
（導覽、花園按鈕、設定頁標題、aria），沒有畫到 canvas 上。

只改既有 key 的文字（插入 U+00AD），不新增 key；去掉軟連字號後必須跟原文逐字相同。
中日韓文不需要（字短、本來就可以在字間換行），原文保留。
用法：python3 i18n/build_v0993.py   （改 repo 根目錄的 index.html）
"""
import json, io, os

P = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'index.html')
raw = io.open(P, encoding='utf-8', newline='').read()
lines = raw.split('\n')
li = [i for i, l in enumerate(lines) if l.startswith('const L10N=')]
assert len(li) == 1, f"找不到唯一的 L10N（{len(li)} 個）"
line = lines[li[0]]
cr = line.endswith('\r')
L = json.loads(line.rstrip('\r')[len('const L10N='):].rstrip(';'))
BEFORE_KEYS = {c: len(L[c]) for c in L}

H = '­'
# 「·」標示可換行的音節點（依各語言的斷字習慣：不留單一字母在行首/行尾）
NEW = {
 'en':    {'navAdventure': 'Ad·ven·ture', 'navUpgrades': 'Up·grades', 'navSettings': 'Set·tings'},
 'de':    {'navAdventure': 'Aben·teu·er', 'navUpgrades': 'Ver·bes·sern', 'navSettings': 'Op·tio·nen'},
 'fr':    {'navAdventure': 'Aven·ture', 'navUpgrades': 'Amé·lio·rer', 'navSettings': 'Ré·gla·ges'},
 'es':    {'navAdventure': 'Aven·tu·ra'},
 'it':    {'navAdventure': 'Av·ven·tu·ra', 'navUpgrades': 'Po·ten·zia·men·ti', 'navGarden': 'Giar·di·no'},
 'pt-BR': {'navAdventure': 'Aven·tu·ra', 'navUpgrades': 'Me·lho·ri·as'},
 'ru':    {'navAdventure': 'При·клю·че·ние', 'navUpgrades': 'Улуч·ше·ния', 'navSettings': 'На·строй·ки',
           'navHome': 'Глав·ная'},
}

for c, kv in NEW.items():
    assert c in L, f"沒有語言 {c}"
    for k, marked in kv.items():
        assert k in L[c], f"[{c}] {k} 不存在（這支是改既有 key）"
        old = L[c][k].replace(H, '')
        assert marked.replace('·', '') == old, f"[{c}] {k}：{marked!r} 去掉標記後 ≠ 原文 {old!r}"
        L[c][k] = marked.replace('·', H)
        print(f"  [{c:6s}] {k:13s} {old!r} -> {marked}")

for c in L:
    assert len(L[c]) == BEFORE_KEYS[c], f"[{c}] key 數變了"

lines[li[0]] = 'const L10N=' + json.dumps(L, ensure_ascii=False) + ';' + ('\r' if cr else '')
io.open(P, 'w', encoding='utf-8', newline='').write('\n'.join(lines))
print(f"\n✅ 已加軟連字號；key 數不變（{BEFORE_KEYS['en']}）")
