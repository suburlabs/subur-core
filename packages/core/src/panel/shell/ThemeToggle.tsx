'use client'
import { useTheme } from '@payloadcms/ui'
import { MoonIcon, SunIcon } from 'lucide-react'

import { ToggleGroup, ToggleGroupItem } from '../ui/toggle-group.js'

/** The light/dark switch. The engine's theme is the only theme state (design spec §4.4): this writes the engine's preference
 *  (its cookie and `html[data-theme]`), so our screens and the engine's always agree. */
export function ThemeToggle({ dark, label, light }: { dark: string; label: string; light: string }) {
  const { setTheme, theme } = useTheme()
  return (
    <ToggleGroup
      aria-label={label}
      className="w-full"
      onValueChange={(value) => {
        if (value === 'light' || value === 'dark') setTheme(value)
      }}
      type="single"
      value={theme}
      variant="outline"
    >
      <ToggleGroupItem className="flex-1" data-testid="theme-light" value="light">
        <SunIcon />
        {light}
      </ToggleGroupItem>
      <ToggleGroupItem className="flex-1" data-testid="theme-dark" value="dark">
        <MoonIcon />
        {dark}
      </ToggleGroupItem>
    </ToggleGroup>
  )
}
