/**
 * Right-hand side panel used for the History panel (T06/D1) and the Chat panel (K09); each
 * caller supplies the body. Built on the shadcn Sheet (Radix Dialog), which traps focus, closes
 * on Esc and returns focus to the button that opened it (NFR005).
 */
import { X } from 'lucide-react';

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
  return (
    <Sheet open={open} onOpenChange={(next) => { if (!next) onClose(); }}>
      <SheetContent
        side="right"
        showCloseButton={false}
        // Why: without a description Radix expects aria-describedby to be opted out explicitly.
        {...(description ? {} : { 'aria-describedby': undefined })}
        className="w-full gap-0 p-0 sm:max-w-[420px]"
      >
        <SheetHeader className="flex-row items-start gap-3 border-b px-4 py-3">
          <div className="flex min-w-0 flex-1 flex-col gap-0.5">
            <SheetTitle className="text-body leading-snug">{title}</SheetTitle>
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
