use std::fs;
use std::io;
use std::os::windows::process::CommandExt;
use std::path::Path;
use std::process::{Command, Output, Stdio};
use std::time::{SystemTime, UNIX_EPOCH};

pub const CREATE_NO_WINDOW: u32 = 0x08000000;

pub fn run_s(program: &str, args: &[String], cwd: Option<&Path>) -> io::Result<Output> {
    let mut c = Command::new(program);
    c.args(args)
        .creation_flags(CREATE_NO_WINDOW)
        .stdin(Stdio::null());
    if let Some(d) = cwd {
        c.current_dir(d);
    }
    c.output()
}

pub fn run(program: &str, args: &[&str]) -> io::Result<Output> {
    let v: Vec<String> = args.iter().map(|s| s.to_string()).collect();
    run_s(program, &v, None)
}

pub fn run_text(program: &str, args: &[&str]) -> String {
    match run(program, args) {
        Ok(o) => String::from_utf8_lossy(&o.stdout).to_string(),
        Err(_) => String::new(),
    }
}

pub fn ts() -> String {
    SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .map(|d| d.as_secs())
        .unwrap_or(0)
        .to_string()
}

pub fn fmt_size(b: f64) -> String {
    if b >= 1_073_741_824.0 {
        format!("{:.2} GB", b / 1_073_741_824.0)
    } else if b >= 1_048_576.0 {
        format!("{:.0} MB", b / 1_048_576.0)
    } else {
        format!("{:.0} KB", b / 1024.0)
    }
}

pub fn dir_stats(path: &Path) -> (u64, u64) {
    let mut files = 0u64;
    let mut bytes = 0u64;
    let mut stack = vec![path.to_path_buf()];
    while let Some(d) = stack.pop() {
        let rd = match fs::read_dir(&d) {
            Ok(r) => r,
            Err(_) => continue,
        };
        for e in rd.flatten() {
            let md = match e.metadata() {
                Ok(m) => m,
                Err(_) => continue,
            };
            if md.is_dir() {
                stack.push(e.path());
            } else {
                files += 1;
                bytes += md.len();
            }
        }
    }
    (files, bytes)
}

pub fn read_text(path: &Path) -> String {
    fs::read_to_string(path)
        .unwrap_or_default()
        .trim_start_matches('\u{feff}')
        .to_string()
}

pub fn read_ini(path: &Path, key: &str) -> Option<String> {
    for line in read_text(path).lines() {
        let t = line.split([';', '#']).next().unwrap_or("").trim();
        if t.is_empty() {
            continue;
        }
        if let Some((k, v)) = t.split_once('=') {
            if k.trim().eq_ignore_ascii_case(key) {
                return Some(v.trim().to_string());
            }
        }
    }
    None
}

pub fn set_ini(path: &Path, key: &str, value: &str) {
    let old = read_text(path);
    let mut lines: Vec<String> = old.lines().map(|s| s.to_string()).collect();
    let mut done = false;
    for l in lines.iter_mut() {
        let code = l.split([';', '#']).next().unwrap_or("").trim().to_string();
        if let Some((k, _)) = code.split_once('=') {
            if k.trim().eq_ignore_ascii_case(key) {
                let comment = l
                    .find([';', '#'])
                    .map(|i| l[i..].to_string())
                    .unwrap_or_default();
                *l = format!(
                    "{} = {}{}",
                    key,
                    value,
                    if comment.is_empty() {
                        String::new()
                    } else {
                        format!("  {}", comment)
                    }
                );
                done = true;
                break;
            }
        }
    }
    if !done {
        lines.push(format!("{} = {}", key, value));
    }
    if let Some(p) = path.parent() {
        let _ = fs::create_dir_all(p);
    }
    let _ = fs::write(path, lines.join("\r\n") + "\r\n");
}

pub fn remove_ini(path: &Path, key: &str) {
    if !path.exists() {
        return;
    }
    let old = read_text(path);
    let lines: Vec<String> = old
        .lines()
        .filter(|l| {
            let code = l.split([';', '#']).next().unwrap_or("").trim();
            match code.split_once('=') {
                Some((k, _)) => !k.trim().eq_ignore_ascii_case(key),
                None => true,
            }
        })
        .map(|s| s.to_string())
        .collect();
    if let Some(p) = path.parent() {
        let _ = fs::create_dir_all(p);
    }
    let _ = fs::write(path, lines.join("\r\n") + "\r\n");
}

pub fn copy_dir(src: &Path, dst: &Path) -> io::Result<u64> {
    let mut bytes = 0u64;
    fs::create_dir_all(dst)?;
    for e in fs::read_dir(src)? {
        let e = e?;
        let p = e.path();
        let to = dst.join(e.file_name());
        if p.is_dir() {
            bytes += copy_dir(&p, &to)?;
        } else {
            fs::copy(&p, &to)?;
            bytes += e.metadata().map(|m| m.len()).unwrap_or(0);
        }
    }
    Ok(bytes)
}

pub fn tail_lines(text: &str, n: usize) -> String {
    let lines: Vec<&str> = text.lines().collect();
    let start = lines.len().saturating_sub(n);
    lines[start..].join("\r\n")
}
