/**
 * Table: data tables for figures, with right-aligned numeric columns.
 * From shadcn/ui (new-york style, Radix base), restyled to the project tokens in index.css.
 */
import * as React from "react"
import { cn } from "@/lib/utils"

/**
 * @param {object} props
 * @param {object} [props.containerProps] Attributes for the scrolling wrapper, for example
 *   tabIndex, role="region" and an aria-label, so a wide table can be scrolled by keyboard.
 * @param {string} [props.containerClassName] Extra classes for the wrapper (for example a max height).
 */
function Table({
  className,
  containerProps,
  containerClassName,
  ...props
}) {
  return (
    <div
      data-slot="table-container"
      className={cn("relative w-full overflow-x-auto", containerClassName)}
      {...containerProps}
    >
      <table
        data-slot="table"
        className={cn("w-full caption-bottom text-ui", className)}
        {...props}
      />
    </div>
  )
}

/** TableHeader: styled wrapper; extra props pass through to the element. */
function TableHeader({
  className,
  ...props
}) {
  return (
    <thead
      data-slot="table-header"
      className={cn("[&_tr]:border-b", className)}
      {...props}
    />
  )
}

/** TableBody: styled wrapper; extra props pass through to the element. */
function TableBody({
  className,
  ...props
}) {
  return (
    <tbody
      data-slot="table-body"
      className={cn("[&_tr:last-child]:border-0", className)}
      {...props}
    />
  )
}

/** TableFooter: styled wrapper; extra props pass through to the element. */
function TableFooter({
  className,
  ...props
}) {
  return (
    <tfoot
      data-slot="table-footer"
      className={cn(
        "border-t bg-muted/50 font-medium [&>tr]:last:border-b-0",
        className
      )}
      {...props}
    />
  )
}

/** TableRow: styled wrapper; extra props pass through to the element. */
function TableRow({
  className,
  ...props
}) {
  return (
    <tr
      data-slot="table-row"
      className={cn(
        "border-b transition-colors hover:bg-background has-aria-expanded:bg-muted/50 data-[state=selected]:bg-muted",
        className
      )}
      {...props}
    />
  )
}

/** TableHead: styled wrapper; extra props pass through to the element. */
function TableHead({
  className,
  ...props
}) {
  return (
    <th
      data-slot="table-head"
      className={cn(
        "h-9 bg-muted px-3 text-left align-middle text-xs font-semibold whitespace-nowrap text-ink-2 [&:has([role=checkbox])]:pr-0 [&>[role=checkbox]]:translate-y-[2px]",
        className
      )}
      {...props}
    />
  )
}

/** TableCell: styled wrapper; extra props pass through to the element. */
function TableCell({
  className,
  ...props
}) {
  return (
    <td
      data-slot="table-cell"
      className={cn(
        "px-3 py-2 align-middle whitespace-nowrap [&:has([role=checkbox])]:pr-0 [&>[role=checkbox]]:translate-y-[2px]",
        className
      )}
      {...props}
    />
  )
}

/** TableCaption: styled wrapper; extra props pass through to the element. */
function TableCaption({
  className,
  ...props
}) {
  return (
    <caption
      data-slot="table-caption"
      className={cn("mt-2 text-left text-xs text-muted-foreground", className)}
      {...props}
    />
  )
}

export {
  Table,
  TableHeader,
  TableBody,
  TableFooter,
  TableHead,
  TableRow,
  TableCell,
  TableCaption,
}
