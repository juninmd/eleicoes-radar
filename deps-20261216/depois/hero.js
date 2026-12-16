export const easeOut = (t) => 1 - (1 - t) ** 3;
export function countUp(el, to, fmt, ms = 900) {
  const still = typeof matchMedia === "function" && matchMedia("(prefers-reduced-motion: reduce)").matches;
  if (still || typeof requestAnimationFrame !== "function" || to <= 0) {
    el.textContent = fmt(to);
    return;
  }
  const t0 = performance.now();
  const step = (now) => {
    const k = Math.min(1, (now - t0) / ms);
    el.textContent = fmt(Math.round(to * easeOut(k)));
    if (k < 1)
      requestAnimationFrame(step);
  };
  requestAnimationFrame(step);
}
