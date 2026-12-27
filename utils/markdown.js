// utils/markdown.js
const katexMini = require('@rojer/katex-mini');

const renderMathInText =
  katexMini.renderMathInText ||
  (katexMini.default && katexMini.default.renderMathInText);

function normalizeNodes(nodes) {
  if (!Array.isArray(nodes)) return [];
  return nodes.map(n => {
    if (!n) return { type: 'text', text: '' };
    if (n.text !== undefined && !n.name && !n.children) {
      return { type: 'text', text: String(n.text) };
    }
    const attrs = n.attrs || n.attributes || {};
    const children = n.children ? normalizeNodes(n.children) : [];
    return { name: n.name || 'span', attrs, children };
  });
}

const COLOR_STYLES = {
  '[红]': 'background-color:rgba(254,226,226,0.75); color:#b91c1c;',
  '[蓝]': 'background-color:rgba(224,242,254,0.75); color:#0369a1;',
  '[绿]': 'background-color:rgba(220,252,231,0.75); color:#15803d;',
  '[黄]': 'background-color:rgba(254,240,138,0.75); color:#854d0e;'
};

// 只处理普通文本：图片、加粗（不处理颜色，颜色由外层分段传 style）
function processTextNodes(nodes, colorStyle) {
  const out = [];
  for (const node of nodes) {
    if (node.type === 'text' && typeof node.text === 'string') {
      let text = node.text;
      const imgParts = text.split(/(!\[.*?\]\(.*?\))/g);
      for (let k = 0; k < imgParts.length; k++) {
        let segment = imgParts[k];
        if (!segment) continue;
        const imgMatch = segment.match(/^!\[(.*?)\]\((.*?)\)$/);
        if (imgMatch) {
          const imgNode = {
            name: 'img',
            attrs: { src: imgMatch[2], style: 'max-width:100%; border-radius:8px; margin:10px 0; display:block;' },
            children: []
          };
          out.push(colorStyle ? wrapStyle(imgNode, colorStyle) : imgNode);
          continue;
        }
        const boldParts = segment.split(/\*\*(.*?)\*\*/g);
        for (let i = 0; i < boldParts.length; i++) {
          let p = boldParts[i];
          if (!p) continue;
          if (i % 2 === 1) {
            const strongNode = { name: 'strong', attrs: {}, children: [{ type: 'text', text: p }] };
            out.push(colorStyle ? wrapStyle(strongNode, colorStyle) : strongNode);
          } else {
            p = p.replace(/^#{1,6}\s*/gm, '').replace(/^[-*]\s+/, '');
            if (p) {
              const textNode = { type: 'text', text: p };
              out.push(colorStyle ? wrapStyle(textNode, colorStyle) : textNode);
            }
          }
        }
      }
    } else if (node.children) {
      out.push({ ...node, children: processTextNodes(node.children, colorStyle) });
    } else {
      out.push(node);
    }
  }
  return out;
}

function wrapStyle(node, colorStyle) {
  return {
    name: 'span',
    attrs: { style: 'display:inline-block; max-width:100%; ' + colorStyle + ' padding:2rpx 6rpx; border-radius:6rpx;' },
    children: [node]
  };
}

function renderFormulaNodes(latex, displayMode, isStandaloneLine, colorStyle) {
  try {
    if (typeof renderMathInText === 'function') {
      const nodes = renderMathInText(`$$${latex}$$`, {
        delimiters: [
          { left: '$$', right: '$$', display: true },
          { left: '$', right: '$', display: false }
        ],
        throwOnError: false
      });
      const normalized = normalizeNodes(nodes);
      const compactStyle = 'font-size:1em; line-height:1.4; vertical-align:middle;';

      if (isStandaloneLine) {
        const formula = {
          name: 'div',
          attrs: { style: 'display:block; text-align:center; margin:8rpx 0; ' + compactStyle },
          children: normalized
        };
        if (colorStyle) {
          return [{
            name: 'div',
            attrs: { style: 'text-align:center; margin:6rpx 0;' },
            children: [{
              name: 'span',
              attrs: { style: 'display:inline-block; ' + colorStyle + ' padding:4rpx 12rpx; border-radius:8rpx;' },
              children: [formula]
            }]
          }];
        }
        return [formula];
      }

      const inlineFormula = {
        name: 'span',
        attrs: { style: compactStyle + ' display:inline-block;' },
        children: normalized
      };
      return [colorStyle ? wrapStyle(inlineFormula, colorStyle) : inlineFormula];
    }
  } catch (e) {
    console.warn('renderMathInText 失败:', e);
  }
  return [{ type: 'text', text: latex }];
}

// 解析一段文本（可能含公式占位符），按颜色标签分段，每段局部染当前颜色
function parseSegmentWithColor(text, formulas, colorStyle, isStandaloneLine) {
  const nodes = [];
  const tokenRe = /\u0001F(\d+)\u0001/g;
  let lastIndex = 0;
  let match;

  while ((match = tokenRe.exec(text)) !== null) {
    if (match.index > lastIndex) {
      const textPart = text.slice(lastIndex, match.index);
      if (textPart) nodes.push(...processTextNodes([{ type: 'text', text: textPart }], colorStyle));
    }
    const idx = Number(match[1]);
    const f = formulas[idx];
    if (f) {
      nodes.push(...renderFormulaNodes(f.latex, f.display, isStandaloneLine, colorStyle));
    }
    lastIndex = tokenRe.lastIndex;
  }
  if (lastIndex < text.length) {
    const tail = text.slice(lastIndex);
    if (tail) nodes.push(...processTextNodes([{ type: 'text', text: tail }], colorStyle));
  }
  return nodes;
}

function parseMarkdown(markdown) {
  if (!markdown) return [];
  const formulas = [];
  let s = String(markdown);

  s = s.replace(/\$\$([\s\S]*?)\$\$/g, (m, inner) => {
    const i = formulas.length;
    formulas.push({ latex: inner.trim(), display: true });
    return `\u0001F${i}\u0001`;
  });
  s = s.replace(/\\\[([\s\S]*?)\\\]/g, (m, inner) => {
    const i = formulas.length;
    formulas.push({ latex: inner.trim(), display: true });
    return `\u0001F${i}\u0001`;
  });
  s = s.replace(/\$([^\$\n]+?)\$/g, (m, inner) => {
    const i = formulas.length;
    formulas.push({ latex: inner.trim(), display: false });
    return `\u0001F${i}\u0001`;
  });
  s = s.replace(/\\\(([\s\S]*?)\\\)/g, (m, inner) => {
    const i = formulas.length;
    formulas.push({ latex: inner.trim(), display: false });
    return `\u0001F${i}\u0001`;
  });

  const rawLines = s.split('\n');
  const resultNodes = [];

  for (let li = 0; li < rawLines.length; li++) {
    let line = rawLines[li];
    if (line.trim() === '') continue;

    // 独立公式行判断（去掉颜色标签后判断）
    const stripped = line.replace(/\[红\]|\[蓝\]|\[绿\]|\[黄\]/g, '').trim();
    const ph = stripped.match(/\u0001F(\d+)\u0001/g) || [];
    const isOnlyFormula = ph.length === 1 && stripped.replace(/\s/g, '') === ph[0];

    // 按颜色标签切段：普通段 / 颜色段交替
    const parts = line.split(/(\[红\]|\[蓝\]|\[绿\]|\[黄\])/g);
    const lineNodes = [];
    let colorStyle = '';

    for (let p = 0; p < parts.length; p++) {
      const seg = parts[p];
      if (!seg) continue;
      if (COLOR_STYLES[seg]) {
        colorStyle = COLOR_STYLES[seg];
        continue;
      }
      // seg 是内容段，按当前 colorStyle 局部渲染；随后清空颜色，避免影响后续段
      const segNodes = parseSegmentWithColor(seg, formulas, colorStyle, isOnlyFormula);
      lineNodes.push(...segNodes);
      colorStyle = '';
    }

    if (lineNodes.length === 0) continue;

    resultNodes.push({
      name: 'div',
      attrs: { style: isOnlyFormula ? 'margin:4rpx 0;' : 'margin:4rpx 0; line-height:1.6;' },
      children: lineNodes
    });
  }

  return resultNodes;
}

module.exports = { parseMarkdown };