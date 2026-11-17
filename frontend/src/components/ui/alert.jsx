/**
 * Alert (shadcn/ui, adapted): the notice block used for errors, warnings, decision-support and
 * synthetic-data notes. Tones follow the style guide: a hairline border plus a 3 px left rule in
 * the tone colour, an icon and text, never colour alone (NFR005).
 */
import * as React from "react"
import { cva } from "class-variance-authority";
import { cn } from "@/lib/utils"

const alertVariants = cva(
  "relative grid w-full grid-cols-[0_1fr] items-start gap-y-0.5 rounded-md border border-l-[3px] px-3.5 py-3 text-ui has-[>svg]:grid-cols-[calc(var(--spacing)*4)_1fr] has-[>svg]:gap-x-2.5 [&>svg]:size-4 [&>svg]:translate-y-0.5",
  {
    variants: {
      variant: {
        // Neutral note on a white panel, navy rule and icon.
        default: "border-border border-l-primary bg-card text-foreground [&>svg]:text-primary",
        // Quiet note on the canvas (synthetic-data notice and similar).
        muted: "border-border border-l-line-strong bg-muted text-ink-2 [&>svg]:text-muted-foreground",
        // Ochre: fairness warning and "check by hand". Text in review-fg (6.70:1 on the tint).
        warning: "border-review-border border-l-review bg-review-bg text-review-fg [&>svg]:text-review",
        // Red: request failures and validation summaries only.
        destructive: "border-error-border border-l-destructive bg-error-bg text-error-fg [&>svg]:text-destructive",
      },
    },
    defaultVariants: {
      variant: "default",
    },
  }
)

/**
 * @param {object} props
 * @param {'default'|'muted'|'warning'|'destructive'} [props.variant] Tone.
 * @returns {JSX.Element} The notice. Pass `role` to override the default "alert".
 */
const Alert = React.forwardRef(function Alert({
  className,
  variant,
  ...props
}, ref) {
  return (
    <div
      data-slot="alert"
      role="alert"
      className={cn(alertVariants({ variant }), className)}
      ref={ref}
      {...props}
    />
  )
})

/** @returns {JSX.Element} The bold first line of the notice. */
function AlertTitle({
  className,
  ...props
}) {
  return (
    <div
      data-slot="alert-title"
      className={cn(
        "col-start-2 min-h-4 font-semibold",
        className
      )}
      {...props}
    />
  )
}

/** @returns {JSX.Element} The notice body; inherits the tone's text colour. */
function AlertDescription({
  className,
  ...props
}) {
  return (
    <div
      data-slot="alert-description"
      className={cn(
        "col-start-2 grid justify-items-start gap-1.5 text-ui [&_p]:leading-relaxed",
        className
      )}
      {...props}
    />
  )
}

/** @returns {JSX.Element} Actions row (for example Retry) placed under the text. */
function AlertAction({
  className,
  ...props
}) {
  return (
    <div
      data-slot="alert-action"
      className={cn("col-start-2 mt-1.5 flex flex-wrap gap-2", className)}
      {...props}
    />
  )
}

export { Alert, AlertTitle, AlertDescription, AlertAction }
