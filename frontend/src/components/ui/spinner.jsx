/**
 * Spinner: small busy indicator inside buttons and the chat pending row.
 * From shadcn/ui (new-york style, Radix base), restyled to the project tokens in index.css.
 */
import { cn } from "@/lib/utils"
import { Loader2Icon } from '@/components/icons.js'

/** Spinner: styled wrapper; extra props pass through to the element. */
function Spinner({
  className,
  ...props
}) {
  return (
    <Loader2Icon
      aria-hidden="true"
      className={cn("size-4 animate-spin", className)}
      {...props}
    />
  )
}

export { Spinner }
