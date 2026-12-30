import json, base64, time, urllib.request, sys, os
import websocket

PORT = 9333
OUT = os.path.join(os.environ['TEMP'], 'gigatool', 'pivo-1100', 'shot-new.png')

def targets():
    return json.loads(urllib.request.urlopen('http://127.0.0.1:%d/json' % PORT, timeout=10).read().decode('utf-8'))

ts = targets()
print('targets:', [(t.get('type'), t.get('title'), t.get('url')) for t in ts])
page = None
for t in ts:
    if t.get('type') == 'page':
        page = t; break
if not page:
    raise SystemExit('no page')
ws = websocket.create_connection(page['webSocketDebuggerUrl'], timeout=60)
i = 0
def send(method, **params):
    global i
    i += 1
    ws.send(json.dumps({'id': i, 'method': method, 'params': params}))
    while True:
        r = json.loads(ws.recv())
        if r.get('id') == i:
            if 'error' in r: raise RuntimeError(r['error'])
            return r.get('result', {})
def ev(expr):
    r = send('Runtime.evaluate', expression=expr, returnByValue=True, awaitPromise=True)
    if 'exceptionDetails' in r: return 'EXC: ' + str(r['exceptionDetails'])[:300]
    return r.get('result', {}).get('value')

send('Page.enable')
time.sleep(1)
print('title:', ev('document.title'))
print('theme:', ev('document.documentElement.dataset.theme'))
print('brand:', ev("document.querySelector('.brand')?.textContent"))
print('brand-img:', ev("document.querySelector('.brand-mark')?.getAttribute('src')"))
print('splash present:', ev("!!document.getElementById('boot-splash')"))
print('body text head:', (ev('document.body.innerText') or '')[:600].replace('\n', ' | '))
r = send('Page.captureScreenshot', format='png')
data = base64.b64decode(r['data'])
open(OUT, 'wb').write(data)
print('shot bytes', len(data), OUT)
