// History belongs to the mounted dialogue element; it is released with the view.
const recent = new WeakMap<Element, { latest: string; previous: string }>();

export function showRecentDialogue(element: Element, value: string): void {
  const latest = value.trim();
  if (!latest) {
    if (element.textContent) element.replaceChildren();
    recent.delete(element);
    return;
  }
  const old = recent.get(element);
  if (old?.latest === latest) return;
  const initial = element.textContent?.trim() ?? '';
  const previous = old?.latest ?? initial;
  const retained = previous !== latest ? previous : '';
  const row = (text: string, cls: string) => {
    const node = element.ownerDocument.createElement('span');
    node.className = cls;
    node.textContent = text;
    return node;
  };
  element.replaceChildren(...(retained ? [row(retained, 'gtb-dialogue-previous')] : []), row(latest, 'gtb-dialogue-latest'));
  recent.set(element, { latest, previous: retained });
}
