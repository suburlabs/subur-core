import {
  ChartColumnIcon,
  ChevronLeftIcon,
  ChevronRightIcon,
  FileTextIcon,
  ImageUpIcon,
  InboxIcon,
  LanguagesIcon,
  LifeBuoyIcon,
  type LucideIcon,
  MailIcon,
  SquareKanbanIcon,
  UserPlusIcon,
} from 'lucide-react'
import Link from 'next/link'
import type { JSX } from 'react'

import type { Guide } from '../help/guides.js'
import type { PanelStrings } from '../i18n/strings.js'
import { Button } from '../ui/button.js'
import { Card, CardContent, CardDescription, CardFooter, CardHeader } from '../ui/card.js'
import { Item, ItemActions, ItemContent, ItemDescription, ItemGroup, ItemMedia, ItemTitle } from '../ui/item.js'
import { BlockTitle } from './BlockTitle.js'
import { ScreenHeader } from './ScreenHeader.js'

export const ICONS: Record<string, LucideIcon> = {
  'answer-a-contact': InboxIcon,
  'change-panel-language': LanguagesIcon,
  'edit-a-page': FileTextIcon,
  'how-figures-are-counted': ChartColumnIcon,
  'invite-someone': UserPlusIcon,
  'upload-an-image': ImageUpIcon,
  'use-the-board-and-calendar': SquareKanbanIcon,
}

/**
 * «Ajuda»: the list of guides, or one guide with its steps in order, and how to reach support on both. Visible to every
 * role and without client state: it renders on the server. `helpHref` is the list's address under the admin route.
 */
export function HelpScreen({
  current,
  guides,
  helpHref = '/admin/help',
  strings,
  supportEmail,
}: {
  current: Guide | null
  guides: Guide[]
  helpHref?: string
  strings: PanelStrings
  supportEmail: string
}): JSX.Element {
  return (
    <div className="@container flex flex-col gap-6 px-(--gutter-h) pt-2 pb-12 text-base text-foreground" data-testid="help-screen">
      {current ? (
        <div className="flex flex-col gap-2">
          <Button asChild className="self-start" size="sm" variant="ghost">
            <Link data-testid="help-back" href={helpHref}>
              <ChevronLeftIcon data-icon="inline-start" />
              {strings.helpBack}
            </Link>
          </Button>
          <ScreenHeader lead={current.intro} title={current.title} />
        </div>
      ) : (
        <ScreenHeader lead={strings.helpLead} title={strings.navHelp} />
      )}

      <div className="grid grid-cols-1 items-start gap-6 @min-[880px]:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
        {current ? (
          <Card data-testid="help-guide">
            <CardContent>
              <ol aria-label={strings.helpSteps} className="flex list-decimal flex-col gap-3 ps-5 marker:text-muted-foreground">
                {current.steps.map((step) => (
                  <li className="ps-1" key={step}>
                    {step}
                  </li>
                ))}
              </ol>
            </CardContent>
          </Card>
        ) : (
          <ItemGroup aria-label={strings.helpGuidesLabel} className="gap-3">
            {guides.map((guide) => {
              const Icon = ICONS[guide.slug] ?? LifeBuoyIcon
              return (
                <div className="flex" key={guide.slug} role="listitem">
                  <Item asChild className="flex-1 bg-card" variant="outline">
                    <Link data-testid={`help-guide-${guide.slug}`} href={`${helpHref}/${guide.slug}`}>
                      <ItemMedia variant="icon">
                        <Icon />
                      </ItemMedia>
                      <ItemContent className="min-w-0">
                        <ItemTitle>{guide.title}</ItemTitle>
                        <ItemDescription>{guide.intro}</ItemDescription>
                      </ItemContent>
                      <ItemActions>
                        <ChevronRightIcon aria-hidden className="size-4 text-muted-foreground" />
                      </ItemActions>
                    </Link>
                  </Item>
                </div>
              )
            })}
          </ItemGroup>
        )}

        <Card data-testid="help-support">
          <CardHeader>
            <BlockTitle>{strings.helpSupportTitle}</BlockTitle>
            <CardDescription>{strings.serviceSupportLead}</CardDescription>
          </CardHeader>
          <CardFooter>
            <Button asChild className="max-w-full" variant="outline">
              <a href={`mailto:${supportEmail}`}>
                <MailIcon data-icon="inline-start" />
                <span className="truncate">{supportEmail}</span>
              </a>
            </Button>
          </CardFooter>
        </Card>
      </div>
    </div>
  )
}
