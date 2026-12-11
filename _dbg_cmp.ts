// 對照用：把 1 統計圖表.markdown 的每個 chunk 跑過，與檔內原有 output 區塊逐字比較
import * as fs from 'fs';
import * as path from 'path';
import { knitr } from './src/statatool/index.js';

const doc = process.argv[2] || 'D:\\temp\\statabasic\\content\\一般\\1 統計圖表.markdown';
const workdir = path.dirname(doc);
const text = fs.readFileSync(doc, 'utf8').replace(/\r\n/g, '\n');

const re = /^```{stata[^\n]*\n([\s\S]*?)^```/gm;
const origre = /<!-- stata-output-start -->\n([\s\S]*?)<!-- stata-output-end -->/g;

const chunks: string[] = [];
const originals: string[] = [];
let m: RegExpExecArray | null;
while ((m = re.exec(text))) chunks.push(m[1]);
while ((m = origre.exec(text))) originals.push(m[1]);

let allok = true;
for (let i = 0; i < chunks.length; i++) {
  const headerline = text.slice(0, chunks.length ? text.indexOf(chunks[i]) : 0);
  const hdrs = [...text.matchAll(/^```{stata([^\n]*)$/gm)].map(x => x[1]);
  const parsed = (knitr as any).knit_hooks['output:stata'];
  const engine = (knitr as any).knit_engines['stata'];
  const result = await engine(chunks[i], {
    ...(knitr as any).opts_chunk,
    ...{ workdir, imgdir: path.join(workdir, path.basename(doc).replace(/\..*$/, '') + '.files') },
    engineName: 'stata',
    header: hdrs[i],
  });
  const rst: string = parsed(result, { engineName: 'stata', workdir, imgdir: path.join(workdir, path.basename(doc).replace(/\..*$/, '') + '.files') });
  // 取出 text 部分（expand 區塊内的 code fence）
  const code = /```stata\n([\s\S]*?)\n```/.exec(rst)?.[1] ?? '';
  const hasimg = /!\[\]\(/.test(rst);
  const origfull = (originals[i] ?? '').replace(/\r\n/g, '\n');
  const orig = /```stata\n([\s\S]*?)\n```/.exec(origfull)?.[1] ?? origfull;
  const same = code.trim() === orig.trim();
  if (!same) allok = false;
  console.log(`chunk ${i + 1}: 文字${same ? '相同' : '不同'} 圖片:${hasimg} 行數 new=${code.split('\n').length} orig=${orig.split('\n').length}`);
  if (!same) {
    fs.writeFileSync(`_out_diff${i + 1}.txt`, `--- new ---\n${code}\n--- orig ---\n${orig}\n`);
  }
}
console.log(allok ? '全部相同' : '有差異');
