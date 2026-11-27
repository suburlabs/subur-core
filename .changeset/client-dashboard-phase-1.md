---
"@suburlabs/core": minor
"create-subur-app": minor
---

Admin panel theme: brand tokens (light and dark), the `./css/panel.css` stylesheet (Tailwind without its reset), local fonts under `/_subur/fonts/` and a new generated file, `src/app/(subur)/panel.css`.

Panel shell: the panel's own sidebar (shadcn components under `src/panel/ui`) replaces the engine's navigation on every screen, with a light/dark switch bound to the engine's theme; the `panel.suburMark` option also drops the «Subur» wordmark from the sign-in logo. The generated `src/app/(subur)/panel.css` now scans only `dist/panel`.

Demo mode (`SUBUR_DEMO=1`, off by default): on the server, visitors only change a contact's status, follow-up date and assignee; every other write, the contact notes, the invitations and the password reset are refused with a 403 in the visitor's language. The public form answers as usual and keeps nothing, and there is no outgoing email. The seed now also deletes contacts before the form submissions they came from.

Panel accessibility: the contacts' status buttons name the contact they act on; the focus stays put through a write and lands on the contact list when a row leaves its tab or the open contact is deleted; the new-contact error is linked to its three fields; list separators sit inside their list items; the invitation's copy message takes no room while empty; inactive contact tabs reach AA contrast in the light theme.
