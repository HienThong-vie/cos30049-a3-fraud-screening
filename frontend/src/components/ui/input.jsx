/**
 * Input: the text input used for number fields (FR001).
 * From shadcn/ui (new-york style, Radix base), restyled to the project tokens in index.css.
 */
import * as React from "react"
import { cn } from "@/lib/utils"

/** Input: styled wrapper; extra props pass through to the element. */
const Input = React.forwardRef(function Input({
  className,
  type,
  ...props
}, ref) {
  return (
    <input
      type={type}
      data-slot="input"
      className={cn(
        "h-9 w-full min-w-0 rounded-md border border-input bg-card px-3 py-1 text-base transition-[color,box-shadow] outline-none selection:bg-primary selection:text-primary-foreground file:inline-flex file:h-7 file:border-0 file:bg-card file:text-sm file:font-medium file:text-foreground placeholder:text-muted-foreground disabled:pointer-events-none disabled:cursor-not-allowed disabled:opacity-50 md:text-sm dark:bg-input/30",
        "focus-visible:border-ring",
        "aria-invalid:border-2 aria-invalid:border-destructive",
        className
      )}
      ref={ref}
      {...props}
    />
  )
})

export { Input }
