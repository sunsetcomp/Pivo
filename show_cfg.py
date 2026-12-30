import os
S = os.path.join(os.environ['TEMP'], 'gigatool', 'pivo-1100', 'launcher', 'src-tauri', 'src')
p = os.path.join(S, 'config.rs')
lines = open(p, encoding='utf-8').read().split('\n')
def show(a, b):
    for i in range(a-1, min(b, len(lines))):
        print(f'{i+1:4}: {lines[i]}')
print('--- 350..370 ---'); show(350, 370)
print('--- 590..665 ---'); show(590, 665)
