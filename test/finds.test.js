import { expect, test } from 'bun:test';
import { readFileSync } from 'node:fs';
import { FINDS, loadFinds, rows } from '../public/finds.js';

const game = (title, more = {}) => ({ title, url: `https://example.com/${title}`, ...more });

test('finds are split into what can be played, what is new and what is rising', () => {
  const got = rows({ more: [game('a'), { title: 'bad', url: 'javascript:alert(1)' }], items: [game('b', { released: true }), game('c')] });
  expect(got.map((r) => [r.id, r.list.map((x) => x.title)])).toEqual([['browser', ['a']], ['new', ['b']], ['rising', ['c']]]);
  expect(rows(null)).toEqual([]);
});

test('no answer from Ranker means no rows', async () => {
  expect(await loadFinds(async () => new Response('', { status: 503 }))).toEqual([]);
  expect(await loadFinds(async () => { throw new Error('down'); })).toEqual([]);
});

test('the page may ask Ranker', () => {
  expect(readFileSync(new URL('../public/_headers', import.meta.url), 'utf8')).toContain(new URL(FINDS).origin);
});
