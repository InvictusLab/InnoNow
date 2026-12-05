import { Link } from "@tanstack/react-router"

import { cn } from "@/lib/utils"

interface LogoProps {
  variant?: "full" | "icon" | "responsive"
  className?: string
  asLink?: boolean
}

function LogoSvg({
  iconOnly = false,
  className,
}: {
  iconOnly?: boolean
  className?: string
}) {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox={iconOnly ? "0 0 128 128" : "0 0 620 128"}
      fill="currentColor"
      role="img"
      aria-label="InnoNow"
      className={cn("text-primary", className)}
    >
      <circle cx="64" cy="64" r="60" />
      <g fill="var(--logo-foreground, #FFFFFF)">
        <path d="M57 18L51 30H64L39 46L44 34H32Z" />
        <path d="M23 96L39 49H54L73 73L85 42L102 30L82 96H67L48 71L40 96Z" />
      </g>
      {!iconOnly && (
        <text
          x="138"
          y="97"
          fontFamily="Arial, Helvetica, sans-serif"
          fontSize="100"
          fontWeight="900"
          fontStyle="italic"
          letterSpacing="-5"
        >
          InnoNow
        </text>
      )}
    </svg>
  )
}

export function Logo({
  variant = "full",
  className,
  asLink = true,
}: LogoProps) {
  const content =
    variant === "responsive" ? (
      <>
        <LogoSvg
          className={cn(
            "h-6 w-auto group-data-[collapsible=icon]:hidden",
            className,
          )}
        />
        <LogoSvg
          iconOnly
          className={cn(
            "size-5 hidden group-data-[collapsible=icon]:block",
            className,
          )}
        />
      </>
    ) : (
      <LogoSvg
        iconOnly={variant === "icon"}
        className={cn(variant === "full" ? "h-6 w-auto" : "size-5", className)}
      />
    )

  if (!asLink) {
    return content
  }

  return <Link to="/">{content}</Link>
}
