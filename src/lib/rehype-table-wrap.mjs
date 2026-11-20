/** 给 Markdown 表格套一层可横向滚动的容器，宽表格在手机上不会撑破页面。 */
export default function rehypeTableWrap() {
  const walk = (node) => {
    if (!node.children) return;
    node.children = node.children.map((child) => {
      if (child.type === 'element' && child.tagName === 'table') {
        return {
          type: 'element',
          tagName: 'div',
          properties: { className: ['table-wrap'] },
          children: [child],
        };
      }
      walk(child);
      return child;
    });
  };
  return walk;
}
