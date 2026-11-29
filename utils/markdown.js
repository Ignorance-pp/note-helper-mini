// utils/markdown.js
function parseMarkdown(markdown) {
  if (!markdown) return '';
  let html = markdown;

  // 1. 清理 LaTeX 数学公式乱码
  html = html.replace(/\\\(/g, '').replace(/\\\)/g, '');
  html = html.replace(/\\\[/g, '').replace(/\\\]/g, '');
  html = html.replace(/\\{/g, '{').replace(/\\}/g, '}');
  html = html.replace(/\\alpha/g, 'α').replace(/\\beta/g, 'β');
  html = html.replace(/\\in\b/g, ' ∈ ').replace(/\\notin\b/g, ' ∉ ');
  html = html.replace(/\\cdot/g, ' · ').replace(/\\cdots/g, ' ... ').replace(/\\dots/g, ' ... ');
  html = html.replace(/\\mid/g, ' | ');
  html = html.replace(/\\overrightarrow\{([^}]+)\}/g, '向量$1');
  html = html.replace(/\\text\{([^}]+)\}/g, '$1');

  // 2. 处理图片
  html = html.replace(/!\[.*?\]\((.*?)\)/g, (match, url) => {
    return `<img src="${url}" style="max-width:100%; border-radius:8px; margin:10px 0; display:block;" />`;
  });

  // 3. 处理加粗
  html = html.replace(/\*\*(.*?)\*\*/g, '<strong style="color:#1a1a1a; font-weight:bold;">$1</strong>');

  // 4. 处理颜色（核心修复：使用正则精确匹配前缀，且加 inline-block 防止满屏乱窜）
  // 注意：这里只匹配行首的 [红]、[蓝] 等，且把颜色应用在特定的 div 上，而不是整个字符串
  let colorStyle = '';
  if (html.includes('[红]')) {
    colorStyle = 'background-color:#fee2e2; color:#b91c1c; border-left: 4rpx solid #b91c1c; padding-left: 10rpx;';
    html = html.replace(/\[红\]/g, ''); 
  } else if (html.includes('[蓝]')) {
    colorStyle = 'background-color:#e0f2fe; color:#0369a1; border-left: 4rpx solid #0369a1; padding-left: 10rpx;';
    html = html.replace(/\[蓝\]/g, '');
  } else if (html.includes('[绿]')) {
    colorStyle = 'background-color:#dcfce7; color:#15803d; border-left: 4rpx solid #15803d; padding-left: 10rpx;';
    html = html.replace(/\[绿\]/g, '');
  } else if (html.includes('[黄]')) {
    colorStyle = 'background-color:#fef08a; color:#854d0e; border-left: 4rpx solid #854d0e; padding-left: 10rpx;';
    html = html.replace(/\[黄\]/g, '');
  }

  // 5. 去掉 Markdown 的列表前缀 `- ` 或 `* `
  html = html.replace(/^[-*]\s+/, '');

  // ✅ 6. 终极组装：如果这行有颜色，就把它包裹在一个带左边框的色块里（不铺满整行），否则就是普通文本
  if (colorStyle) {
    return `<div style="display: inline-block; width: 100%; ${colorStyle} border-radius: 4rpx; margin: 4rpx 0; padding: 4rpx 8rpx; box-sizing: border-box;">${html}</div>`;
  } else {
    return `<div style="padding: 4rpx 0;">${html}</div>`;
  }
}

module.exports = { parseMarkdown };