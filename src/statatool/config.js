 
const out_prefix_img = "_"

// knitr 與 dostata 共用的 chunk 設定容器；放這裡可避免兩邊互相 import
const opts_chunk = {
  echo: true,
  eval: true,
  results: 'show'
};
const lang_chunk = {};
 
 

export {
    out_prefix_img,
    opts_chunk,
    lang_chunk
};


