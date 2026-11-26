import type { JSX, ReactNode } from 'react'

/** The top of an own screen: its serif title, one line saying what it is for and, optionally, its main action. */
export function ScreenHeader({ action, lead, title }: { action?: ReactNode; lead: string; title: string }): JSX.Element {
  return (
    <header className="flex flex-wrap items-end justify-between gap-4">
      <div className="flex min-w-0 flex-col gap-1">
        <h1 className="font-serif text-4xl leading-tight font-normal tracking-tight">{title}</h1>
        <p className="text-muted-foreground">{lead}</p>
      </div>
      {action}
    </header>
  )
}
