import Image from "next/image"
import { cn } from "@/lib/utils"

interface BrandLogoProps {
  size?: number
  alt?: string
  priority?: boolean
  className?: string
}

export function BrandLogo({
  size = 36,
  alt = "",
  priority = false,
  className,
}: BrandLogoProps) {
  return (
    <Image
      src="/images/scamshield-logo.png"
      alt={alt}
      width={size}
      height={size}
      priority={priority}
      className={cn("shrink-0 object-contain select-none", className)}
    />
  )
}
