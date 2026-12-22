#!/usr/bin/env python3
# GPT Astra 呼叫工具（Responses API，background 模式＋輪詢；金鑰由雲端環境的 proxy 注入，這裡不帶金鑰）
# 用法：python3 astra.py 提示檔.txt 輸出.json [最多輸出token，預設 12000]
# 每次呼叫把用量與估算費用（每百萬 token 輸入 $8、輸出 $40，單價未查證）追加到 astra_ledger.txt
import json, sys, time, urllib.request, os, datetime
API = 'https://api.openai.com/v1/responses'
LEDGER = os.path.join(os.path.dirname(os.path.abspath(__file__)), 'astra_ledger.txt')
def req(method, url, body=None):
    data = json.dumps(body).encode() if body is not None else None
    r = urllib.request.Request(url, data=data, method=method, headers={'Content-Type': 'application/json'})
    with urllib.request.urlopen(r, timeout=120) as f:
        return json.loads(f.read())
prompt = open(sys.argv[1], encoding='utf-8').read()
out = sys.argv[2]
mx = int(sys.argv[3]) if len(sys.argv) > 3 else 12000
r = req('POST', API, {'model': 'gpt-6.3-astra', 'input': prompt, 'background': True, 'max_output_tokens': mx})
rid = r['id']
print('started', rid, flush=True)
t0 = time.time()
while r.get('status') in ('queued', 'in_progress'):
    time.sleep(8)
    try:
        r = req('GET', f'{API}/{rid}')
    except Exception as e:
        print('poll error', e, flush=True)
    if time.time() - t0 > 1800:
        print('timeout', flush=True); break
text = ''
for item in r.get('output', []) or []:
    for c in item.get('content', []) or []:
        if c.get('type') in ('output_text', 'text'):
            text += c.get('text', '')
u = r.get('usage') or {}
cost = u.get('input_tokens', 0) / 1e6 * 8 + u.get('output_tokens', 0) / 1e6 * 40
json.dump({'id': rid, 'status': r.get('status'), 'usage': u, 'cost_est_usd': round(cost, 3), 'text': text}, open(out, 'w', encoding='utf-8'), ensure_ascii=False, indent=1)
with open(LEDGER, 'a') as f:
    f.write(f"{datetime.datetime.now().isoformat(timespec='seconds')} {os.path.basename(out)} status={r.get('status')} in={u.get('input_tokens')} out={u.get('output_tokens')} est=${cost:.3f}\n")
print('status', r.get('status'), 'usage', u, 'est $%.3f' % cost)
