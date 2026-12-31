import { type RefObject, type ReactNode } from 'react';
import * as Dialog from '@radix-ui/react-dialog';
import { Link, useLocation } from 'react-router';
import { LogOut, Phone, UserRound, X } from 'lucide-react';
import { useAuth } from '../../contexts/AuthContext';
import { ThemeToggle } from '../ThemeToggle';

interface MobileMenuProps {
  companion?: boolean;
  open: boolean; onOpenChange: (open: boolean) => void;
  trigger: RefObject<HTMLButtonElement>; navigation: ReactNode; accountName: string; pickerOpen: boolean;
}

export function PersonalAssistantMenu({ companion, open, onOpenChange, trigger, navigation, accountName, pickerOpen }: MobileMenuProps) {
  const location = useLocation();
  const { logout } = useAuth();
  return <Dialog.Root open={open} onOpenChange={onOpenChange}>
    <Dialog.Portal>
      <Dialog.Overlay className="app-nav-scrim" />
      <Dialog.Content data-companion-menu={companion || undefined} className="app-menu-dialog product-surface science-product-theme personal-chat-options"
        onCloseAutoFocus={event => { event.preventDefault(); if (!pickerOpen) trigger.current?.focus(); }}>
        <Dialog.Title>Menu</Dialog.Title>
        <Dialog.Description className="sr-only">Navigate your Sapiens and manage your account.</Dialog.Description>
        <Dialog.Close className="app-dialog-close" aria-label="Close menu"><X size={20} aria-hidden="true" /></Dialog.Close>
        <div className="personal-chat-menu">
          <nav aria-label="Main navigation">{navigation}</nav>
          {companion ? <h3>Your account <small>{accountName}</small></h3> : <p className="mobile-menu-account">{accountName}</p>}
          <nav aria-label="Account"><Link to={companion ? '/companion/profile' : '/account/profile'} state={companion ? location.state : undefined} onClick={() => onOpenChange(false)}>{companion && <UserRound size={18} aria-hidden="true" />}My profile</Link>
            {companion && <Link state={location.state} to={location.pathname + '?view=whatsapp'} onClick={() => onOpenChange(false)}>
              <Phone size={18} aria-hidden="true" /><span>WhatsApp number<small>Save your number for later linking</small></span>
            </Link>}
          </nav>
          <div className="personal-chat-theme"><span>Appearance</span><ThemeToggle /></div>
          <button type="button" onClick={() => void logout()}><LogOut size={16} aria-hidden="true" />Sign out</button>
        </div>
      </Dialog.Content>
    </Dialog.Portal>
  </Dialog.Root>;
}
