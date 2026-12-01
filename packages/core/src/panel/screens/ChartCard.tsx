'use client'

import { type JSX, type ReactNode, useState } from 'react'

import { fill } from '../i18n/fill.js'
import type { PanelStrings } from '../i18n/strings.js'
import { Card, CardAction, CardContent, CardDescription, CardHeader } from '../ui/card.js'
import { Table, TableBody, TableCaption, TableCell, TableFooter, TableHead, TableHeader, TableRow } from '../ui/table.js'
import { ToggleGroup, ToggleGroupItem } from '../ui/toggle-group.js'
import { cn } from '../../utilities/ui.js'
import { BlockTitle } from './BlockTitle.js'

/** Every column but the first holds figures: on the right, in tabular digits. */
const cellClass = (column: number) => (column === 0 ? undefined : 'text-right tabular-nums')

/**
 * A chart in a card, with the switch «Gràfic / Taula» in its header: the table, with a header row, the figures on the
 * right and a total row, takes the chart's place (spec 4.5). The switch and the table are named after the chart, so
 * neither reads the same as another card's. `titleExtra` sits beside the title, a badge for instance.
 */
export function ChartCard({
  chart,
  lead,
  strings,
  table,
  testId,
  title,
  titleExtra,
}: {
  chart: ReactNode
  lead: string
  strings: PanelStrings
  table: { foot: (number | string)[]; head: string[]; rows: (number | string)[][] }
  testId?: string
  title: string
  titleExtra?: ReactNode
}): JSX.Element {
  const [shown, setShown] = useState<'chart' | 'table'>('chart')
  return (
    <Card data-testid={testId}>
      <CardHeader>
        <div className="flex flex-wrap items-center gap-2">
          <BlockTitle>{title}</BlockTitle>
          {titleExtra}
        </div>
        <CardDescription>{lead}</CardDescription>
        <CardAction>
          <ToggleGroup
            aria-label={fill(strings.chartViewLabel, { title })}
            onValueChange={(value) => {
              // A single choice that cannot be emptied: clicking the chosen side again keeps it.
              if (value === 'chart' || value === 'table') setShown(value)
            }}
            size="sm"
            type="single"
            value={shown}
            variant="outline"
          >
            <ToggleGroupItem value="chart">{strings.chartViewChart}</ToggleGroupItem>
            <ToggleGroupItem value="table">{strings.chartViewTable}</ToggleGroupItem>
          </ToggleGroup>
        </CardAction>
      </CardHeader>
      <CardContent className="min-w-0">
        {shown === 'chart' ? (
          chart
        ) : (
          <Table>
            <TableCaption className="sr-only">{fill(strings.chartTableLabel, { title })}</TableCaption>
            <TableHeader>
              <TableRow>
                {table.head.map((cell, column) => (
                  <TableHead className={cellClass(column)} key={column}>
                    {cell}
                  </TableHead>
                ))}
              </TableRow>
            </TableHeader>
            <TableBody>
              {table.rows.map((row, index) => (
                <TableRow key={index}>
                  {row.map((cell, column) => (
                    <TableCell className={cellClass(column)} key={column}>
                      {cell}
                    </TableCell>
                  ))}
                </TableRow>
              ))}
            </TableBody>
            <TableFooter>
              <TableRow>
                {table.foot.map((cell, column) => (
                  <TableCell className={cn('font-medium', cellClass(column))} key={column}>
                    {cell}
                  </TableCell>
                ))}
              </TableRow>
            </TableFooter>
          </Table>
        )}
      </CardContent>
    </Card>
  )
}
