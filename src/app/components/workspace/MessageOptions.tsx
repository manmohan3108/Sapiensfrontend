import { useEffect, useState, type ReactNode, type Ref } from 'react';
import { ChevronDown } from 'lucide-react';
import { Popover, PopoverContent, PopoverTrigger } from '../ui/popover';

/** Secondary actions float above the conversation without changing its layout. */
export function MessageOptions({ children, timestamp, hidden = false, triggerRef, align = 'start' }: {
  children: ReactNode; timestamp?: string; hidden?: boolean; triggerRef?: Ref<HTMLButtonElement>; align?: 'start' | 'end';
}) {
  const time = timestamp && new Date(timestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
  const [open, setOpen] = useState(false);
  useEffect(() => { if (hidden) setOpen(false); }, [hidden]);

  return <Popover open={open && !hidden} onOpenChange={setOpen}>
    <PopoverTrigger asChild>
      <button ref={triggerRef} type="button" hidden={hidden} className="companion-message-options"
        aria-label={time ? `Message options, ${time}` : 'Message options'} title="Message options">
        {time && <time dateTime={timestamp}>{time}</time>}
        <ChevronDown size={15} aria-hidden="true" />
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
