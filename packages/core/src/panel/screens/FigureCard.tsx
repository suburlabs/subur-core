import type { JSX } from 'react'

import { Card, CardDescription, CardFooter, CardHeader, CardTitle } from '../ui/card.js'

/**
 * One figure of a screen's summary: what it counts, the number, and what the number covers. Without a number (a source
 * that is not connected) the card shows only the note, never a zero. Sized by the nearest `@container`.
 */
export function FigureCard({ label, note, testId, value }: { label: string; note: string; testId?: string; value: number | null }): JSX.Element {
  return (
    <Card className="gap-1 py-3 @min-[560px]:gap-2 @min-[560px]:py-4" data-testid={testId}>
      <CardHeader className="px-3 @min-[560px]:px-4">
        <CardDescription>{label}</CardDescription>
        {value !== null && <CardTitle className="text-2xl font-semibold tabular-nums @min-[560px]:text-3xl">{value}</CardTitle>}
      </CardHeader>
      <CardFooter className="px-3 text-xs text-muted-foreground @min-[560px]:px-4 @min-[560px]:text-sm">{note}</CardFooter>
    </Card>
  )
}
