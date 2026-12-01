import { LanguagesIcon, LayersIcon, MailIcon } from 'lucide-react'
import type { JSX } from 'react'

import type { ServiceData } from '../data/types.js'
import { fill } from '../i18n/fill.js'
import type { PanelStrings } from '../i18n/strings.js'
import { Badge } from '../ui/badge.js'
import { Button } from '../ui/button.js'
import { Card, CardContent, CardDescription, CardFooter, CardHeader } from '../ui/card.js'
import { Item, ItemActions, ItemContent, ItemDescription, ItemGroup, ItemMedia, ItemSeparator, ItemTitle } from '../ui/item.js'
import { BlockTitle } from './BlockTitle.js'
import { ScreenHeader } from './ScreenHeader.js'
import { CATALOG_LANGUAGES, LanguageNames, PLAN_NAMES } from './serviceFormat.js'

/**
 * «El teu servei»: the plan, the active languages against what the plan allows, and how to reach support. Read-only and
 * without client state: it renders on the server. No module ids, prices or terms: those stay out of the panel.
 */
export function ServiceScreen({ data, strings }: { data: ServiceData; strings: PanelStrings }): JSX.Element {
  const moreLanguages = data.activeLocales.length < CATALOG_LANGUAGES
  return (
    <div className="@container flex flex-col gap-6 px-(--gutter-h) pt-2 pb-12 text-base text-foreground" data-testid="service-screen">
      <ScreenHeader lead={strings.serviceLead} title={strings.navService} />

      <div className="grid grid-cols-1 items-start gap-6 @min-[880px]:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
        <Card>
          <CardHeader>
            <BlockTitle>{strings.serviceContractTitle}</BlockTitle>
          </CardHeader>
          <CardContent className="px-2">
            <ItemGroup>
              <Item data-testid="service-plan" role="listitem" size="sm">
                <ItemMedia variant="icon">
                  <LayersIcon />
                </ItemMedia>
                <ItemContent>
                  <ItemTitle>{strings.servicePlan}</ItemTitle>
                  <ItemDescription>{PLAN_NAMES[data.plan]}</ItemDescription>
                </ItemContent>
              </Item>
              {/* The separator sits inside the list item: a list holds list items only. */}
              <div role="listitem">
                <ItemSeparator />
                <Item data-testid="service-languages" size="sm">
                  <ItemMedia variant="icon">
                    <LanguagesIcon />
                  </ItemMedia>
                  <ItemContent className="min-w-0">
                    <ItemTitle>{strings.homeServiceLanguages}</ItemTitle>
                    <ItemDescription>
                      <LanguageNames codes={data.activeLocales} />
                    </ItemDescription>
                  </ItemContent>
                  <ItemActions>
                    <Badge className="tabular-nums" variant="secondary">
                      {fill(strings.serviceLanguagesCount, { count: data.activeLocales.length, max: data.maxLanguages })}
                    </Badge>
                  </ItemActions>
                </Item>
              </div>
            </ItemGroup>
          </CardContent>
          {moreLanguages && <CardFooter className="text-sm text-muted-foreground">{strings.serviceMoreLanguages}</CardFooter>}
        </Card>

        <Card data-testid="service-support">
          <CardHeader>
            <BlockTitle>{strings.homeServiceSupport}</BlockTitle>
            <CardDescription>{strings.serviceSupportLead}</CardDescription>
          </CardHeader>
          <CardFooter>
            <Button asChild className="max-w-full" variant="outline">
              <a href={`mailto:${data.supportEmail}`}>
                <MailIcon data-icon="inline-start" />
                <span className="truncate">{data.supportEmail}</span>
              </a>
            </Button>
          </CardFooter>
        </Card>
      </div>
    </div>
  )
}
