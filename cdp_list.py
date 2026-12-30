import json, urllib.request, websocket
try:
    ts = json.loads(urllib.request.urlopen('http://127.0.0.1:9333/json', timeout=5).read().decode())
except Exception as e:
    print('no cdp', e); raise SystemExit
print([(t.get('type'), t.get('title'), t.get('url')) for t in ts])
