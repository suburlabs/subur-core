---
"@suburlabs/core": minor
"create-subur-app": minor
---

Admin panel theme: brand tokens (light and dark), the `./css/panel.css` stylesheet (Tailwind without its reset), local fonts under `/_subur/fonts/` and a new generated file, `src/app/(subur)/panel.css`.

Panel shell: the panel's own sidebar (shadcn components under `src/panel/ui`) replaces the engine's navigation on every screen, with a light/dark switch bound to the engine's theme; the `panel.suburMark` option also drops the «Subur» wordmark from the sign-in logo. The generated `src/app/(subur)/panel.css` now scans only `dist/panel`.
