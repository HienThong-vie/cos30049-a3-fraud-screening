/**
 * Right-hand side panel used for the History panel (T06/D1) and the Chat panel (K09); each
 * caller supplies the body. Built on the shadcn Sheet (Radix Dialog), which traps focus, closes
 * on Esc and returns focus to the button that opened it (NFR005).
 */
import { useLayoutEffect, useRef } from 'react';
import { X } from './icons.js';

import { cn } from '@/lib/utils';
import { Button } from './ui/button.jsx';
import { Sheet, SheetClose, SheetContent, SheetDescription, SheetHeader, SheetTitle } from './ui/sheet.jsx';

/**
 * @param {object} props
 * @param {boolean} props.open Whether the panel is shown.
 * @param {string} props.title Heading text (the dialog's accessible name).
 * @param {string} [props.description] One line under the title.
 * @param {() => void} props.onClose Close handler.
 * @param {import('react').ReactNode} props.children Panel body.
 * @param {boolean} [props.flush] True when the body manages its own padding and scrolling (chat).
 * @returns {JSX.Element} The sheet.
 */
export default function SlotDrawer({ open, title, description, onClose, children, flush = false }) {
  // The element that had focus when the panel opened (the History or Ask button).
  const openerRef = useRef(null);

  // Why a layout effect: it runs before Radix's focus scope (a passive effect) moves focus into the
  // panel, so document.activeElement is still the opener at this point.
  useLayoutEffect(() => {
    if (open) openerRef.current = document.activeElement;
  }, [open]);

  /**
   * Return focus to the opener on close (WCAG 2.4.3, defect P13-D1). The sheet is controlled from
   * buttons outside a SheetTrigger, and the opener re-renders while the panel is open (its count
   * changes), so Radix's own restore can land on the page body instead.
   * @param {Event} event Radix close-auto-focus event.
   */
  const restoreFocus = (event) => {
    const opener = openerRef.current;
    if (opener instanceof HTMLElement && opener.isConnected) {
      event.preventDefault();
      opener.focus();
    }
  };

  return (
    <Sheet open={open} onOpenChange={(next) => { if (!next) onClose(); }}>
      <SheetContent
        side="right"
        showCloseButton={false}
        onCloseAutoFocus={restoreFocus}
        // Why: without a description Radix expects aria-describedby to be opted out explicitly.
        {...(description ? {} : { 'aria-describedby': undefined })}
        className="w-full gap-0 border-l p-0 sm:max-w-[440px]"
      >
        <SheetHeader className="flex-row items-start gap-3 border-b px-5 py-4">
          <div className="flex min-w-0 flex-1 flex-col gap-0.5">
            <SheetTitle className="type-display text-2xl">{title}</SheetTitle>
            {description && <SheetDescription className="text-xs">{description}</SheetDescription>}
          </div>
          <SheetClose asChild>
            <Button variant="ghost" size="icon-sm" aria-label={`Close ${title}`}>
              <X aria-hidden />
            </Button>
          </SheetClose>
        </SheetHeader>
        <div className={cn('flex min-h-0 flex-1 flex-col', flush ? '' : 'overflow-y-auto p-4')}>{children}</div>
      </SheetContent>
    </Sheet>
  );
}
