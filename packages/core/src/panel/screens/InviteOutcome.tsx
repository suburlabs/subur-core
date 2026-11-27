'use client'

import { CheckIcon, CopyIcon, MailCheckIcon } from 'lucide-react'
import { type JSX, useRef, useState } from 'react'

import type { InviteResult } from '../data/types.js'
import type { PanelStrings } from '../i18n/strings.js'
import { Alert, AlertDescription } from '../ui/alert.js'
import { Button } from '../ui/button.js'
import { Item, ItemActions, ItemContent, ItemTitle } from '../ui/item.js'

/**
 * What an invitation (or a new link) came to. «Sent» only when the server says the email went out; otherwise the link,
 * which lets someone set a password, shown here and nowhere else, with a copy button. The link lives in the dialog's state
 * only: it is never put in a URL or logged, and closing the dialog drops it.
 */
export function InviteOutcome({ result, strings }: { result: InviteResult; strings: PanelStrings }): JSX.Element {
  if (result.sent) {
    return (
      <Alert data-testid="invite-sent">
        <MailCheckIcon />
        <AlertDescription>{strings.inviteSent}</AlertDescription>
      </Alert>
    )
  }
  return <InviteLink link={result.link} strings={strings} />
}

function InviteLink({ link, strings }: { link: string; strings: PanelStrings }): JSX.Element {
  const linkRef = useRef<HTMLParagraphElement>(null)
  const [copy, setCopy] = useState<'idle' | 'copied' | 'failed'>('idle')

  async function copyLink() {
    try {
      // Called in the click itself: the browser allows the clipboard only during a user's gesture.
      await navigator.clipboard.writeText(link)
      setCopy('copied')
    } catch {
      // No clipboard (an insecure address, a refusal): the link is selected, ready for the keyboard's copy.
      if (linkRef.current) window.getSelection()?.selectAllChildren(linkRef.current)
      setCopy('failed')
    }
  }

  return (
    <div className="flex flex-col gap-3">
      <p className="text-sm text-muted-foreground">{strings.inviteCopyLink}</p>
      <Item size="sm" variant="muted">
        <ItemContent className="min-w-0">
          <ItemTitle>{strings.teamInviteLink}</ItemTitle>
          <p className="font-mono text-xs break-all select-all" data-testid="invite-link" ref={linkRef}>
            {link}
          </p>
        </ItemContent>
        <ItemActions>
          {/* Focus lands here when the link appears: the next thing to do is copy it. */}
          <Button autoFocus onClick={() => void copyLink()} size="sm" type="button" variant="outline">
            {copy === 'copied' ? <CheckIcon data-icon="inline-start" /> : <CopyIcon data-icon="inline-start" />}
            {copy === 'copied' ? strings.teamCopied : strings.teamCopy}
          </Button>
        </ItemActions>
      </Item>
      {/* Present from the start, so a screen reader announces the message when it appears; while empty it takes no room. */}
      <p aria-live="polite" className="text-sm text-muted-foreground empty:sr-only">
        {copy === 'failed' ? strings.teamCopyFailed : ''}
      </p>
    </div>
  )
}
