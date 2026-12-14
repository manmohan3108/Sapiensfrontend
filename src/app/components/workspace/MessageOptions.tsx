import type { ReactNode } from 'react';
import { MoreHorizontal } from 'lucide-react';

/** Secondary actions stay available without competing with the message. */
export function MessageOptions({ children, hidden = false }: { children: ReactNode; hidden?: boolean }) {
  return <details hidden={hidden} className="companion-message-options" onKeyDown={event => {
    if (event.key === 'Escape') {
      event.currentTarget.open = false;
      event.currentTarget.querySelector('summary')?.focus();
    }
  }}>
    <summary aria-label="Message options" title="Message options"><MoreHorizontal size={19} aria-hidden="true" /></summary>
    <div className="companion-message-options-body">{children}</div>
  </details>;
}
