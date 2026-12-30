import json, time, urllib.request, websocket, subprocess, sys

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

print('play buttons:', ev("""[...document.querySelectorAll('button')].filter(b=>/играть|play/i.test(b.textContent.trim())).map(b=>({id:b.id,cls:b.className,act:b.dataset.action,dis:b.disabled,txt:b.textContent.trim().slice(0,40)}))"""))
print('play button in dock:', ev("(()=>{const b=[...document.querySelectorAll('button')].find(b=>/^играть/i.test(b.textContent.trim())); if(!b) return null; const r=b.getBoundingClientRect(); return {x:r.x+r.width/2,y:r.y+r.height/2,dis:b.disabled,act:b.dataset.action,id:b.id}})()"))
print('loading state:', ev("typeof state !== 'undefined' ? {creating: state.session?.creating, running: state.boot?.session?.running, playing: state.playing, busy: state.runnerBusy, proc: state.process} : 'no state'"))
