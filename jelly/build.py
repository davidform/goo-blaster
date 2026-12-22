#!/usr/bin/env python3
"""《果凍彈彈》正式版：把 shell.html.part ＋ 存檔 ＋ 兩種玩法（核心／聲音／遊戲）＋ hub 合成單一檔案 index.html（完全離線、零相依）。
所有測試都跑合成後的 index.html。"""
import pathlib,sys
d=pathlib.Path(__file__).parent
PARTS=(('/*STORE*/','store.js.part'),('/*FLING_CORE*/','fling-core.js.part'),('/*LOOP_CORE*/','loop-core.js.part'),
       ('/*FLING_AUDIO*/','fling-audio.js.part'),('/*LOOP_AUDIO*/','loop-audio.js.part'),
       ('/*FLING*/','fling.js.part'),('/*LOOP*/','loop.js.part'),('/*HUB*/','hub.js.part'))
s=(d/'shell.html.part').read_text()
for tag,f in PARTS:
    assert s.count(tag)==1,tag
    s=s.replace(tag,(d/f).read_text().rstrip('\n'))
assert '</script' not in ''.join((d/f).read_text() for _,f in PARTS)
if '--check' in sys.argv:   # 只檢查：commit 進去的 index.html 是不是由目前的 .part 合成的
    same=(d/'index.html').read_text()==s
    print('index.html', 'up to date' if same else 'OUT OF DATE: run python3 build.py');sys.exit(0 if same else 1)
(d/'index.html').write_text(s)
print('index.html',len(s.encode()),'bytes')
