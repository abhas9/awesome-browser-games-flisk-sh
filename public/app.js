import { AFTER, https, LEAST, pickAd, pickFor, topicsOfList } from '/ad.js';
import { canonicalOf } from '/address.js';
import { asGame, loadFinds } from '/finds.js';
import { hover, openReadme, repoOf } from '/more.js';
import { upNext } from '/next.js';
import { homeOrder } from '/order.js';
import { addressOf, choiceCookies, HTML_LANG, LANGS, pickLang, split, translate } from '/lang.js';

const $ = (sel) => document.querySelector(sel);
const view = $('#view');

// The language of this visit. An address with a prefix (/zh/, /fr/) keeps it on every link; without one the visitor's own is used.
const inAddress = split(location.pathname)[0];
const lang = pickLang({ pathname: location.pathname, search: location.search, cookie: document.cookie, languages: navigator.languages });
let dictionary = {};
const words = lang === 'en' ? null : import(`/i18n/${lang}.js`).then((m) => { dictionary = m; document.documentElement.lang = HTML_LANG[lang]; }).catch(() => {});
// A key with " (button)" tells two uses of one English word apart; English drops it.
const t = (text, values) => translate(dictionary.text, text, values).replace(' (button)', '');
const link = (path) => addressOf(inAddress, path);
const here = () => split(location.pathname)[1];
const about = (game) => dictionary.games?.[game.id] ?? game.description;

// The page's own words: what is in index.html, and the language menu.
function shell() {
  for (const node of document.querySelectorAll('[data-t]')) node.textContent = t(node.dataset.t);
  for (const node of document.querySelectorAll('[data-t-label]')) node.setAttribute('aria-label', t(node.dataset.tLabel));
  $('#search').placeholder = t('Search');
}

// All catalog text goes in as text nodes, never HTML.
function el(tag, props = {}, ...children) {
  const node = document.createElement(tag);
  for (const [key, value] of Object.entries(props)) {
    if (key.startsWith('on')) node.addEventListener(key.slice(2), value);
    else if (value !== null && value !== undefined && value !== false) node.setAttribute(key, value);
  }
  node.append(...children.filter(Boolean));
  return node;
}

const store = {
  get(key, fallback) { try { return JSON.parse(localStorage.getItem(key)) ?? fallback; } catch { return fallback; } },
  set(key, value) { try { localStorage.setItem(key, JSON.stringify(value)); } catch {} },
};

let games = [];
let finds = []; // rows of what the scanner found (docs/adr/0008)
let findsIn = false; // Ranker has answered, or will not
let popular = []; // ids of the most opened games
let order = []; // the games as the home page shows them (docs/adr/0005)
let arriving = false; // the next home page is a new arrangement, so its cards come in one after another
let shown = false; // the first render is done
function arrange() {
  order = homeOrder(games, popular);
  arriving = true;
}
let user = null;
let category = 'All'; // a kind, 'New', or 'All'
let part = ''; // a smaller kind inside it
let made = ''; // the model that made the game
let kinds = {}; // kinds.json: what each label means (docs/adr/0001)
let ad = null; // one card for the whole visit, so it does not change while somebody types
let partners = null; // the whole answer of the exchange, for the list of a kind
const kindAds = new Map(); // one card for each list of a kind, for the whole visit
function kindAd() {
  const key = `${category}/${part}`;
  if (!kindAds.has(key)) kindAds.set(key, pickFor(partners, topicsOfList(kinds, category, part)));
  return kindAds.get(key);
}

// Saved games stay in this browser, for each account by its GitHub number: a name can change.
const savedKey = () => `saved:${user?.id || ''}`;
function adoptSaved() {
  const old = user && store.get(`saved:${user.login}`, null);
  if (!old) return;
  if (store.get(savedKey(), null) === null) store.set(savedKey(), old);
  if (store.get(savedKey(), null) !== null) try { localStorage.removeItem(`saved:${user.login}`); } catch {}
}
const isSaved = (id) => store.get(savedKey(), []).includes(id);
function toggleSaved(id) {
  const list = store.get(savedKey(), []);
  store.set(savedKey(), list.includes(id) ? list.filter((x) => x !== id) : [...list, id]);
}

