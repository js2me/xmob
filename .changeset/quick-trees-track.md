---
'@xmob/core': patch
'@xmob/queries': patch
'@xmob/react': patch
'@xmob/solid': patch
---

Reuse dependency links across reaction runs and speed up computed updates, array reads, record conversion and `toJS` snapshots. Bundles that use only `autorun` can omit the logic for `reaction` and `when`.

Track the presence of a map key separately from the current entry. If a reaction reads a key and adds or deletes it during its first run, it can still observe later membership changes.

An uncaught synchronous error in an `autorun` callback now goes to `console.error`. The subscription retries when a value read before the error changes. Production logs only the link to error 12. Pass `onError` to receive the original exception. Invalid static query options still fail during construction.

The shared graph uses protocol 5. Upgrade core and the UI adapters together. Rebuild and deploy independently bundled modules together if they share observables or injectors.

Raise the gzip budget for all core exports from 7,527 bytes to 8 KB (8,000 bytes). The full core measures 7,994 bytes after gzip compression. The class store budget rises from 4,352 to 4,608 bytes and the React class model with timers and child injection from 6,912 to 7,168 bytes. Other budgets stay unchanged.
