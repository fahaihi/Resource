/** 把段落内的单个换行渲染成换行（与 Obsidian 的显示一致），这样从 Obsidian 拿来的笔记不用改。 */
export default function remarkBreaks() {
  const walk = (node) => {
    if (!node.children) return;
    node.children = node.children.flatMap((child) => {
      if (child.type !== 'text' || !child.value.includes('\n')) {
        walk(child);
        return [child];
      }
      return child.value.split(/\r?\n/).flatMap((line, i) =>
        i === 0 ? [{ type: 'text', value: line }] : [{ type: 'break' }, { type: 'text', value: line }],
      );
    });
  };
  return walk;
}
