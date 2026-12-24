/** New array with the item at `from` moved to `to`. Out-of-range or same-slot moves change nothing. */
function moveItem<T>(list: readonly T[], from: number, to: number): T[] {
  const copy = [...list];
  if (from === to || from < 0 || to < 0 || from >= copy.length || to >= copy.length) return copy;
  const [item] = copy.splice(from, 1);
  copy.splice(to, 0, item as T);
  return copy;
}

/** Screen-reader sentence for a move; `index` is 0-based. */
function describeMove(label: string, index: number, total: number): string {
  return `${label} movido a la posición ${index + 1} de ${total}`;
}

export { moveItem, describeMove };
