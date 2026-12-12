import * as React from "react"

import { cn } from "@/lib/utils"

function Input({ className, type, onWheel, onKeyDown, ...props }: React.ComponentProps<"input">) {
  const isNumber = type === "number"

  const handleWheel = (event: React.WheelEvent<HTMLInputElement>) => {
    // Stop the scroll wheel from changing a focused number input's value.
    if (isNumber) {
      event.currentTarget.blur()
    }
    onWheel?.(event)
  }

  const handleKeyDown = (event: React.KeyboardEvent<HTMLInputElement>) => {
    // Number inputs change only by typing digits: block arrow-key stepping and exponent/plus signs.
    if (isNumber && ["ArrowUp", "ArrowDown", "e", "E", "+"].includes(event.key)) {
      event.preventDefault()
    }
    onKeyDown?.(event)
  }

  return (
    <input
      type={type}
      onWheel={handleWheel}
      onKeyDown={handleKeyDown}
      data-slot="input"
      className={cn(
        "border-input file:text-foreground placeholder:text-muted-foreground selection:bg-primary selection:text-primary-foreground flex h-9 w-full min-w-0 rounded-md border bg-transparent px-3 py-1 text-base shadow-xs transition-[color,box-shadow] outline-none file:inline-flex file:h-7 file:border-0 file:bg-transparent file:text-sm file:font-medium disabled:pointer-events-none disabled:cursor-not-allowed disabled:opacity-50 md:text-sm",
        "focus-visible:border-ring focus-visible:ring-ring/50 focus-visible:ring-[3px]",
        "aria-invalid:ring-destructive/20 dark:aria-invalid:ring-destructive/40 aria-invalid:border-destructive",
        isNumber && "[appearance:textfield] [&::-webkit-inner-spin-button]:appearance-none [&::-webkit-outer-spin-button]:appearance-none",
        className
      )}
      {...props}
    />
  )
}

export { Input }
