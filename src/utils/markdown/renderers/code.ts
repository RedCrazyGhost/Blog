import { highlightCode, safeLanguageClass } from "@/utils/markdown/highlight";

function wrapCodeBlock(preHtml: string): string {
  return `<div class="code-block"><button type="button" class="code-copy-btn" aria-label="复制代码" data-code-copy>复制</button>${preHtml}</div>`;
}

export const CodeRenderer = {
  code(code: string, infostring: string | undefined) {
    if (!infostring) return "";

    if (infostring.toLowerCase() === "mermaid") {
      return `<pre class="mermaid">${code}</pre>`;
    }

    const language = safeLanguageClass(infostring);
    const highlighted = highlightCode(code, infostring);
    return wrapCodeBlock(
      `<pre class="language-${language}"><code class="language-${language}">${highlighted}</code></pre>`,
    );
  },
};
