// utils/markdown.js
function parseMarkdown(markdown) {
  if (!markdown) return '';
  let html = markdown;

  // =========================================================
  // 1. 彻底清理 LaTeX 数学公式乱码
  // =========================================================
  html = html.replace(/\\\(/g, '').replace(/\\\)/g, '');
  html = html.replace(/\\\[/g, '').replace(/\\\]/g, '');
  html = html.replace(/\\{/g, '{').replace(/\\}/g, '}');
  
  html = html.replace(/\\alpha/g, 'α').replace(/\\beta/g, 'β');
  html = html.replace(/\\in\b/g, ' ∈ ').replace(/\\notin\b/g, ' ∉ ');
  html = html.replace(/\\cdot/g, ' · ').replace(/\\cdots/g, ' ... ').replace(/\\dots/g, ' ... ');
  html = html.replace(/\\mid/g, ' | ');
  html = html.replace(/\\overrightarrow\{([^}]+)\}/g, '向量$1');
  html = html.replace(/\\text\{([^}]+)\}/g, '$1');

  // =========================================================
  // 2. 处理换行符
  // =========================================================
  html = html.replace(/\n/g, '<br/>');

  // =========================================================
  // 3. 处理图片
  // =========================================================
  html = html.replace(/!\[.*?\]\((.*?)\)/g, (match, url) => {
    return `<img src="${url}" style="max-width:100%; border-radius:8px; margin:10px 0; display:block;" />`;
  });

  // =========================================================
  // 4. 处理无序列表 (同时实现多级缩进 和 荧光笔高亮)
  // =========================================================
  // 匹配：- 或者 * 开头，允许前后有 **，允许有缩进
  html = html.replace(/^(\s*)(?:\*\*)?[-*]\s+(.*?)(?:\*\*)?(<br\/>|$)/gm, (match, spaces, content, br) => {
    const indentLevel = spaces.length >= 2 ? Math.floor(spaces.length / 2) : 0;
    const marginLeft = indentLevel * 24; 
    
    // 💡 荧光笔高亮逻辑：如果内容包含公式特征、或者冒号后面的内容，我们用 <mark> 高亮
    let formattedContent = content;
    
    // 对列表里的内容统一做加粗处理
    formattedContent = formattedContent.replace(/\*\*(.*?)\*\*/g, '<strong style="color:#1a1a1a;">$1</strong>');
    
    // 如果包含等号(=) 或 属于或不属于(∈/∉)，就视为重点，加上蓝色荧光笔背景
    if (content.includes('=') || content.includes('∈') || content.includes('∉')) {
        formattedContent = `<mark style="background-color:#e0f2fe; color:#0369a1; padding:2px 6px; border-radius:4px;">${formattedContent}</mark>`;
    }

    // 第一级（无缩进）当作大标题
    if (indentLevel === 0) {
      return `<div style="margin-top:14px; margin-bottom:8px; font-weight:bold; color:#1a1a1a; font-size:16px;">
        ${formattedContent}
      </div>`;
    } else {
      // 第二级及以下：带蓝点
      return `<div style="margin-bottom:8px; margin-left:${marginLeft}px; padding-left:18px; position:relative; color:#374151; line-height:1.6; font-size:15px;">
        <span style="position:absolute; left:0; top:2px; color:#1166db; font-weight:bold; font-size:18px;">•</span>
        ${formattedContent}
      </div>`;
    }
  });

  // =========================================================
  // 5. 处理普通正文中的数学公式（比如不在列表里的公式，也加上荧光笔）
  // =========================================================
  // 简单粗暴地将类似 A = {x | x...} 这种独立的公式标记出来
  html = html.replace(/([A-Za-z0-9_]+\s*=\s*\{[^\}]+\})/g, '<mark style="background-color:#e0f2fe; color:#0369a1; padding:2px 6px; border-radius:4px;">$1</mark>');

  // 6. 兜底处理剩下的普通加粗
  html = html.replace(/\*\*(.*?)\*\*/g, '<strong style="color:#1a1a1a;">$1</strong>');

  return html;
}

module.exports = { parseMarkdown };