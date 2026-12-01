'use client'
import { useTheme } from '@payloadcms/ui'
import { MoonIcon, SunIcon } from 'lucide-react'

import { Button } from '../ui/button.js'
import { Tooltip, TooltipContent, TooltipTrigger } from '../ui/tooltip.js'

/** The light/dark switch: one icon button, as on the public site, that switches to the other theme and is named after it.
 *  The engine's theme is the only theme state (design spec §4.4): this writes the engine's preference (its cookie and
 *  `html[data-theme]`), so our screens and the engine's always agree. */
export function ThemeToggle({ toDark, toLight }: { toDark: string; toLight: string }) {
  const { setTheme, theme } = useTheme()
  const dark = theme === 'dark'
  const label = dark ? toLight : toDark
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <Button aria-label={label} className="shrink-0" data-testid="theme-toggle" onClick={() => setTheme(dark ? 'light' : 'dark')} size="icon-sm" variant="ghost">
          {dark ? <SunIcon /> : <MoonIcon />}
        </Button>
      </TooltipTrigger>
      <TooltipContent side="top">{label}</TooltipContent>
    </Tooltip>
  )
}
