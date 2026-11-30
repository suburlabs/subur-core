'use client'

// TEMPORARY (dashboard visual pass, task 1): a preview of the stock third-party components inside the real panel, so the
// owner can judge them with our theme before the screens that use them are built. Invented data only. Removed later.
import { ca } from 'date-fns/locale'
import { InboxIcon } from 'lucide-react'
import { type JSX, useState } from 'react'
import { Area, AreaChart, CartesianGrid, Funnel, FunnelChart, LabelList, Pie, PieChart, XAxis } from 'recharts'

import { EventCalendar } from '../reui/event-calendar/event-calendar.js'
import { EventCalendarContent } from '../reui/event-calendar/event-calendar-content.js'
import { EventCalendarNav } from '../reui/event-calendar/event-calendar-nav.js'
import type { CalendarEvent } from '../reui/event-calendar/event-calendar-types.js'
import { Frame, FrameDescription, FrameHeader, FramePanel, FrameTitle } from '../reui/frame.js'
import { Badge } from '../reui/badge.js'
import { IconTile } from '../reui/icon-tile.js'
import { Kanban, KanbanBoard, KanbanColumn, KanbanColumnContent, KanbanItem, KanbanItemHandle, KanbanOverlay } from '../reui/kanban.js'
import { Timeline, TimelineContent, TimelineDate, TimelineHeader, TimelineIndicator, TimelineItem, TimelineSeparator, TimelineTitle } from '../reui/timeline.js'
import { Button } from '../ui/button.js'
import { type ChartConfig, ChartContainer, ChartTooltip, ChartTooltipContent } from '../ui/chart.js'
import { Empty, EmptyDescription, EmptyHeader, EmptyMedia, EmptyTitle } from '../ui/empty.js'
import { Progress } from '../ui/progress.js'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '../ui/table.js'
import { useNotify } from './notify.js'

/** One row per badge tone: ReUI's light variants read their own tokens (`--success`, `--warning`, `--info`). */
const ROWS = [
  { name: 'Marta Inventada', progress: 20, status: 'Nou', variant: 'primary-light' },
  { name: 'Núria Exemple', progress: 55, status: 'Pressupost', variant: 'warning-light' },
  { name: 'Clara Suposada', progress: 100, status: 'Acceptat', variant: 'success-light' },
  { name: 'Mireia Fictícia', progress: 70, status: 'Seguiment', variant: 'info-light' },
] as const

const VISITS = [
  { month: 'jul', web: 186, form: 42 },
  { month: 'ago', web: 205, form: 51 },
  { month: 'set', web: 237, form: 48 },
  { month: 'oct', web: 173, form: 39 },
  { month: 'nov', web: 209, form: 57 },
  { month: 'des', web: 264, form: 63 },
]
const visitsConfig = {
  web: { color: 'var(--chart-1)', label: 'Visites' },
  form: { color: 'var(--chart-2)', label: 'Formularis' },
} satisfies ChartConfig

const CHANNELS = [
  { channel: 'web', count: 48, fill: 'var(--color-web)' },
  { channel: 'phone', count: 21, fill: 'var(--color-phone)' },
  { channel: 'email', count: 14, fill: 'var(--color-email)' },
  { channel: 'whatsapp', count: 11, fill: 'var(--color-whatsapp)' },
  { channel: 'other', count: 6, fill: 'var(--color-other)' },
]
const channelsConfig = {
  count: { label: 'Contactes' },
  web: { color: 'var(--chart-1)', label: 'Web' },
  phone: { color: 'var(--chart-2)', label: 'Telèfon' },
  email: { color: 'var(--chart-3)', label: 'Correu' },
  whatsapp: { color: 'var(--chart-4)', label: 'WhatsApp' },
  other: { color: 'var(--chart-5)', label: 'Altres' },
} satisfies ChartConfig

const STAGES = [
  { fill: 'var(--chart-stage-1)', name: 'Nous', value: 64 },
  { fill: 'var(--chart-stage-2)', name: 'Contactats', value: 41 },
  { fill: 'var(--chart-stage-3)', name: 'Pressupost', value: 23 },
  { fill: 'var(--chart-stage-4)', name: 'Acceptats', value: 12 },
  { fill: 'var(--chart-stage-closed)', name: 'Tancats', value: 9 },
]
const stagesConfig = { value: { label: 'Contactes' } } satisfies ChartConfig

