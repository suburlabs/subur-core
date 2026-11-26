'use client'
import Link from 'next/link'
import { usePathname } from 'next/navigation'
import type { ComponentProps, ReactNode } from 'react'

import { SidebarMenuButton } from '../ui/sidebar.js'

/** A sidebar menu button that links somewhere and marks itself as the current page: exact for the home, by prefix for the
 *  rest (a page editor keeps Pages active). */
export function ActiveLink({
  children,
  exact,
  href,
  size,
}: {
  children: ReactNode
  exact: boolean
  href: string
  size?: ComponentProps<typeof SidebarMenuButton>['size']
}) {
  const pathname = usePathname()
  const active = pathname !== null && (pathname === href || (!exact && pathname.startsWith(`${href}/`)))
  return (
    <SidebarMenuButton asChild isActive={active} size={size}>
      <Link aria-current={active ? 'page' : undefined} href={href}>
        {children}
      </Link>
    </SidebarMenuButton>
  )
}
