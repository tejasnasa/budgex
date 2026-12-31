import type * as React from "react"
import {
  RiBookOpenLine,
  RiBriefcaseLine,
  RiBusLine,
  RiGiftLine,
  RiHandCoinLine,
  RiHeartPulseLine,
  RiHome4Line,
  RiMovie2Line,
  RiPlaneLine,
  RiPriceTag3Line,
  RiReceiptLine,
  RiRestaurantLine,
  RiShoppingBag3Line,
  type RemixiconComponentType,
} from "@remixicon/react"
import { cn } from "cn"

const ICONS: Record<string, RemixiconComponentType> = {
  food: RiRestaurantLine,
  transport: RiBusLine,
  rent: RiHome4Line,
  home: RiHome4Line,
  shopping: RiShoppingBag3Line,
  entertainment: RiMovie2Line,
  health: RiHeartPulseLine,
  bills: RiReceiptLine,
  salary: RiBriefcaseLine,
  education: RiBookOpenLine,
  travel: RiPlaneLine,
  gifts: RiGiftLine,
  savings: RiHandCoinLine,
  other: RiPriceTag3Line,
}

const SIZES = {
  sm: "size-7 [&_svg]:size-3.5",
  md: "size-9 [&_svg]:size-4",
  lg: "size-11 [&_svg]:size-5",
} as const

interface CategoryIconProps {
  icon?: string
  color?: number
  label?: string
  size?: keyof typeof SIZES
  className?: string
}

function CategoryIcon({
  icon = "other",
  color = 1,
  label,
  size = "md",
  className,
}: CategoryIconProps) {
  const Icon = ICONS[icon] ?? RiPriceTag3Line
  const index = ((((color - 1) % 12) + 12) % 12) + 1
  const colorVar = `var(--category-${index})`

  return (
    <span
      role={label ? "img" : undefined}
      aria-label={label}
      aria-hidden={label ? undefined : "true"}
      data-slot="category-icon"
      className={cn(
        "inline-flex shrink-0 items-center justify-center rounded-[2px] border",
        SIZES[size],
        className
      )}
      style={{
        color: colorVar,
        backgroundColor: `color-mix(in oklch, ${colorVar} 11%, var(--card))`,
        borderColor: `color-mix(in oklch, ${colorVar} 45%, var(--card))`,
      }}
    >
      <Icon aria-hidden="true" />
    </span>
  )
}

export { CategoryIcon }
