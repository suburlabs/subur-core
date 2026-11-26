import { ChevronRightIcon, FileInputIcon, type LucideIcon, PanelBottomIcon, PanelTopIcon, StoreIcon } from 'lucide-react'
import Link from 'next/link'
import type { JSX } from 'react'

import type { PanelKey, PanelStrings } from '../i18n/strings.js'
import { Item, ItemActions, ItemContent, ItemDescription, ItemGroup, ItemMedia, ItemTitle } from '../ui/item.js'
import { ScreenHeader } from './ScreenHeader.js'

/** One editor of the engine the screen leads to; the view computes its address from the admin route. */
export type SiteCard = { href: string; id: 'header' | 'footer' | 'business' | 'forms' }

const CARD_TEXT: Record<SiteCard['id'], { hint: PanelKey; icon: LucideIcon; title: PanelKey }> = {
  business: { hint: 'siteBusinessHint', icon: StoreIcon, title: 'siteBusiness' },
  footer: { hint: 'siteFooterHint', icon: PanelBottomIcon, title: 'siteFooter' },
  forms: { hint: 'siteFormsHint', icon: FileInputIcon, title: 'siteForms' },
  header: { hint: 'siteHeaderHint', icon: PanelTopIcon, title: 'siteHeader' },
}

/**
 * «Ajustos de la web»: one card per part of the site the client already edits in the engine (header, footer, business
 * details, forms), each a link to that editor. Without client state: it renders on the server.
 */
export function SiteScreen({ cards, strings }: { cards: SiteCard[]; strings: PanelStrings }): JSX.Element {
  return (
    <div className="@container flex flex-col gap-6 px-(--gutter-h) pt-2 pb-12 text-base text-foreground" data-testid="site-screen">
      <ScreenHeader lead={strings.siteLead} title={strings.siteTitle} />

      <ItemGroup className="grid gap-3 @min-[720px]:grid-cols-2">
        {cards.map((card) => {
          const { hint, icon: Icon, title } = CARD_TEXT[card.id]
          return (
            <div className="flex" key={card.id} role="listitem">
              <Item asChild className="flex-1 bg-card" variant="outline">
                <Link data-testid={`site-card-${card.id}`} href={card.href}>
                  <ItemMedia variant="icon">
                    <Icon />
                  </ItemMedia>
                  <ItemContent className="min-w-0">
                    <ItemTitle>{strings[title]}</ItemTitle>
                    <ItemDescription>{strings[hint]}</ItemDescription>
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
    </div>
  )
}
