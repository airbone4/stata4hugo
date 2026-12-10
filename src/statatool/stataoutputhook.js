/**
 * Hook function for processing Stata output
 * @param {string[]} output - The output lines to process
 * @param {Object} options - Configuration options
 * @returns {string[]} - Processed output
 */
export function stataoutput(output, options) {
    console.log(`\n${options.engine} output from chunk ${options.label}`);

    if (options.engine === 'stata') {
        let lines = Array.isArray(output) ? output : output.split('\n');

        // Remove "running profile.do"
        lines = lines.map(line => {
            return line.replace(/^\.?\s*[Rr]unning\s.*profile\.do/, '');
        });
        // Remove "end of dofile"
        lines = lines.map(line => {
            return line.replace(/^\.?\s*end of do-file/, '');
        });

        // cleanlog 不顯式關閉時，清除 Stata 回顯的續行標記「>」與程式行號前綴「  1.」
        // （只去標記、不刪行，回顯內容與縮排保留）
        if (options.cleanlog !== false) {
            lines = lines.map(line =>
                line.replace(/^\s+\d+\./, '').replace(/^>/, '')
            );
        }

        // Ensure trailing blank line
        if (lines.length > 0 && lines[lines.length - 1] !== '') {
            lines.push('');
        }

        // Remove blank lines at the top
        let firstTextLine = lines.findIndex(line => /[a-zA-Z0-9]/.test(line));
        if (firstTextLine > 0) {
            lines = lines.slice(firstTextLine);
        }

        return lines;
    }

    // For non-Stata output, return as is
    return Array.isArray(output) ? output : output.split('\n');
}
