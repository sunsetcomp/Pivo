import os
S = os.path.join(os.environ['TEMP'], 'gigatool', 'pivo-1100', 'launcher', 'src-tauri', 'src')
for f in ['platform\\windows\\mod.rs', 'platform\\linux\\mod.rs']:
    print('=====', f)
    print(open(os.path.join(S, f), encoding='utf-8').read()[:2500])
