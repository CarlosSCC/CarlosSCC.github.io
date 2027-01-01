function escapeHtml(value) {
  return value
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
}

function convertMermaidBlocks(node) {
  if (!Array.isArray(node.children)) return;

  for (let index = 0; index < node.children.length; index += 1) {
    const child = node.children[index];
    if (child.type === 'code' && child.lang === 'mermaid') {
      const title = /(?:^|\s)title="([^"]+)"/.exec(child.meta ?? '')?.[1];
      const caption = title
        ? `<figcaption>${escapeHtml(title)}</figcaption>`
        : '';
      child.type = 'html';
      child.value = `<figure class="diagram"><span class="diagram-hint">Scroll horizontally to read the full diagram.</span><pre class="mermaid" tabindex="0">${escapeHtml(child.value)}</pre>${caption}</figure>`;
      delete child.lang;
      delete child.meta;
      continue;
    }
    convertMermaidBlocks(child);
  }
}

export default function remarkMermaid() {
  return (tree) => convertMermaidBlocks(tree);
}
