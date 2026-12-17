#!/usr/bin/env python3
"""把 shell.html.part + core/audio/game 三段合成單一檔案 index.html（完全離線、零相依）。"""
import pathlib,sys
d=pathlib.Path(__file__).parent
s=(d/'shell.html.part').read_text()
for tag,f in (('/*CORE*/','core.js.part'),('/*AUDIO*/','audio.js.part'),('/*GAME*/','game.js.part')):
    assert s.count(tag)==1,tag
    s=s.replace(tag,(d/f).read_text().rstrip('\n'))
assert '</script' not in ''.join((d/f).read_text() for f in ('core.js.part','audio.js.part','game.js.part'))
if '--check' in sys.argv:   # 只檢查：commit 進去的 index.html 是不是由目前的 .part 合成的
    same=(d/'index.html').read_text()==s
    print('index.html', 'up to date' if same else 'OUT OF DATE: run python3 build.py');sys.exit(0 if same else 1)
(d/'index.html').write_text(s)
print('index.html',len(s.encode()),'bytes')
