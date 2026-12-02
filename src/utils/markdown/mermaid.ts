let mermaidPromise: Promise<typeof import("mermaid").default> | null = null;

function loadMermaid() {
  if (!mermaidPromise) {
    mermaidPromise = import("mermaid").then((mod) => {
      const api = mod.default;
      api.initialize({ startOnLoad: false });
      return api;
    });
  }
  return mermaidPromise;
}

/** 容器里没有未渲染的 mermaid 节点时不加载库。 */
export async function renderMermaid(root: ParentNode | null | undefined) {
  if (!root) return;
  const nodes = root.querySelectorAll<HTMLElement>(
    ".mermaid:not([data-processed])",
  );
  if (nodes.length === 0) return;
  const api = await loadMermaid();
  await api.run({ nodes });
}
