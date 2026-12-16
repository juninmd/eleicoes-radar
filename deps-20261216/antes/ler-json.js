export const lerJson = async (caminho) => {
  const r = await fetch(caminho);
  if (!r.ok)
    throw new Error(`${r.status} ${caminho}`);
  return await r.json();
};
