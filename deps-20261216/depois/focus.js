const attrSelector = (attr, value) => `[data-${attr}="${String(value).replace(/["\\]/g, "\\$&")}"]`;
export function focusSelector(el) {
  const first = el?.dataset && Object.entries(el.dataset)[0];
  if (!first)
    return null;
  return attrSelector(first[0].replace(/[A-Z]/g, (m) => `-${m.toLowerCase()}`), first[1]);
}
export function visibleOpener(root, attr, value) {
  return [...root.querySelectorAll(attrSelector(attr, value))].find((e) => !e.closest("[hidden]")) ?? null;
}
export function keepFocus(container, render) {
  const sel = container.contains(document.activeElement) ? focusSelector(document.activeElement) : null;
  render();
  if (sel)
    container.querySelector(sel)?.focus();
}
