import { useEffect, useState, type ReactNode, type Ref } from 'react';
import { MoreHorizontal } from 'lucide-react';
import { Popover, PopoverContent, PopoverTrigger } from '../ui/popover';

/** Secondary actions float above the conversation without changing its layout. */
export function MessageOptions({ children, hidden = false, triggerRef, align = 'start' }: {
  children: ReactNode; hidden?: boolean; triggerRef?: Ref<HTMLButtonElement>; align?: 'start' | 'end';
}) {
  const [open, setOpen] = useState(false);
  useEffect(() => { if (hidden) setOpen(false); }, [hidden]);

  return <Popover open={open && !hidden} onOpenChange={setOpen}>
    <PopoverTrigger asChild>
      <button ref={triggerRef} type="button" hidden={hidden} className="companion-message-options"
        aria-label="Message options" title="Message options">
        <MoreHorizontal size={19} aria-hidden="true" />
      </button>
    </PopoverTrigger>
    <PopoverContent align={align} side="top" sideOffset={6} collisionPadding={12}
      aria-label="Message options" className="product-surface science-product-theme companion-message-options-body"
      onCloseAutoFocus={event => {
        // Editing and replying both move focus to a text field.
        if (hidden || document.activeElement instanceof HTMLTextAreaElement) event.preventDefault();
      }}>
      {children}
    </PopoverContent>
  </Popover>;
}