type Card = { id: string; title: string; who: string }
const BOARD: Record<string, Card[]> = {
  todo: [
    { id: 'c1', title: 'Pressupost de cuina', who: 'Marta Inventada' },
    { id: 'c2', title: 'Visita al pis', who: 'Núria Exemple' },
  ],
  doing: [
    { id: 'c3', title: 'Reforma del bany', who: 'Clara Suposada' },
    { id: 'c4', title: 'Canvi de finestres', who: 'Mireia Fictícia' },
  ],
  done: [
    { id: 'c5', title: 'Pintar la façana', who: 'Anna Exemple' },
    { id: 'c6', title: 'Parquet del menjador', who: 'Laura Suposada' },
  ],
}
const COLUMN_TITLES: Record<string, string> = { doing: 'En curs', done: 'Fet', todo: 'Per fer' }

/** Fixed dates: the preview renders the same on the server and in the browser. Three event colours: the default (primary),
 *  a chart token and one of the calendar's own palette presets (a Tailwind palette variable). */
const EVENTS: CalendarEvent[] = [
  { end: new Date(2026, 11, 3, 10, 30), id: 'e1', start: new Date(2026, 11, 3, 9, 0), title: 'Visita: Marta Inventada' },
  { color: 'var(--chart-1)', end: new Date(2026, 11, 10, 13, 0), id: 'e2', start: new Date(2026, 11, 10, 12, 0), title: 'Trucada amb la Núria' },
  { color: 'var(--color-violet-500)', end: new Date(2026, 11, 17, 18, 0), id: 'e3', start: new Date(2026, 11, 17, 16, 30), title: 'Pressupost del bany' },
]

function Section({ children, description, title }: { children: React.ReactNode; description: string; title: string }): JSX.Element {
  return (
    <Frame>
      <FramePanel>
        <FrameHeader>
          <FrameTitle>{title}</FrameTitle>
          <FrameDescription>{description}</FrameDescription>
        </FrameHeader>
        {children}
      </FramePanel>
    </Frame>
  )
}

