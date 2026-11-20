/**
 * Obsidian 的提示框写法：
 *
 *   > [!summary] 一句话结论
 *   > 正文……
 *
 * 渲染成带标题的彩色框。类型（summary / abstract / info / note / warning…）决定颜色，
 * 样式在 styles/post.css 的 .callout 部分。必须排在 remark-breaks 之前。
 */
const HEAD = /^\[!([a-zA-Z]+)\][+-]?[ \t]*([^\n]*)(?:\n|$)/;

export default function remarkCallout() {
  const walk = (node) => {
    if (!node.children) return;
    for (const child of node.children) {
      walk(child);
      if (child.type !== 'blockquote') continue;
      const para = child.children[0];
      const first = para?.type === 'paragraph' ? para.children[0] : null;
      const m = first?.type === 'text' ? first.value.match(HEAD) : null;
      if (!m) continue;
      const type = m[1].toLowerCase();
      first.value = first.value.slice(m[0].length);
      if (first.value === '') para.children.shift();
      if (para.children.length === 0) child.children.shift();
      child.children.unshift({
        type: 'paragraph',
        data: { hProperties: { className: ['callout-title'] } },
        children: [{ type: 'text', value: m[2].trim() || type[0].toUpperCase() + type.slice(1) }],
      });
      child.data = { ...child.data, hProperties: { className: ['callout', `callout-${type}`] } };
    }
  };
  return walk;
}
