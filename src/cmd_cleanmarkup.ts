import * as vscode from 'vscode';
import * as path from 'path';
import * as fs from 'fs';

function formatMarkdownNewlines(text) {
  const parts = text.split(/(````[\s\(\S\)]*?````|```[\s\(\S\)]*?```|`[^`\r\n]+`)/g);

  return parts
    .map((part, index) => {
      if (index % 2 === 1) {
        return part;
      }

      const normalized = part.replace(/\r\n/g, '\n');

      // 逐行判斷，精準控制「段落接清單」要空行，但「清單接清單」不空行
      return normalized.replace(/(?<!\n)\n(?!\n)/g, (match, offset, str) => {
        // 取得換行前的那一行與換行後的那一行
        const prevLine = str.slice(0, offset).split('\n').pop();
        const nextLine = str.slice(offset + 1).split('\n')[0];

        const isListOrQuote = (line) => /^\s*(?:>|-|\*|\+|\d+\.)\s/.test(line);

        // 只有「前後兩行都是清單或引用」時，才保留單換行（維持緊湊）
        if (isListOrQuote(prevLine) && isListOrQuote(nextLine)) {
          return '\n';
        }

        return '\n\n';
      });
    })
    .join('');
}
export function cmd_cleanmarkup() {
  // 1. 取得目前作用中的編輯器
  const editor = vscode.window.activeTextEditor;
  if (!editor) {
    return;
  }

  const document = editor.document;

  // 2. 取得使用者所有的選取範圍 (VS Code 支援多游標同時選取)
  const selections = editor.selections;

  // 3. 利用 editor.edit 同步執行所有的替換動作
  editor.edit(editBuilder => {
    selections.forEach(selection => {
      // 如果該選取範圍是空的（單純只是游標，沒有反白選取文字），就跳過
      if (selection.isEmpty) {
        return;
      }

      // 取得該選取範圍內的文字
      const selectedText = document.getText(selection);

      // 將 xx 替換為 aa (g 代表全域替換該範圍內的所有 xx)
      let updatedText = selectedText.replace(/\\\(/g, '$');
      updatedText = updatedText.replace(/\\\(/g, '$');
      updatedText = updatedText.replace(/\\\)/g, '$');
      updatedText = updatedText.replace(/• /g, '- ');
      const pattern = /您的|你的|為您|我們|完美|我|您|你|完美/g;
      updatedText = updatedText.replace(pattern, '');

      //updatedText = updatedText.replace(/α/g,'\\alpha')
      updatedText = updatedText.replace(/(\$\$?)(.*?)\1/gs, (match, delimiter, content) => {
        // 將內容中的所有 "\ " 替換為 " "
        let otxt = content.replace(/\\ /g, ' ');
        otxt = otxt.replace(/\\\^/g, '\\hat');
        otxt = otxt.replace(/\\\=/g, '\\bar');

        return `${delimiter}${otxt}${delimiter}`;
      });


      const regex = /(cmd|powershell|python|R|r|stata|text|xml|json|javascript)[\r]?[\n]([\s\S]*?[\r]?[\n])請謹慎使用程式碼。/g;

      // 使用 replaceAll 進行代換
      // p0 是完整匹配的字串，p1 是第一個捕獲組 (Group 1)
      updatedText = updatedText.replaceAll(regex, (p0, p1, p2) => {
        return `\n\`\`\`${p1.trim()}\n${p2.trim()}\n\`\`\``;
      });
      //updatedText = updatedText.replace(/(?<!\n)\n(?!\n)/g, '\n\n');
      updatedText= formatMarkdownNewlines(updatedText)


      // 執行替換
      editBuilder.replace(selection, updatedText);
    });
  }).then(success => {
    if (success) {
      // 替換成功後的提示（選填）
      vscode.window.showInformationMessage('選取範圍轉換完畢！');
    }
  });
}