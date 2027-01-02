// SPDX-License-Identifier: AGPL-3.0-only
// Tradoor Terminal © 2026 rsalianto, https://github.com/tradoor-terminal/tradoor (terms: LICENSING.md)

/** What a shape's words are typed into: unseen, as the chart draws them in the shape itself, caret and all. */
import { onMount } from 'solid-js';
import { tl } from '../lib/i18n';

export default function ShapeText(props: { text: string; onType(text: string, at: number): void; onEnd(keep: boolean): void; onDelete(): void }) {
  let area!: HTMLTextAreaElement;
  let touched = false;
  const tell = () => props.onType(area.value, area.selectionEnd);
  onMount(() => {
    area.value = props.text;
    area.focus({ preventScroll: true });
    area.setSelectionRange(area.value.length, area.value.length);
  });
  return (
    <textarea
      ref={area}
      class="shapetext"
      aria-label={tl('Add text')}
      maxLength={5000}
      onInput={() => ((touched = true), tell())}
      onKeyUp={tell}
      onBlur={() => props.onEnd(true)}
      onKeyDown={(e) => {
        e.stopPropagation();
        if (e.isComposing) return;
        // Enter is done, Shift+Enter another line. Delete, before a letter is typed, is the shape's.
        if (e.key === 'Escape' || (e.key === 'Enter' && !e.shiftKey)) e.preventDefault(), props.onEnd(e.key === 'Enter');
        else if (e.key === 'Delete' && !touched) e.preventDefault(), props.onDelete();
      }}
    />
  );
}
