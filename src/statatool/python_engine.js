import fs from 'fs';
import path from 'path';
import { spawnSync } from 'child_process';

/**
 * Python 引擎：把 chunk 程式碼寫成 .py 後交給直譯器執行（仿 stata_engine.js）。
 *
 * 與 stata_engine.js 的差異：Python 沒有開機訊息需要切除，
 * 因此不引入 pre/post log 標記，直接取回 stdout/stderr。
 *
 * 圖形自動抽取：chunk 若有 import matplotlib 並畫圖，引擎注入的
 * 守衛式 post 碼會把開著的 figure 存成 SVG（標記為 `<<- img ->>`），
 * 由本引擎抽進 imglist 回傳；沒用到 matplotlib 時完全零影響。
 *
 * @param {Object} options - chunk 選項
 * @param {string} options.workdir - chunk 所在工作目錄
 * @param {string} [options.imgdir] - 圖形輸出目錄（knitr 由 parseIO 提供）
 * @param {Object|string} options.engine_path - engine_path.python 或字串路徑
 * @param {string|string[]} [options.engine_opts] - 額外的直譯器參數（如 "-u"）
 * @returns {{ code: string[], output: string, imglist: string[], error: string }}
 */
export async function python_engine(options) {
    const code = Array.isArray(options.code) ? options.code.join('\n') : String(options.code ?? '');
    const workdir = options.workdir || process.cwd();

    const enginePath = typeof options.engine_path === 'object'
        ? options.engine_path.python
        : options.engine_path;
    if (!enginePath) {
        return {
            code: options.code || [],
            output: '',
            imglist: [],
            error: '找不到 Python 直譯器：請設定 opts_chunk.engine_path.python 或安裝 Python'
        };
    }

    // chunk 程式碼以 UTF-8 寫檔，避免中文註解在 Windows 上報編碼錯誤
    const pyFile = path.join(workdir, `${randomName('python')}.py`);
    // 圖形抽取：使用者碼在前、工具 post 在後；post 全部包在 try/except，
    // 不污染輸出也不影響 exit code（imglist 只在實際存檔時才有意義）
    const imgdir = options.imgdir || workdir;
    const script = code + '\n' + PYPLOT_POST.replace('__IMGDIR__', imgdir.replace(/\\/g, '/'));
    fs.writeFileSync(pyFile, script, { encoding: 'utf8' });

    const engineOpts = typeof options.engine_opts === 'object'
        ? options.engine_opts.python
        : options.engine_opts;
    // engine_opts 可能是字串（"-u"）或陣列
    const extraArgs = Array.isArray(engineOpts)
        ? engineOpts
        : typeof engineOpts === 'string' && engineOpts.trim() !== ''
            ? engineOpts.trim().split(/\s+/)
            : [];

    try {
        const res = spawnSync(enginePath, [...extraArgs, pyFile], {
            cwd: workdir,
            encoding: 'utf8',
            maxBuffer: 32 * 1024 * 1024
        });

        // 統一換行；先抽出 post 碼印出的 `<<- img ->>` 標記列，再從輸出移除
        const rawOutput = ((res.stdout || '') + (res.stderr || ''))
            .replace(/\r\n|\r/g, '\n');
        const imglist = [];
        const keptLines = [];
        for (const line of rawOutput.split('\n')) {
            const m = /^<<- img ->> (.+)$/.exec(line);
            if (m) imglist.push(m[1].trim());
            else keptLines.push(line);
        }
        // 尾端多餘空白移除
        const output = keptLines.join('\n').replace(/\s+$/, '');

        return {
            code: options.code || [],
            output,
            imglist,
            error: res.error
                ? String(res.error.message || res.error)
                : (res.status !== 0 ? `Python 執行失敗 (exit ${res.status})` : '')
        };
    } finally {
        if (fs.existsSync(pyFile)) {
            fs.unlinkSync(pyFile);
        }
    }
}

function randomName(prefix) {
    return `${prefix}_${Math.random().toString(36).substring(2, 10)}`;
}

// matplotlib 圖形抽取的 post 碼（append 在使用者 chunk 之後執行）。
// 守衛設計：先查 sys.modules，使用者沒 import pyplot 時連 import 都不做
// （避免冷啟動延遲與潛在 hang）；有 import 時把開著的 figure 存檔，
// 所有例外都吞掉，確保不影響使用者輸出與 exit code。
// 副檔名取 canvas 預設格式，Agg 後端支援 SVG/PNG。
const PYPLOT_POST = `
try:
    import os as __hos, sys as __hsys, warnings as __hwarn
    if 'matplotlib.pyplot' in __hsys.modules:
        import matplotlib.pyplot as __hplt
        __hdir = '__IMGDIR__'
        if not __hos.path.isdir(__hdir):
            __hos.makedirs(__hdir, exist_ok=True)
        for __hi, __hnum in enumerate(__hplt.get_fignums()):
            __hfig = __hplt.figure(__hnum)
            # get_default_filetype() 回傳不帶點的 'svg'/'png'，补点组成副档名
            __hext = '.' + __hfig.canvas.get_default_filetype()
            __hpath = __hos.path.join(__hdir, '_fig%d%s' % (__hi, __hext))
            # 工具自身的警告（如字型缺 CJK glyph）不進使用者輸出
            with __hwarn.catch_warnings():
                __hwarn.simplefilter('ignore')
                __hfig.savefig(__hpath, bbox_inches='tight')
            print('<<- img ->> ' + __hpath)
        __hplt.close('all')
except Exception:
    pass
`;