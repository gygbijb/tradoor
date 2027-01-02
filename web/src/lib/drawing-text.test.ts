// SPDX-License-Identifier: AGPL-3.0-only
// Tradoor Terminal © 2026 rsalianto, https://github.com/tradoor-terminal/tradoor (terms: LICENSING.md)

import { assertEquals } from 'jsr:@std/assert@1';
import { KIND_NAMES } from './drawing-options.ts';
import { downOf, invited, midStyle, onMiddle, spotOf, typable, typed } from './drawing-text.ts';

Deno.test('where a kind has its words is one of the places it offers', () => {
  for (const kind of Object.keys(KIND_NAMES)) assertEquals(downOf(kind).some(([v]) => v === spotOf(kind)[1]), true, kind);
  assertEquals(downOf('trendline').map(([, l]) => l), ['Top', 'Middle', 'Bottom']);
  assertEquals(downOf('ellipse').map(([, l]) => l), ['Top', 'Inside', 'Bottom']);
});

Deno.test('a shape is typed in where its words will be, and keeps a place it was given', () => {
  const d = { id: 4, kind: 'rect', label: null, style: { color: '#9c27b0' } };
  assertEquals(typable(d), true);
  assertEquals([typable({ ...d, id: -1 }), typable({ ...d, style: { locked: true } }), typable({ ...d, kind: 'trendline' })], [false, false, false]);
  assertEquals(typed(d, { id: 4, text: 'supply', at: 3 }), { label: 'sup|ply', style: { textH: 'center', textV: 'middle', color: '#9c27b0' } });
  assertEquals(midStyle({ ...d, style: { textV: 'top' } }), { textH: 'center', textV: 'top' });
  // Words it has already stay where its kind put them.
  assertEquals(midStyle({ ...d, label: 'zone' }), d.style);
  assertEquals(invited(d, 'Add text').style.textColor, '#9598a1');
});

Deno.test('a click on a shape is for its words in its middle alone', () => {
  const box = { kind: 'rect', points: [{ time: 0, price: 110 }, { time: 1000, price: 90 }] };
  assertEquals([onMiddle(box, 500, 99, 101), onMiddle(box, 260, 99, 101), onMiddle(box, 100, 99, 101), onMiddle(box, 500, 104, 106)], [true, true, false, false]);
  // A tall one on a log scale: its middle is at 200, not at 250.
  const tall = { kind: 'rect', points: [{ time: 0, price: 100 }, { time: 1000, price: 400 }] };
  assertEquals([onMiddle(tall, 500, 198, 202), onMiddle(tall, 500, 248, 252), onMiddle(tall, 500, 120, 124)], [true, true, false]);
  const disk = { kind: 'disk', points: [{ time: 500, price: 100 }, { time: 900, price: 100 }] };
  assertEquals([onMiddle(disk, 520, 99, 101), onMiddle(disk, 880, 99, 101)], [true, false]);
});
