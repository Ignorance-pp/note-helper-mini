// utils/markdown.js
function parseMarkdown(markdown) {
  if (!markdown) return '';
  let html = markdown;

  // 1. 清理 LaTeX 公式乱码
  html = html.replace(/\\\(/g, '').replace(/\\\)/g, '');
  html = html.replace(/\\\[/g, '').replace(/\\\]/g, '');
  html = html.replace(/\\{/g, '{').replace(/\\}/g, '}');
  html = html.replace(/\\alpha/g, 'α').replace(/\\beta/g, 'β');
  html = html.replace(/\\in\b/g, ' ∈ ').replace(/\\notin\b/g, ' ∉ ');
  html = html.replace(/\\cdot/g, ' · ').replace(/\\cdots/g, ' ... ').replace(/\\dots/g, ' ... ');
  html = html.replace(/\\mid/g, ' | ');
  html = html.replace(/\\overrightarrow\{([^}]+)\}/g, '向量$1');
  html = html.replace(/\\text\{([^}]+)\}/g, '$1');

  // ✅ 2. 找回图片渲染（加上这一大段）
  html = html.replace(/!\[.*?\]\((.*?)\)/g, (match, url) => {
    return `<img src="${url}" style="max-width:100%; border-radius:8px; margin:10px 0; display:block;" />`;
  });

  // 3. 处理加粗
  html = html.replace(/\*\*(.*?)\*\*/g, '<strong style="color:#1a1a1a; font-weight:bold;">$1</strong>');

  // 4. 处理行内颜色标签
  if (html.includes('[红]')) {
    html = `<span style="background-color:#fee2e2; color:#b91c1c; padding:2px 6px; border-radius:4px;">${html.replace('[红]', '')}</span>`;
  } else if (html.includes('[蓝]')) {
    html = `<span style="background-color:#e0f2fe; color:#0369a1; padding:2px 6px; border-radius:4px;">${html.replace('[蓝]', '')}</span>`;
  } else if (html.includes('[绿]')) {
    html = `<span style="background-color:#dcfce7; color:#15803d; padding:2px 6px; border-radius:4px;">${html.replace('[绿]', '')}</span>`;
  }

  // 5. 去掉 Markdown 列表前缀 `- `
  html = html.replace(/^[-*]\s+/, '');

  return html;
}

module.exports = { parseMarkdown };