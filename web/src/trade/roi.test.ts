// SPDX-License-Identifier: AGPL-3.0-only
// Tradoor Terminal © 2026 rsalianto, https://github.com/tradoor-terminal/tradoor (terms: LICENSING.md)

import { assertAlmostEquals, assertEquals } from 'jsr:@std/assert@1';
import { returnOf, roeOf, roiMargin } from './roi.ts';

const short = { coin: 'BTC', size: -0.0015, entry: 49_128.6, value: 70.21, pnl: 3.4851, roe: 8.63, liquidation: null, leverage: 200, cross: true, margin: 0.4037, funding: 0 };

Deno.test('a Gate return is the one Gate shows, open and closed', () => {
  // Its own card for a short of 0.0015 BTC from 49,128.6, closed at 46,805.2: +821.93%.
  assertAlmostEquals(returnOf('gate', { long: false, entry: 49_128.6, exit: 46_805.2 }, 200), 8.2193, 2e-4);
  assertAlmostEquals(roeOf('gate', short), 8.2193, 2e-4);
  // A margin of its own, or a leverage not told: as it came.
  assertEquals([roeOf('gate', { ...short, cross: false }), roeOf('gate', { ...short, leverage: 0 })], [8.63, 8.63]);
});

Deno.test('a Bitget return is the one Bitget shows: an open one on the margin it reports, a closed one on its entry', () => {
  assertEquals([roeOf('bitget', short), roiMargin('bitget', short)], [8.63, 0.4037]);
  // Its own card for a short from 49,128.1, closed at 46,813.3: +942.35%.
  assertAlmostEquals(returnOf('bitget', { long: false, entry: 49_128.1, exit: 46_813.3 }, 200), 9.4235, 1e-4);
});
