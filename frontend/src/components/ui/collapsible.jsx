/**
 * Collapsible: open and close one Assess form section (FR001, NFR006).
 * From shadcn/ui (new-york style, Radix base), restyled to the project tokens in index.css.
 */
import { Collapsible as CollapsiblePrimitive } from "radix-ui"

/** Collapsible: styled wrapper; extra props pass through to the element. */
function Collapsible({
  ...props
}) {
  return <CollapsiblePrimitive.Root data-slot="collapsible" {...props} />
}

/** CollapsibleTrigger: styled wrapper; extra props pass through to the element. */
function CollapsibleTrigger({
  ...props
}) {
  return (
    <CollapsiblePrimitive.CollapsibleTrigger
      data-slot="collapsible-trigger"
      {...props}
    />
  )
}

/** CollapsibleContent: styled wrapper; extra props pass through to the element. */
function CollapsibleContent({
  ...props
}) {
  return (
    <CollapsiblePrimitive.CollapsibleContent
      data-slot="collapsible-content"
      {...props}
    />
  )
}

export { Collapsible, CollapsibleTrigger, CollapsibleContent }
