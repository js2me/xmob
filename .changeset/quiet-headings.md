---
'@xmob/vite-plugin': patch
---

Keep React hooks out of JSX helpers and track their calling components, including lists rendered with named callbacks. Mark ambiguous helpers with `/** @xmob-helper */` when only other files call them. Speed up React transforms by skipping scope analysis for isolated views and files with no component candidates.
