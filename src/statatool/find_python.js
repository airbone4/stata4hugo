import { execSync } from 'child_process';

/**
 * 在系統上尋找可用的 Python 直譯器（仿 find_stata.js）。
 *
 * 探測順序（找到即停）：
 *   1. opts_chunk.engine_path.python（使用者於 knitr 標頭或設定指定的路徑）
 *   2. 环境变量 PYTHON
 *   3. 各平台常見路徑 / 標準命令（py -3、python3、python、python.exe...）
 *
 * @param {object} [opts_chunk] - 可選；若提供且帶 engine_path.python 則優先使用
 * @returns {string} Python 可執行檔路徑，找不到回傳 ''
 */
export function find_python(opts_chunk = null) {
    // 1. 使用者指定的 engine_path 優先
    const manual = opts_chunk?.engine_path?.python
        || opts_chunk?.engine_path?.['python'];
    if (manual && isExecutable(manual)) return manual;

    // 2. 环境变量
    const envPath = process.env.PYTHON;
    if (envPath && isExecutable(envPath)) return envPath;

    // 3. 各平台標準候選
    const platform = process.platform;
    let candidates = [];
    if (platform === 'win32') {
        candidates = ['py', 'python', 'python3', 'python.exe'];
    } else {
        candidates = ['python3', 'python', '/usr/bin/python3', '/usr/local/bin/python3'];
    }

    for (const cmd of candidates) {
        const found = resolveCommand(cmd);
        if (found) return found;
    }

    return '';
}

function isExecutable(p) {
    try {
        // 用 <cmd> --version 探測是否為可用的 Python 直譯器
        execSync(`"${p}" --version`, { stdio: 'ignore' });
        return true;
    } catch {
        return false;
    }
}

function resolveCommand(cmd) {
    // Windows 的 py launcher：py -3 --version
    if (cmd === 'py' && process.platform === 'win32') {
        try {
            execSync('py -3 --version', { stdio: 'ignore' });
            return 'py';
        } catch {
            return '';
        }
    }
    try {
        execSync(`${cmd} --version`, { stdio: 'ignore' });
        return cmd;
    } catch {
        return '';
    }
}