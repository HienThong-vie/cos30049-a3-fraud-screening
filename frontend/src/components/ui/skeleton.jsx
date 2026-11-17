import { cn } from "@/lib/utils"

/**
 * Loading placeholder. When it carries an aria-label it is announced as a status, so the
 * label ("Loading the model card") is allowed and read; otherwise it is hidden from assistive tech.
 */
function Skeleton({
  className,
  ...props
}) {
  const named = Boolean(props["aria-label"])
  return (
    <div
      data-slot="skeleton"
      role={named ? "status" : undefined}
      aria-hidden={named ? undefined : true}
      className={cn("animate-pulse rounded-md bg-muted", className)}
      {...props}
    />
  )
}

export { Skeleton }
