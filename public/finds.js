// What Ranker's daily scanner found (docs/adr/0008): browser games their makers showed, and what is new and rising on Steam.
// Nobody here has played them, so they stand apart from the catalog and each card opens on the game's own site.
export const FINDS = 'https://ranker.flisk.si/api/v1/games';
const EACH = 12;

/** The three rows from Ranker's answer. A row with nothing is left out. */
export function rows(data) {
  const ok = (list) => (Array.isArray(list) ? list : []).filter((x) => x && x.title && /^https:\/\//.test(x.url));
  const steam = ok(data?.items);
  return [
    { id: 'browser', list: ok(data?.more).slice(0, EACH) },
    { id: 'new', list: steam.filter((x) => x.released).slice(0, EACH) },
    { id: 'rising', list: steam.filter((x) => !x.released).slice(0, EACH) },
  ].filter((row) => row.list.length);
}

/** Asks Ranker once. No answer means no rows, and the catalog is shown as always. */
export async function loadFinds(fetchImpl = fetch) {
  try {
    const res = await fetchImpl(FINDS, { signal: AbortSignal.timeout(5000) });
    return res.ok ? rows(await res.json()) : [];
  } catch { return []; }
}
