// Main entry point for the Statamarkdown package
import { find_stata } from './find_stata.js';
import { find_python } from './find_python.js';
import { stata_engine } from './stata_engine.js';
import { stataoutput } from './stataoutputhook.js';
import {out_prefix_img } from './config.js'
import { doStata ,getStataPath} from './dostata.js';
import { doPython, initPython } from './dopython.js';
import * as knitr from './knitr.js'
import  {parseIO,imageToDataUrl,getUniqueFilenameSync} from './common.js'
//import { stata_collectcode } from './stata_collectcode.js';
// Python 直譯器探測：與 dostata.js 的頂層自動探測對應，由入口明確呼叫
initPython();

export {
    find_stata,
    find_python,
    stata_engine,
    stataoutput,
    doStata,
    getStataPath,
    doPython,
    initPython,
    knitr,
    parseIO,
    getUniqueFilenameSync,
    out_prefix_img
    //stata_collectcode
};
