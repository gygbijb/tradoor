// SPDX-License-Identifier: AGPL-3.0-only
// Tradoor Terminal © 2026 rsalianto, https://github.com/tradoor-terminal/tradoor (terms: LICENSING.md)

/** A position's return in percent as its own exchange says it, open or closed: each divides by a margin of its own. */
import type { Position, Venue } from './protocol';
import { moveOf } from './round-trips';

/** What Gate holds in a position's margin for the fee to close it, as a share of its worth. */
const GATE_CLOSE = 0.00075;

/** Gate's: its worth at the entry over its leverage, and the fee to close it at the price that margin runs out at. A share of that worth. */
const gateShare = (long: boolean, leverage: number): number => 1 / leverage + GATE_CLOSE * (1 + (long ? -1 : 1) / leverage);

/** The margin a position's return is on. The margin Gate reports follows the mark; its ROI does not. */
export const roiMargin = (venue: Venue, p: Pick<Position, 'size' | 'entry' | 'leverage' | 'cross' | 'margin'>): number =>
  venue === 'gate' && p.cross && p.leverage > 0 ? Math.abs(p.size) * p.entry * gateShare(p.size > 0, p.leverage) : p.margin;

/** An open position's return. */
export const roeOf = (venue: Venue, p: Position): number => {
  const margin = roiMargin(venue, p);
  return margin !== p.margin && margin > 0 ? p.pnl / margin : p.roe;
};

/** A closed trade's: its price's move times its leverage, as Bitget's own card has it, with Gate's fee in the margin on Gate. */
export const returnOf = (venue: Venue, t: { long: boolean; entry: number; exit: number }, leverage: number): number =>
  venue === 'gate' ? moveOf(t) / gateShare(t.long, leverage) : moveOf(t) * leverage;
