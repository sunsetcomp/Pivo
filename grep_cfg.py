import os, re
S = os.path.join(os.environ['TEMP'], 'gigatool', 'pivo-1100', 'launcher', 'src-tauri', 'src')
for f in ['config.rs', 'platform\\windows\\paths.rs', 'platform\\windows\\mod.rs']:
    p = os.path.join(S, f)
    for i, line in enumerate(open(p, encoding='utf-8'), 1):
        if re.search(r'fn load|fn save|fn initial|fn repair|fn normalize|initial\(|game_dir|initial_config|Config::load|fn from_disk|fn read_config', line):
            print(f'{f}:{i}: {line.strip()[:150]}')
