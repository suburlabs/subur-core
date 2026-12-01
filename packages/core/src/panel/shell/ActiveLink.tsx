'use client'
import Link from 'next/link'
import { usePathname } from 'next/navigation'
import type { ComponentProps, ReactNode } from 'react'

import { SidebarMenuButton } from '../ui/sidebar.js'

/** A sidebar menu button that links somewhere and marks itself as the current page: exact for the home, by prefix for the
 *  rest (a page editor keeps Pages active). `tooltip` shows the link's name on hover and focus while the sidebar is folded
 *  to its icons. */
export function ActiveLink({
  children,
  className,
  exact,
  href,
  size,
  tooltip,
}: {
  children: ReactNode
  className?: string
  exact: boolean
  href: string
  size?: ComponentProps<typeof SidebarMenuButton>['size']
  tooltip?: string
}) {
  const pathname = usePathname()
  const active = pathname !== null && (pathname === href || (!exact && pathname.startsWith(`${href}/`)))
  return (
    <SidebarMenuButton asChild className={className} isActive={active} size={size} tooltip={tooltip}>
      <Link aria-current={active ? 'page' : undefined} href={href}>
        {children}
      </Link>
    </SidebarMenuButton>
  )
}
