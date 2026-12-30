import json, urllib.request, websocket
ts = json.loads(urllib.request.urlopen('http://127.0.0.1:9333/json', timeout=10).read().decode())
p = [t for t in ts if t.get('type')=='page'][0]
ws = websocket.create_connection(p['webSocketDebuggerUrl'], timeout=30)
i=0
def ev(expr):
    global i; i+=1
    ws.send(json.dumps({'id':i,'method':'Runtime.evaluate','params':{'expression':expr,'returnByValue':True}}))
    while True:
        r=json.loads(ws.recv())
        if r.get('id')==i: return r.get('result',{}).get('result',{}).get('value')
print(ev("(()=>{const b=document.querySelector('.rail-link.website');const s=b.querySelector('strong');const r=b.getBoundingClientRect();const sr=s.getBoundingClientRect();return {btn:[r.x,r.width],txt:[sr.x,sr.width],sw:s.scrollWidth,cw:s.clientWidth,fs:getComputedStyle(s).fontSize}})()"))
print(ev("(()=>{const b=document.querySelector('.rail-link.kofi');const r=b.getBoundingClientRect();return [r.x,r.width]})()"))
