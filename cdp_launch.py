import json, time, urllib.request, websocket, subprocess

PORT = 9333
ts = json.loads(urllib.request.urlopen('http://127.0.0.1:%d/json' % PORT, timeout=10).read().decode())
page = [t for t in ts if t.get('type') == 'page'][0]
ws = websocket.create_connection(page['webSocketDebuggerUrl'], timeout=60)
i = 0

def send(method, **params):
    global i
    i += 1
    ws.send(json.dumps({'id': i, 'method': method, 'params': params}))
    while True:
        r = json.loads(ws.recv())
        if r.get('id') == i:
            if 'error' in r:
                raise RuntimeError(r['error'])
            return r.get('result', {})

def ev(expr):
    r = send('Runtime.evaluate', expression=expr, returnByValue=True, awaitPromise=True)
    if 'exceptionDetails' in r:
        return 'EXC: ' + str(r['exceptionDetails'])[:400]
    return r.get('result', {}).get('value')

# click Play
res = ev("(()=>{const b=document.getElementById('topbar-launch'); if(!b) return 'no btn'; b.click(); return 'clicked';})()")
print('click:', res)

def procs():
    out = subprocess.run(['powershell', '-NoProfile', '-Command', "Get-Process | Where-Object { $_.ProcessName -match 'pivo|game_scarlett|launcher' } | ForEach-Object { \"$($_.Id) $($_.ProcessName)\" }"], capture_output=True, text=True, encoding='utf-8', errors='replace')
    return out.stdout.strip().replace('\n', ' ; ')

t0 = time.time()
for step in range(6):
    time.sleep(4)
    txt = ev("document.body.innerText")
    lines = [l for l in (txt or '').split('\n') if l.strip()]
    tail = ' | '.join(lines[-6:])
    print(f'[{int(time.time()-t0)}s] procs: {procs()}')
    print(f'[{int(time.time()-t0)}s] tail: {tail[:400]}')
    err = ev("(()=>{const n=document.getElementById('notice'); return n && !n.hidden ? n.textContent.trim().slice(0,300) : ''})()")
    if err:
        print('   notice:', err)
    cm = ev("(()=>{const n=document.getElementById('core-mismatch'); return n && !n.hidden ? n.textContent.trim().slice(0,300) : ''})()")
    if cm:
        print('   core-mismatch:', cm)
    pg = ev("(()=>{const p=document.querySelector('.play-status,.play-note,.play-state,.launch-status'); return p ? p.textContent.trim().slice(0,200) : ''})()")
    if pg:
        print('   play:', pg)
