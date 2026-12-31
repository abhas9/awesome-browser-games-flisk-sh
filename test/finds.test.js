import { expect, test } from 'bun:test';
import { readFileSync } from 'node:fs';
import { asGame, FINDS, loadFinds, rows } from '../public/finds.js';

const game = (title, more = {}) => ({ title, url: `https://example.com/${title}`, ...more });

test('finds are split into what is trending and what is new', () => {
  const got = rows({ items: [game('a'), { title: 'bad', url: 'javascript:alert(1)' }], more: [game('b')] });
  expect(got.map((r) => [r.id, r.list.map((x) => x.title)])).toEqual([['trending', ['a']], ['new', ['b']]]);
  expect(rows(null)).toEqual([]);
});

test('no answer from Ranker means no rows', async () => {
  expect(await loadFinds(async () => new Response('', { status: 503 }))).toEqual([]);
  expect(await loadFinds(async () => { throw new Error('down'); })).toEqual([]);
});

test('the page may ask Ranker', () => {
  expect(readFileSync(new URL('../public/_headers', import.meta.url), 'utf8')).toContain(new URL(FINDS).origin);
});

test('a find has a page of its own here, named after its site', () => {
  expect(asGame({ title: 'Pond', url: 'https://www.pond.example/play', image: 'x', about: 'fish' })).toMatchObject({ id: 'found-pond-example', embed: true, author: 'pond.example', thumb: '' });
});
