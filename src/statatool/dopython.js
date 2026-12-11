import { opts_chunk, lang_chunk } from './config.js';
import { python_engine } from './python_engine.js';
import { find_python } from './find_python.js';

// 與 dostata.js 一致：模組載入時自動探測直譯器並寫入共用 opts_chunk。
// 探測是同步的（execSync），但呼叫端可能在模組頂層 await 之前就需要路徑，
// 因此改為導出 initPython()，由入口（knitr.js / index.js）在載入後明確呼叫。
export function initPython() {
    const pythonexe = find_python(opts_chunk);
    if (pythonexe !== "") {
        // 用合併寫法，避免洗掉 dostata.js 已寫入的 stata 路徑
        opts_chunk['engine_path'] = { ...(opts_chunk['engine_path'] || {}), python: pythonexe };
    }
}

lang_chunk["python"] = {}

/**
 * 仿 doStata() 的 Python 封裝：合併 chunk 選項後呼叫 python_engine，
 * 統一回傳 { txt, imglist } 形狀，供 knitr 的 output hook 使用。
 *
 * @param {string|string[]} pythonCode - chunk 程式碼
 * @param {Object} chunkParam - 已合併 opts_chunk / ioenv 的 chunk 選項
 */
async function doPython(pythonCode, chunkParam = {}) {
    try {
        let chunkOpt;
        if (chunkParam instanceof Map) {
            chunkOpt = Object.fromEntries(chunkParam);
        } else {
            chunkOpt = { ...chunkParam };
        }

        chunkOpt = { ...opts_chunk, ...chunkOpt };
        // knitr.knit() 把程式碼當第一個參數傳入，chunkParam 內不含 code，
        // 这里显式放入，供 python_engine 读取（與 knit_engines['stata'] 同形）。
        chunkOpt.code = pythonCode;

        const rst = await python_engine(chunkOpt);

        // 失敗時把錯誤訊息放進 txt，避免下游靜默產生空白輸出區
        if (rst.error) {
            return {
                txt: `python 執行失敗：${rst.error}\n${rst.output}`.trim(),
                imglist: []
            };
        }

        return {
            txt: rst.output,
            imglist: rst.imglist || []
        };
    } catch (error) {
        const msg = error instanceof Error ? error.message : String(error);
        console.error('Error running python chunk:', error);
        return {
            txt: `python 執行失敗：${msg}`,
            imglist: []
        };
    }
}

export { doPython };