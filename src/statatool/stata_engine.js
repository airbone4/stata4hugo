import fs from 'fs';
import path from 'path';
import os from 'os';
import { execSync } from 'child_process';


function tempfile(pattern, fileext) {
  return path.join(
    '.',
    `${pattern}_${Math.random().toString(36).substring(2)}${fileext}`
  );
}
// 切除 pre 標記之前的內容（Stata 開機訊息、adopath、set linesize 等）
// 找不到標記時保留整段 log，不再默默當做已切除
function cutPre(atxt) {
  let lines = atxt.split('\n')
  const regex = /<<- pre ->>/;

  const aend = lines.findIndex(line => regex.test(line));
  if (aend === -1) {
    return lines;
  }
  return lines.slice(aend + 1)
}

/**
 * Stata engine for processing code blocks
 * @param {Object} options - Configuration options (Plain Object)
 * @returns {Promise<Object>} - Engine output
 */
export async function stata_engine(options) {
  let imglist = []
  let doFile = options.savedo ?
    `${options.label}.do` :
    tempfile('stata', '.do');
  let logFile = doFile.replace(/\.do$/, '.log');

  let processedCode = options.code;
  const absoluteWorkDir = options.workdir;
  
  doFile = path.join(options.workdir, doFile);
  logFile = path.join(options.workdir, logFile);
  fs.writeFileSync(doFile, processedCode.join('\n'), { encoding: 'utf8' });

  const platform = process.platform;
  let cmdArgs;
  switch (platform) {
    case 'win32':
      cmdArgs = '/q /e do';
      break;
    case 'darwin':
      cmdArgs = '-q -e do';
      break;
    default:
      cmdArgs = '-q -b do';
  }

  const doFilePath = doFile;
  let command = `${cmdArgs} "${doFilePath}"`;

  if (options.engine_opts) {
    const engineOpts = typeof options.engine_opts === 'object' ?
      options.engine_opts[options.engine] :
      options.engine_opts;
    command = `${engineOpts} ${command} ${options.doargs || ''}`;
  }

  const enginePath = typeof options.engine_path === 'object' ?
    options.engine_path[options.engine] :
    options.engine_path;

  let output = '';

  if (options.eval !== false) {
    console.log(`running: ${enginePath} ${command}`);
    try {
      output = execSync(`"${enginePath}" ${command}`, {
        cwd: absoluteWorkDir,
        encoding: 'utf8'
      });
    } catch (error) {
      console.error('Stata 執行失敗:', error.message);
      throw error;
    }

    if (options.engine === 'stata' && fs.existsSync(logFile)) {
      let logContent = fs.readFileSync(logFile, 'utf8');
      logContent = logContent.replace(/\r\n|\r|\n/g, '\n')
      logContent = cutPre(logContent).join('\n')
      
      let regex = /<<- post ->>/;
      let lines = logContent.split('\n')

      const aend = lines.findIndex(line => regex.test(line));
      let postrst = '';
      if (aend === -1) {
        // 找不到 post 標記：可能 Stata 中途報錯中止 do 檔，postdo() 沒執行
        // 保留全部行當做使用者輸出，不再用 slice(-1) 丟掉最後一行
        logContent = lines.join('\n');
      } else {
        postrst = lines.slice(aend).join('\n');
        postrst = postrst.replace(/[\r]?\n>\s?/g, '');
        logContent = lines.slice(0, aend).join('\n');
      }
      output = logContent + output;
      //dddd1 影像抽取
      regex = /file\s+(.*?)\s+saved\s+as\s+SVG\s+format/gi;
      
      imglist = [...postrst.matchAll(regex)].map(match => match[1]);
    }
    
    if (!options.savedo) {
        fs.unlinkSync(doFile);
    }

    if (!options.savelog) {
        if (fs.existsSync(logFile)) 
          fs.unlinkSync(logFile);
    }

    return {
      code: options.code,
      imglist,
      output
    };
  }
}
