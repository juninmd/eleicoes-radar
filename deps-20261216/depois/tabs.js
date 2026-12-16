export function nextIndex(key, current, count) {
  if (!count)
    return null;
  if (key === "Home")
    return 0;
  if (key === "End")
    return count - 1;
  if (key === "ArrowRight" || key === "ArrowDown")
    return (current + 1) % count;
  if (key === "ArrowLeft" || key === "ArrowUp")
    return (current - 1 + count) % count;
  return null;
}
export const tituloDaAba = (aba) => `${aba} · Radar do Voto 2026`;
export const knownTab = (saved, known, fallback) => known.includes(saved) ? saved : fallback;
export function syncTabs(list) {
  for (const t of list.querySelectorAll('[role="tab"]'))
    t.tabIndex = t.getAttribute("aria-selected") === "true" ? 0 : -1;
}
export function mountTabs(list) {
  list.addEventListener("keydown", (e) => {
    const tabs = [...list.querySelectorAll('[role="tab"]')];
    const at = tabs.indexOf(document.activeElement);
    if (at < 0)
      return;
    const to = nextIndex(e.key, at, tabs.length);
    if (to === null)
      return;
    e.preventDefault();
    tabs[to].click();
    syncTabs(list);
    list.querySelector('[role="tab"][aria-selected="true"]')?.focus();
  });
}
