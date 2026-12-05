import { lazy, Suspense } from 'react';
import type { ComponentType } from 'react';

/** Define at module scope so navigation reuses the loaded component and chunk.
 * Import failures propagate to the existing route ErrorBoundary and reload action. */
export function lazyView<Props extends object>(load: () => Promise<{ default: ComponentType<Props> }>) {
  const View = lazy(load);
  return function LazyView(props: Props) {
    return <Suspense fallback={<div role="status" aria-live="polite" className="min-w-0 p-6 text-sm text-foreground">Loading view…</div>}>
      <View {...props} />
    </Suspense>;
  };
}
