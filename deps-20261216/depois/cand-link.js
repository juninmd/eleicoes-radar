const LINK = /^#cand=(\d{1,20})(?:&uf=([A-Za-z]{2}))?$/;
export function parseCandLink(hash) {
  const m = LINK.exec(hash);
  if (!m)
    return null;
  const uf = m[2]?.toUpperCase();
  return uf && uf !== "BR" ? { id: m[1], uf } : { id: m[1] };
}
export const candHash = (id, uf) => `#cand=${encodeURIComponent(id)}&uf=${uf}`;
export const isCandHash = (hash) => hash.startsWith("#cand=");
export const candCaminho = (id, uf) => `/c/cand/${encodeURIComponent(id)}/${uf}`;
