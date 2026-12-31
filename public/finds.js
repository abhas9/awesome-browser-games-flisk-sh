// What Ranker's daily scanner found (docs/adr/0008): browser games their makers showed, trending and new.
// Nobody here has played them, so they stand apart from the catalog. Each still opens on its own page here: Ranker
// lists only games whose site may be framed.
export const FINDS = 'https://ranker.flisk.si/api/v1/games';
const EACH = 24;

/** A find in the shape of a catalog game, so it gets the same page. Its id comes from its site: Ranker lists one game per site. */
export const asGame = (x) => {
  const site = new URL(x.url).hostname.replace(/^www\./, '');
  return {
    id: `found-${site.replace(/[^a-z0-9]+/gi, '-').toLowerCase()}`, found: true, embed: true, category: 'Trending today',
    title: String(x.title), url: x.url, author: String(x.by || site), thumb: /^https:\/\//.test(x.image) ? x.image : '',
    description: String(x.about || ''), discuss: /^https:\/\//.test(x.discuss) ? x.discuss : '',
  };
};

/** The two rows from Ranker's answer: the trending games, then the newest. A row with nothing is left out. */
export function rows(data) {
  const ok = (list) => (Array.isArray(list) ? list : []).filter((x) => x && x.title && /^https:\/\/[^/\s]+/.test(x.url)).map(asGame);
  return [
    { id: 'trending', list: ok(data?.items).slice(0, EACH) },
    { id: 'new', list: ok(data?.more).slice(0, EACH) },
  ].filter((row) => row.list.length);
}

/** Asks Ranker once. No answer means no rows, and the catalog is shown as always. */
export async function loadFinds(fetchImpl = fetch) {
  try {
    const res = await fetchImpl(FINDS, { signal: AbortSignal.timeout(5000) });
    return res.ok ? rows(await res.json()) : [];
  } catch { return []; }
}