// A found game leaves Ranker's list after some days, so what is saved keeps its own copy.
const keptFinds = () => store.get('found', {});
const foundGames = () => finds.flatMap((row) => row.list);
function gameAt(id) {
  const kept = keptFinds()[id];
  return games.find((g) => g.id === id) || foundGames().find((g) => g.id === id) || (kept && /^https:\/\//.test(kept.url) ? asGame(kept) : null);
}
const keep = (game) => store.set('found', { ...keptFinds(), [game.id]: { title: game.title, url: game.url, by: game.author, image: game.thumb, about: game.description, discuss: game.discuss } });

function toast(text) {
  $('#toast').textContent = text;
  $('#toast').classList.add('on');
  setTimeout(() => $('#toast').classList.remove('on'), 2200);
}

const host = (url) => new URL(url).hostname;

// A thumb is a file in /thumbs/ or the game's own share picture on its site, loaded from there and never copied.
// Where there is none, or it does not load, Ranker's screenshot of the game stands in (its ADR 0014), and a tile
// with the title only when that is missing too.
function thumb(game, props = {}) {
  const shot = `https://ranker.flisk.si/preview/game-${game.id}.jpg`;
  const tile = () => el('div', { class: 'thumb blank', ...props }, el('span', {}, game.title));
  const img = el('img', { class: 'thumb', src: game.thumb || shot, alt: '', referrerpolicy: 'no-referrer', ...props });
  img.addEventListener('error', () => { if (img.getAttribute('src') === shot) img.replaceWith(tile()); else img.setAttribute('src', shot); });
  return img;
}

// "Puzzle: Merge". A game made before the labels loaded, or with a new one, falls back to its category.
function kindName(game) {
  const [top, sub] = String(game.kind || '').split('/');
  const name = kinds[top]?.kinds[sub];
  return name ? t('{group}: {kind}', { group: t(kinds[top].label), kind: t(name) }) : t(game.category);
}

function card(game) {
  return el('a', { class: 'card', href: link(`/play/${game.id}`), 'data-nav': '', 'data-game': game.id, onpointerenter: () => warm(game), ontouchstart: () => warm(game) },
    thumb(game, { loading: 'lazy' }),
    el('div', { class: 'meta' },
      el('span', { class: 'avatar' }, game.author.replace(/^@/, '')[0]),
      el('div', {},
        el('h3', {}, game.title),
        el('p', {}, game.author),
        el('p', {}, `${kindName(game)} · ${host(game.url)}`))));
}

// A partner's card, or ours. It looks like the games around it, says what it is, and never shows on a game's page.
function adCard(c) {
  const out = { href: c.link, target: '_blank', rel: 'sponsored noopener' };
  return el('div', { class: 'card ad' },
    el('a', { ...out, tabindex: '-1', 'aria-hidden': 'true' }, el('img', { class: 'thumb', src: c.image, alt: '', loading: 'lazy' })),
    el('div', { class: 'meta' },
      el('span', { class: 'avatar' }, c.by[0]),
      el('div', {},
        el('h3', {}, el('a', out, c.title)),
        el('p', {}, c.text),
        el('p', {}, el('b', { class: 'label' }, c.label), ` · ${c.by}`, https(c.report) && ' · ', https(c.report) && el('a', { class: 'report', href: c.report, target: '_blank', rel: 'noopener' }, t('Report'))))));
}

const readmeButton = (game, cls) => repoOf(game) && el('button', { type: 'button', class: cls, onclick: () => openReadme(game, {
  github: t('On GitHub'), close: t('Close'), loading: t('Loading…'), none: t('This repository has no README.'),
  limited: t('GitHub is limiting requests from your network right now.'), failed: t('The README could not be loaded.'),
}) }, 'README');

// What resting on a card shows: three games like it, by the same rule as "Up next" (docs/adr/0006).
const hidePop = hover((id) => {
  const game = games.find((g) => g.id === id);
  return el('div', { class: 'pop', role: 'group', 'aria-label': t('Similar games') },
    el('p', {}, t('Similar games')),
    ...upNext(games, game, 3).map((other) => el('a', { href: link(`/play/${other.id}`), 'data-nav': '' },
      el('b', {}, other.title), el('small', {}, `${kindName(other)} · ${other.author}`))),
    readmeButton(game, 'pill'));
});

const empty = (title, text) => el('div', { class: 'empty' }, el('h2', {}, title), el('p', {}, text));

function grid(list, emptyTitle, emptyText) {
  return list.length ? el('div', { class: 'grid' }, ...list.map(card)) : empty(emptyTitle, emptyText);
}

function matches(game) {
  const q = $('#search').value.trim().toLowerCase();
  return !q || `${game.title} ${game.author} ${kindName(game)} ${game.kind || ''} ${(game.about || []).join(' ')} ${game.madeWith || ''} ${game.description} ${about(game)}`.toLowerCase().includes(q);
}

// A picture that does not load leaves the tile with the game's name.
function foundPicture(x) {
  const tile = () => el('div', { class: 'thumb blank' }, el('span', {}, x.title));
  if (!x.thumb) return tile();
  return el('img', { class: 'thumb', src: x.thumb, alt: '', loading: 'lazy', referrerpolicy: 'no-referrer', onerror: (e) => e.currentTarget.replaceWith(tile()) });
}

// A found game: a picture when its source has one, else a tile with its name. It opens on its page here.
function findCard(game) {
  return el('a', { class: 'card', href: link(`/play/${game.id}`), 'data-nav': '', onpointerenter: () => warm(game), ontouchstart: () => warm(game) },
    foundPicture(game),
    el('div', { class: 'meta' }, el('div', {}, el('h3', {}, game.title), el('p', {}, game.author), game.description && el('p', { class: 'say' }, game.description))));
}

function found(ids) {
  const names = { trending: t('Trending today'), new: t('New browser games') };
  return finds.filter((row) => ids.includes(row.id)).map((row) => el('section', { class: 'finds' }, el('h2', {}, names[row.id]), el('div', { class: 'strip' }, ...row.list.map(findCard))));
}

function home() {
  const top = (g) => String(g.kind || '').split('/')[0];
  const has = (list, of) => (name) => list.some((g) => of(g) === name);
  const chip = (name, pressed, onclick) => el('button', { type: 'button', class: 'chip', 'aria-pressed': String(pressed), onclick: () => { onclick(); render(); } }, name);
  const row = (label, chips) => el('nav', { class: 'chips', 'aria-label': label }, ...chips);
  let list = order.filter(matches);
  if (category === 'New') list = [...list].sort((a, b) => b.added.localeCompare(a.added));
  else if (category !== 'All') list = list.filter((g) => top(g) === category && (!part || g.kind === `${category}/${part}`));
  const models = [...new Set(list.map((g) => g.madeWith).filter(Boolean))];
  if (!models.includes(made)) made = '';
  if (made) list = list.filter((g) => g.madeWith === made);
  const inside = kinds[category] ? Object.entries(kinds[category].kinds).filter(([k]) => has(games, (g) => g.kind)(`${category}/${k}`)) : [];
  const cards = grid(list, t('No games found'), t('Try another search or category.'));
  if (arriving) cards.classList.add('arrive');
  arriving = false;
  const plain = !made && !$('#search').value.trim(); // no card beside what somebody searched for
  if (ad && category === 'All' && plain && list.length > AFTER) cards.children[AFTER].before(adCard(ad));
  // In the list of a kind only a partner who chose that kind, after 8 games or at the end of a shorter list.
  const fits = partners && kinds[category] && plain && list.length >= LEAST ? kindAd() : null;
  if (fits) cards.insertBefore(adCard(fits), cards.children[AFTER] ?? null);
  return [
    row(t('Kinds of games'), [
      ...['All', 'New'].map((name) => chip(t(name), category === name, () => { category = name; part = ''; })),
      ...Object.entries(kinds).filter(([k]) => has(games, top)(k)).map(([k, v]) => chip(t(v.label), category === k, () => { category = k; part = ''; })),
    ]),
    inside.length > 1 && row(t('Kinds of {kind}', { kind: t(kinds[category].label) }), inside.map(([k, name]) => chip(t(name), part === k, () => { part = part === k ? '' : k; }))),
    models.length > 0 && row(t('Made with'), models.map((name) => chip(t('Made with {model}', { model: name }), made === name, () => { made = made === name ? '' : name; }))),
    // What is new today stands on top of the plain home page, what is rising at its end (docs/adr/0008).
    ...(category === 'All' && plain ? found(['trending']) : []),
    cards,
    ...(category === 'All' && plain ? found(['new']) : []),
  ];
}

// Icons are our own fixed SVG strings, never catalog text.
const ICONS = {
  full: '<path d="M4 9V4h5M15 4h5v5M20 15v5h-5M9 20H4v-5"/>',
  exit: '<path d="M9 4v5H4M20 9h-5V4M15 20v-5h5M4 15h5v5"/>',
  share: '<path d="M12 3v12M7 8l5-5 5 5"/><path d="M5 13v6a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-6"/>',
  save: '<path d="M6 3h12v18l-6-4-6 4z"/>',
  saved: '<path d="M6 3h12v18l-6-4-6 4z" fill="currentColor"/>',
  post: '<path d="M4 4l16 16M20 4L4 20"/>',
  play: '<path d="M7 4l13 8-13 8z" fill="currentColor"/>',
  out: '<path d="M14 4h6v6M20 4l-9 9"/><path d="M18 14v5a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1h5"/>',
};
function icon(name) {
  const span = document.createElement('span');
  span.className = 'ico';
  span.setAttribute('aria-hidden', 'true');
  span.innerHTML = `<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">${ICONS[name]}</svg>`;
  return span;
}

// Fullscreen for the stage (the game and its exit button). Where the browser has no Fullscreen API
// for it (iPhone), the stage fills the window instead.
const isFull = (stage) => document.fullscreenElement === stage || stage.classList.contains('max');
function setFull(stage, on) {
  if (on === isFull(stage)) return;
  if (on && stage.requestFullscreen) {
    // Fill the window if the browser refuses, or does not answer within half a second.
    const fallback = () => { if (document.fullscreenElement !== stage) stage.classList.add('max'); };
    stage.requestFullscreen().catch(fallback);
    setTimeout(fallback, 500);
  }
  else if (on) stage.classList.add('max');
  else if (document.fullscreenElement === stage) document.exitFullscreen().catch(() => {});
  else stage.classList.remove('max');
}

// A game that allows framing plays here, and starts loading as soon as the page opens. One whose
// site does not allow it opens on that site.
function player(game) {
  if (!game.embed) {
    return el('a', { class: 'frame poster', href: game.url, target: '_blank', rel: 'noopener' },
      game.thumb ? el('img', { src: game.thumb, alt: '', referrerpolicy: 'no-referrer' }) : el('span', { class: 'poster-title' }, game.title),
      el('span', { class: 'pill play' }, icon('out'), t('Play on {host}', { host: host(game.url) })));
  }
  const cover = el('div', { class: 'cover' },
    game.thumb ? el('img', { src: game.thumb, alt: '', referrerpolicy: 'no-referrer' }) : el('span', { class: 'poster-title' }, game.title),
    el('span', { class: 'loading' }, el('span', { class: 'spinner' }), t('Loading game')));
  const frame = el('iframe', { class: 'game', src: game.url, title: game.title, loading: 'eager', allow: 'fullscreen; gamepad; autoplay; pointer-lock', allowfullscreen: '', sandbox: 'allow-scripts allow-same-origin allow-pointer-lock allow-popups allow-popups-to-escape-sandbox allow-forms' });
  frame.addEventListener('load', () => cover.classList.add('gone'));
  const stage = el('div', { class: 'frame stage' }, frame, cover);
  const corner = el('button', { type: 'button', class: 'fs', 'aria-label': t('Fullscreen'), title: t('Fullscreen (F)'), onclick: () => setFull(stage, !isFull(stage)) }, icon('full'));
  stage.append(corner);
  const sync = () => {
    const on = isFull(stage);
    corner.replaceChildren(icon(on ? 'exit' : 'full'));
    corner.setAttribute('aria-label', on ? t('Exit fullscreen') : t('Fullscreen'));
    document.body.classList.toggle('playing-max', stage.classList.contains('max'));
  };
  document.addEventListener('fullscreenchange', sync);
  new MutationObserver(sync).observe(stage, { attributes: true, attributeFilter: ['class'] });
  stage.full = (on) => setFull(stage, on);
  stage.isFull = () => isFull(stage);
  return stage;
}

// F toggles fullscreen, Escape leaves the window-filling mode (the browser handles real fullscreen).
document.addEventListener('keydown', (e) => {
  const stage = document.querySelector('.stage');
  if (!stage || e.target.closest?.('input, textarea, select')) return;
  if (e.key === 'f' || e.key === 'F') stage.full(!stage.isFull());
  else if (e.key === 'Escape' && stage.classList.contains('max')) stage.full(false);
});

// Warm up the connection to a game's site when a card is about to be opened.
const warmed = new Set();
function warm(game) {
  const origin = new URL(game.url).origin;
  if (warmed.has(origin)) return;
  warmed.add(origin);
  document.head.append(el('link', { rel: 'preconnect', href: origin }));
}

async function share(game) {
  const url = `${location.origin}${link(`/play/${game.id}`)}`;
  try {
    if (navigator.share) await navigator.share({ title: game.title, url });
    else { await navigator.clipboard.writeText(url); toast(t('Link copied')); }
  } catch {}
}

// For the author, who may find their game here: a way into the ad exchange. Not on the games we host ourselves.
function invitation(game) {
  if (host(game.url).endsWith('.flisk.si')) return null;
  return el('p', { class: 'invite' }, el('b', {}, t('Is this your game?')), t(' Show our small card on your site, and we show yours in our list of games. It is free. '),
    el('a', { href: 'https://ads.flisk.si/', target: '_blank', rel: 'noopener' }, t('Get your game shown')));
}

// "All games" means all: no filter or search from earlier in the visit.
function showAll(e) {
  if (e.metaKey || e.ctrlKey || e.shiftKey) return; // a new tab starts without them anyway
  category = 'All';
  part = made = '';
  $('#search').value = '';
}

function play(game) {
  const frame = player(game);
  const saveLabel = () => [icon(isSaved(game.id) ? 'saved' : 'save'), isSaved(game.id) ? t('Saved (button)') : t('Save')];
  const save = el('button', { type: 'button', class: 'pill', onclick: () => { if (game.found) keep(game); toggleSaved(game.id); save.replaceChildren(...saveLabel()); } }, ...saveLabel());
  return [el('div', { class: 'watch' },
    frame,
    el('div', { class: 'next' },
      el('h2', {}, t('Up next')),
      el('div', { class: 'row' }, ...(game.found ? foundGames().filter((g) => g.id !== game.id).slice(0, 12).map(findCard) : upNext(games, game).map(card))),
      el('a', { class: 'pill', href: link('/'), 'data-nav': '', onclick: showAll }, t('All games'))),
    el('section', {},
      el('h1', {}, game.title),
      el('div', { class: 'actions' },
        el('span', { class: 'avatar' }, game.author.replace(/^@/, '')[0]),
        el('strong', {}, game.author),
        el('span', { class: 'spacer' }),
        game.embed && el('button', { type: 'button', class: 'pill accent', onclick: () => frame.full(true) }, icon('full'), t('Fullscreen')),
        game.post && el('a', { class: 'pill', href: game.post, target: '_blank', rel: 'noopener', title: t('The author\'s post on X') }, icon('post'), t('Author')),
        readmeButton(game, 'pill'),
        el('button', { type: 'button', class: 'pill', onclick: () => share(game) }, icon('share'), t('Share')),
        save,
        el('a', { class: 'pill', href: `https://github.com/flisk-sh/awesome-browser-games/issues/new?template=report-game.yml&title=${encodeURIComponent(`Report: ${game.id}`)}&game=${encodeURIComponent(`${location.origin}/play/${game.id}`)}`, target: '_blank', rel: 'noopener', title: t('Tell us this game is illegal, copied, shows personal data or is not safe for children') }, t('Report this game'))),
      el('p', { class: 'about' }, about(game)),
      game.found && el('p', { class: 'credit' }, t('Made and hosted by {author}. Found by Flisk Ranker, and nobody here has played it yet.', { author: game.author }), ' ',
        game.discuss && el('a', { href: game.discuss, target: '_blank', rel: 'noopener nofollow' }, 'Hacker News')),
      game.post && el('p', { class: 'credit' }, t('Made and hosted by {author}. Listed from their post, not made by Flisk.', { author: game.author })),
      invitation(game)))];
}

function feed() {
  return [el('div', { class: 'feed' }, ...order.filter(matches).map((g) => el('article', {},
    el('a', { href: link(`/play/${g.id}`), 'data-nav': '' }, thumb(g, { loading: 'lazy' }), el('h3', {}, g.title)),
    el('p', {}, about(g)))))];
}

function how() {
  return [el('div', { class: 'prose' },
    el('h1', {}, t('How Games works')),
    el('p', {}, t('Games is a list of browser games and playable pages. Each one is hosted by its own author.')),
    el('p', {}, t('The games that people opened most come first. The others are in a new order each time.')),
    el('p', {}, t('The whole catalog is one file, catalog.json. To add a game, open a pull request that adds an entry to it.')),
    el('p', {}, t('Sign in with GitHub to keep a saved list under your name. Saved games stay in this browser.')),
    el('p', {}, t('The Trending today and New browser games rows come from Flisk Ranker, which scans Hacker News every day. Nobody here has played those. Each opens on its own page here and plays from its maker’s site. Their pictures load from those sites.')),
    el('p', {}, t('One card in the list comes from another site or from Flisk, and says so. We show theirs and they show ours. Nobody pays, and we do not use what you play to choose it.')),
    el('a', { class: 'pill', href: 'https://ads.flisk.si/', target: '_blank', rel: 'noopener' }, t('Get your site shown')),
    el('a', { class: 'pill light', href: 'https://github.com/flisk-sh/awesome-browser-games#add-a-game', target: '_blank', rel: 'noopener' }, t('＋ Add a game')))];
}

function render() {
  const path = here();
  const game = path.startsWith('/play/') ? gameAt(path.slice(6)) : null;
  let content;
  if (path === '/') content = home().filter(Boolean);
  else if (game) content = play(game);
  else if (path === '/feed') content = feed();
  else if (path === '/saved') {
    const kept = Object.keys(keptFinds()).filter(isSaved).map(gameAt).filter((g) => g && matches(g));
    const saved = games.filter((g) => isSaved(g.id) && matches(g));
    content = [!saved.length && kept.length ? null : grid(saved, t('Nothing saved yet'), t('Press Save on a game to keep it here.')), kept.length && el('div', { class: 'grid' }, ...kept.map(findCard))].filter(Boolean);
  }
  else if (path === '/how') content = how();
  else if (path.startsWith('/play/found-') && !findsIn) content = [empty(t('Loading…'), '')];
  else content = [empty(t('Page not found'), t('That game is not in the catalog.'))];
  hidePop();
  view.replaceChildren(...content);
  document.title = game ? t('{title} · Flisk Games', { title: game.title }) : t('Flisk Games · Play in your browser');
  for (const old of document.querySelectorAll('link[rel=canonical], link[rel=alternate][hreflang]')) old.remove();
  // A found game is nobody's checked page: search engines are asked to leave it.
  document.querySelector('meta[name=robots][data-found]')?.remove();
  if (game?.found) document.head.append(el('meta', { name: 'robots', content: 'noindex', 'data-found': '' }));
  const address = game?.found ? '' : canonicalOf(path, game, inAddress);
  if (address) {
    document.head.append(el('link', { rel: 'canonical', href: address }));
    for (const code of [...Object.keys(LANGS), 'x-default']) document.head.append(el('link', { rel: 'alternate', hreflang: code, href: canonicalOf(path, game, code === 'x-default' ? '' : code) }));
  }
  // Switching account comes back to the page it left, in its language.
  $('#switch').setAttribute('href', `/auth/start?switch=1&next=${encodeURIComponent(location.pathname)}`);
  for (const a of document.querySelectorAll('a[data-lang]')) {
    a.setAttribute('href', a.dataset.lang === 'en' ? `${path}?lang=en` : addressOf(a.dataset.lang, path));
    a.toggleAttribute('aria-current', a.dataset.lang === lang);
  }
  document.body.classList.toggle('watching', Boolean(game));
  for (const a of document.querySelectorAll('aside a[data-nav]')) a.toggleAttribute('aria-current', a.getAttribute('href') === link(path));
}

function go(path, rearrange = path === link('/')) {
  history.pushState(null, '', path);
  // Each visit to Home is a new arrangement. Back keeps the one that was left.
  if (rearrange) arrange();
  render();
  scrollTo(0, 0);
}

function account() {
  if (!user) {
    const next = encodeURIComponent(location.pathname);
    return [el('a', { class: 'pill accent', href: `/auth/start?next=${next}`, onclick: (e) => { e.currentTarget.href = `/auth/start?next=${encodeURIComponent(location.pathname)}`; } }, t('Sign in with GitHub'))];
  }
  return [
    el('img', { class: 'avatar', src: `https://github.com/${user.login}.png?size=64`, alt: '' }),
    el('span', { class: 'login' }, user.login),
    el('button', { type: 'button', class: 'pill', onclick: async () => {
      const res = await fetch('/auth/signout', { method: 'POST', headers: { 'x-flisk-account': String(user.id) } });
      if (res.status === 409) return location.reload(); // another account since a switch in another tab: show that one
      user = null; $('#switch').hidden = true; $('#account').replaceChildren(...account()); render();
    } }, t('Sign out')),
  ];
}

document.addEventListener('click', (e) => {
  const a = e.target.closest('a[data-nav]');
  if (!a || e.metaKey || e.ctrlKey || e.shiftKey || e.button !== 0) return;
  e.preventDefault();
  go(a.getAttribute('href'));
});
addEventListener('popstate', render);
$('#search').addEventListener('input', () => { if (here().startsWith('/play/') || here() === '/how' || here() === '/privacy') go(link('/'), false); else render(); });
for (const a of document.querySelectorAll('a[data-lang]')) a.addEventListener('click', () => { for (const c of choiceCookies(a.dataset.lang, location.hostname)) document.cookie = c; });
$('#menu').addEventListener('click', () => document.body.classList.toggle('menu'));

const theme = store.get('theme', null);
if (theme) document.documentElement.dataset.theme = theme;
$('#theme').addEventListener('click', () => {
  const next = document.documentElement.dataset.theme === 'light' ? 'dark' : 'light';
  document.documentElement.dataset.theme = next;
  store.set('theme', next);
});

// What the scanner found is not waited for: the home page is drawn again when it arrives.
loadFinds().then((r) => { finds = r; findsIn = true; if (shown && (here().startsWith('/play/found-') || (r.length && here() === '/'))) render(); });
const me = fetch('/api/me').then((r) => r.json()).then((d) => {
  ad = pickAd(d.ad);
  partners = d.ad;
  popular = d.popular || [];
  if (d.ad && shown && here() === '/') render(); // a late answer adds the card and leaves the games where they are
  return d.user;
}).catch(() => null);
try {
  // Without the labels the page still lists every game, only without the filters. The translation loads beside them.
  const lists = Promise.all([fetch('/catalog.json').then((r) => r.json()), fetch('/kinds.json').then((r) => r.json()).catch(() => ({ kinds: {} })), words]);
  await words;
  shell();
  [games, { kinds }] = await lists;
  // The order needs the most opened games. A slow answer is not waited for. A search or Back in that time has games to show.
  arrange();
  await Promise.race([me, new Promise((done) => setTimeout(done, 800))]);
  // Only the first places change now: what somebody may already see is not shuffled a second time.
  order = homeOrder(order, popular, { random: () => 0.999999 });
  render();
  shown = true;
} catch {
  view.replaceChildren(empty(t('Could not load the games'), t('Reload the page to try again.')));
}
user = await me;
adoptSaved();
$('#switch').hidden = !user;
$('#account').replaceChildren(...account());
if (user && here() === '/saved') render();
if (new URLSearchParams(location.search).get('signin') === 'failed') toast(t('Sign-in did not work. Try again.'));
