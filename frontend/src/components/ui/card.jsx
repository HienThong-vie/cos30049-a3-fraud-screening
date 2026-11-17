/**
 * Card: the flat hairline panel that frames each section of a screen.
 * From shadcn/ui (new-york style, Radix base), restyled to the project tokens in index.css.
 */
import * as React from "react"
import { cn } from "@/lib/utils"

// forwardRef: chart panels pass a ref to find their plot for PNG export (React 18 needs it).
const Card = React.forwardRef(function Card({
  className,
  ...props
}, ref) {
  return (
    <div
      ref={ref}
      data-slot="card"
      className={cn(
        "flex min-w-0 flex-col gap-4 rounded-lg border bg-card py-4 text-card-foreground sm:py-5",
        className
      )}
      {...props}
    />
  )
})

/** CardHeader: styled wrapper; extra props pass through to the element. */
function CardHeader({
  className,
  ...props
}) {
  return (
    <div
      data-slot="card-header"
      className={cn(
        "@container/card-header grid auto-rows-min grid-rows-[auto_auto] items-start gap-1 px-4 has-data-[slot=card-action]:grid-cols-[1fr_auto] sm:px-5 [.border-b]:pb-4",
        className
      )}
      {...props}
    />
  )
}

/** CardTitle: styled wrapper; extra props pass through to the element. */
function CardTitle({
  className,
  ...props
}) {
  return (
    <div
      data-slot="card-title"
      className={cn("text-body leading-snug font-semibold", className)}
      {...props}
    />
  )
}

/** CardDescription: styled wrapper; extra props pass through to the element. */
function CardDescription({
  className,
  ...props
}) {
  return (
    <div
      data-slot="card-description"
      className={cn("text-ui text-muted-foreground", className)}
      {...props}
    />
  )
}

/** CardAction: styled wrapper; extra props pass through to the element. */
function CardAction({
  className,
  ...props
}) {
  return (
    <div
      data-slot="card-action"
      className={cn(
        "col-start-2 row-span-2 row-start-1 self-start justify-self-end",
        className
      )}
      {...props}
    />
  )
}

/** CardContent: styled wrapper; extra props pass through to the element. */
function CardContent({
  className,
  ...props
}) {
  return (
    <div
      data-slot="card-content"
      className={cn("min-w-0 px-4 sm:px-5", className)}
      {...props}
    />
  )
}

/** CardFooter: styled wrapper; extra props pass through to the element. */
function CardFooter({
  className,
  ...props
}) {
  return (
    <div
      data-slot="card-footer"
      className={cn("flex flex-wrap items-center gap-2 px-4 sm:px-5 [.border-t]:pt-4", className)}
      {...props}
    />
  )
}

export {
  Card,
  CardHeader,
  CardFooter,
  CardTitle,
  CardAction,
  CardDescription,
  CardContent,
}
