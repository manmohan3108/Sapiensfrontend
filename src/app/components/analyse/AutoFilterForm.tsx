import { useEffect, useLayoutEffect, useRef } from 'react';
import type { FormHTMLAttributes } from 'react';

/** Read-only filters: choices apply immediately; typing waits briefly.
 * resetKey resets uncontrolled fields after URL navigation without losing focus. */
export function AutoFilterForm({ resetKey, onSubmit, ...props }: FormHTMLAttributes<HTMLFormElement> & { resetKey?: string }) {
  const form = useRef<HTMLFormElement>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const focus = useRef<{ name: string; start: number | null; end: number | null } | null>(null);
  const composing = useRef(false);
  const cancel = () => { clearTimeout(timer.current); timer.current = undefined; };
  useEffect(() => cancel, [resetKey]);
  useLayoutEffect(() => {
    const saved = focus.current;
    focus.current = null;
    if (!saved || (document.activeElement !== document.body && form.current?.contains(document.activeElement))) return;
    // Do not steal focus if the user moved to another control while filtering.
    if (document.activeElement !== document.body) return;
    const field = form.current?.elements.namedItem(saved.name);
    if (field instanceof HTMLInputElement || field instanceof HTMLSelectElement) {
      field.focus({ preventScroll: true });
      if (field instanceof HTMLInputElement && saved.start !== null) field.setSelectionRange(saved.start, saved.end);
    }
  }, [resetKey]);
  return <form {...props} key={resetKey} ref={form}
    onClickCapture={event => { if ((event.target as HTMLElement).closest('[data-filter-reset]')) cancel(); }}
    onSubmit={event => {
      event.preventDefault(); cancel();
      const active = document.activeElement;
      if ((active instanceof HTMLInputElement || active instanceof HTMLSelectElement) && event.currentTarget.contains(active)) {
        focus.current = { name: active.name, start: active instanceof HTMLInputElement ? active.selectionStart : null, end: active instanceof HTMLInputElement ? active.selectionEnd : null };
      }
      onSubmit?.(event);
    }}
    onChange={event => {
      const field = event.target;
      if (!(field instanceof HTMLInputElement || field instanceof HTMLSelectElement)) return;
      cancel();
      if (composing.current) return;
      const immediate = field instanceof HTMLSelectElement || ['checkbox', 'radio'].includes(field.type);
      // Defer one tick so controlled dependent fields (service → tool) settle.
      timer.current = setTimeout(() => {
        if (form.current?.checkValidity()) form.current.requestSubmit();
      }, immediate ? 0 : 400);
    }}
    onCompositionStart={() => { composing.current = true; cancel(); }}
    onCompositionEnd={() => { composing.current = false; cancel(); timer.current = setTimeout(() => { if (form.current?.checkValidity()) form.current.requestSubmit(); }, 400); }}
  />;
}