export function PreviewScreen(): JSX.Element {
  const [board, setBoard] = useState(BOARD)
  const notify = useNotify()
  return (
    <div className="mx-auto flex max-w-6xl flex-col gap-6 p-4 md:p-8" data-testid="preview-screen">
      <header className="flex flex-col gap-1">
        <h1 className="font-serif text-4xl leading-tight font-normal tracking-tight">Vista prèvia</h1>
        <p className="text-muted-foreground">Components de sèrie amb el tema del panell i dades inventades. Pantalla temporal.</p>
      </header>

      <div className="grid gap-6 lg:grid-cols-3">
        <Section description="Gràfic d'àrea, tokens --chart-1 i --chart-2" title="Visites">
          <ChartContainer className="aspect-auto h-56 w-full" config={visitsConfig}>
            <AreaChart accessibilityLayer data={VISITS} margin={{ left: 8, right: 8 }}>
              <CartesianGrid vertical={false} />
              <XAxis axisLine={false} dataKey="month" tickLine={false} tickMargin={8} />
              <ChartTooltip content={<ChartTooltipContent indicator="line" />} cursor={false} />
              <Area dataKey="web" fill="var(--color-web)" fillOpacity={0.25} stroke="var(--color-web)" type="natural" />
              <Area dataKey="form" fill="var(--color-form)" fillOpacity={0.25} stroke="var(--color-form)" type="natural" />
            </AreaChart>
          </ChartContainer>
        </Section>
        <Section description="Anell, tokens --chart-1 … --chart-5" title="Canals">
          <ChartContainer className="mx-auto aspect-square max-h-56" config={channelsConfig}>
            <PieChart>
              <ChartTooltip content={<ChartTooltipContent hideLabel />} cursor={false} />
              <Pie data={CHANNELS} dataKey="count" innerRadius={56} nameKey="channel" strokeWidth={4} />
            </PieChart>
          </ChartContainer>
        </Section>
        <Section description="Embut de la llibreria (Funnel), tokens --chart-stage-*" title="Embut">
          <ChartContainer className="aspect-auto h-56 w-full" config={stagesConfig}>
            <FunnelChart margin={{ right: 88 }}>
              <ChartTooltip content={<ChartTooltipContent hideLabel nameKey="name" />} cursor={false} />
              <Funnel data={STAGES} dataKey="value" isAnimationActive={false} nameKey="name">
                <LabelList className="fill-foreground" dataKey="name" position="right" stroke="none" />
              </Funnel>
            </FunnelChart>
          </ChartContainer>
        </Section>
      </div>

      <Section description="Tres columnes emmarcades, sis targetes; s'arrosseguen" title="Tauler">
        <Kanban getItemValue={(card) => card.id} onValueChange={setBoard} value={board}>
          <KanbanBoard>
            {Object.entries(board).map(([column, cards]) => (
              <KanbanColumn key={column} value={column}>
                <Frame spacing="sm">
                  <FramePanel>
                    <h3 className="mb-2 text-sm font-medium">
                      {COLUMN_TITLES[column]} <span className="text-muted-foreground">{cards.length}</span>
                    </h3>
                    <KanbanColumnContent className="min-h-16" value={column}>
                      {cards.map((card) => (
                        <KanbanItem key={card.id} value={card.id}>
                          <KanbanItemHandle className="bg-card flex flex-col gap-1 rounded-md border p-3 text-sm">
                            <span className="font-medium">{card.title}</span>
                            <span className="text-muted-foreground text-xs">{card.who}</span>
                          </KanbanItemHandle>
                        </KanbanItem>
                      ))}
                    </KanbanColumnContent>
                  </FramePanel>
                </Frame>
              </KanbanColumn>
            ))}
          </KanbanBoard>
          <KanbanOverlay>
            <div className="bg-muted size-full rounded-md" />
          </KanbanOverlay>
        </Kanban>
      </Section>

      <Section description="Vista de mes, tres esdeveniments (color per defecte, --chart-1 i violet-500 de la paleta)" title="Calendari">
        <EventCalendar className="h-[560px]" defaultDate={new Date(2026, 11, 1)} defaultEvents={EVENTS} defaultView="month" locale={ca} weekStartsOn={1}>
          <EventCalendarNav />
          <EventCalendarContent />
        </EventCalendar>
      </Section>

      <Section description="Taula, insígnies de ReUI (to clar), barra de progrés i rajola d'icona" title="Taula">
        <div className="flex items-center gap-3 pb-4">
          <IconTile>
            <InboxIcon />
          </IconTile>
          <span className="text-muted-foreground text-sm">4 contactes actius</span>
        </div>
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Nom</TableHead>
              <TableHead>Estat</TableHead>
              <TableHead className="w-40">Avanç</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {ROWS.map((row) => (
              <TableRow key={row.name}>
                <TableCell className="font-medium">{row.name}</TableCell>
                <TableCell>
                  <Badge variant={row.variant}>{row.status}</Badge>
                </TableCell>
                <TableCell>
                  <Progress aria-label={`Avanç de ${row.name}`} value={row.progress} />
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </Section>

      <div className="grid gap-6 lg:grid-cols-2">
        <Section description="Línia de temps" title="Historial">
          <Timeline defaultValue={2}>
            {[
              { date: '2 de des.', text: 'Ha escrit pel formulari de la web.', title: 'Contacte nou' },
              { date: '3 de des.', text: 'Trucada de 10 minuts; vol pressupost.', title: 'Contactat' },
              { date: '5 de des.', text: 'Enviat per correu.', title: 'Pressupost' },
            ].map((item, index) => (
              <TimelineItem key={item.title} step={index + 1}>
                <TimelineHeader>
                  <TimelineSeparator />
                  <TimelineDate>{item.date}</TimelineDate>
                  <TimelineTitle>{item.title}</TimelineTitle>
                  <TimelineIndicator />
                </TimelineHeader>
                <TimelineContent>{item.text}</TimelineContent>
              </TimelineItem>
            ))}
          </Timeline>
        </Section>
        <Section description="Estat buit i avís emergent amb acció" title="Buit i avís">
          <div className="flex flex-col items-center gap-4">
            <Empty className="border">
              <EmptyHeader>
                <EmptyMedia variant="icon">
                  <InboxIcon />
                </EmptyMedia>
                <EmptyTitle>Cap contacte per fer</EmptyTitle>
                <EmptyDescription>Quan algú escrigui pel formulari, apareixerà aquí.</EmptyDescription>
              </EmptyHeader>
            </Empty>
            <Button
              data-testid="preview-toast"
              onClick={() => notify.success('Contacte arxivat', { action: { label: 'Desfés', onClick: () => notify.success('Arxivat desfet') } })}
              variant="outline"
            >
              Arxiva un contacte
            </Button>
          </div>
        </Section>
      </div>
    </div>
  )
}
