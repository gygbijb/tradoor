// SPDX-License-Identifier: AGPL-3.0-only
// Tradoor Terminal © 2026 rsalianto, https://github.com/tradoor-terminal/tradoor (terms: LICENSING.md)

/**
 * A drawing's words: where they may sit and where its kind has them (`words` in the render crate's drawings.rs),
 * and the shapes whose words are typed straight on the chart.
 */
import type { Style } from './drawing-style';

export const ACROSS = ['left', 'center', 'right'] as const;

/** Bold, italic, underlined: the bits of `textFace`. */
export const FACES = [
  [1, 'B', 'Bold'],
  [2, 'I', 'Italic'],
  [4, 'U', 'Underline'],
] as const;

const LINES = /^(trendline|horizontal|vertical|cross|ray|path|brush|arc|curve|dcurve|cyclic|sine|channel|regression|flat|disjoint|(m?schiff|inside)?pitch\w+|m?schiff|elliott\w+|fib(time|timeext|fan|wedge|spiral)|gannfan)$/;

/** Where a kind's words may sit, down: a line has them over, on or under it, a shape over, in or under it. */
export const downOf = (kind: string): readonly (readonly [string, string])[] =>
  LINES.test(kind)
    ? [['top', 'Top'], ['middle', 'Middle'], ['bottom', 'Bottom']]
    : [['top', 'Top'], ...(kind === 'rect' ? [['inner', 'Inside top'] as const] : []), ['middle', 'Inside'], ['bottom', 'Bottom']];

/** Where a kind's words sit until they are put elsewhere, across and down: as the engine has it. */
export function spotOf(kind: string): readonly [string, string] {
  if (/^(horizontal|ray|cross)$/.test(kind)) return ['left', 'top'];
  if (kind === 'vertical') return ['right', 'top'];
  if (kind === 'rect') return ['left', 'inner'];
  if (/^(pricelabel|pricenote|pin|flag|markup|markdown)$/.test(kind)) return ['right', 'middle'];
  if (/^(fib|fibext|circle|rotrect|disk|ellipse|triangle|arc|curve|dcurve)$/.test(kind)) return ['center', 'middle'];
  return ['center', 'top'];
}

type Worded = { id: number; kind: string; label: string | null; style: Style };

/** A shape whose words are typed on the chart: one that is saved, and not locked. */
export const typable = (d: Worded): boolean => d.id >= 0 && d.style.locked !== true && /^(rect|rotrect|disk|ellipse|triangle|polyline)$/.test(d.kind);

/**
 * Whether a click is on a shape's middle, where its words are typed: a shape is caught by its edge alone, so the chart
 * is still moved from inside it. `time` is the clicked bar's, `low` and `high` the prices a little under and over the click.
 */
export function onMiddle(d: { kind: string; points: readonly { time: number; price: number }[] }, time: number, low: number, high: number): boolean {
  // A circle is its centre and a point on its edge.
  const at = d.kind === 'disk' ? [d.points[0]!, d.points[0]!] : d.points;
  const ends = (v: number[]) => [Math.min(...v), Math.max(...v)] as const;
  const [[from, to], [foot, top]] = [ends(at.map((p) => p.time)), ends(at.map((p) => p.price))];
  const half = Math.max(...d.points.map((p) => Math.abs(p.time - (from + to) / 2))) / 2;
  // Halfway on screen is the mean of the two prices, or on a log scale the root of their product.
  const [mean, root] = [(foot + top) / 2, foot > 0 ? Math.sqrt(foot * top) : (foot + top) / 2];
  return Math.abs(time - (from + to) / 2) <= half && high >= root && low <= mean;
}

/** A shape's style as its first words have it: in its middle, unless it says where. */
export const midStyle = (d: Worded): Style => (d.label ? d.style : { textH: 'center', textV: 'middle', ...d.style });

/** Words being typed: what there is so far, and where the caret stands in it. */
export interface Typing {
  id: number;
  text: string;
  at: number;
}

/** A shape as it is typed in, its caret among its words. */
export const typed = (d: Worded, t: Typing): Pick<Worded, 'label' | 'style'> => ({ label: `${t.text.slice(0, t.at)}|${t.text.slice(t.at)}`, style: midStyle(d) });

/** One picked with no words yet: it says, faintly, that it takes some. */
export const invited = (d: Worded, words: string): Pick<Worded, 'label' | 'style'> => ({
  label: words,
  style: { ...midStyle(d), textColor: '#9598a1' },
});
