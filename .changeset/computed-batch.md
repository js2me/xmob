---
'@xmob/core': patch
'@xmob/react': patch
'@xmob/solid': patch
---

Reuse computed results within an action or transaction, including nested calls and reads without subscribers. Changes to dependencies take effect on the next read. Release temporary caches after the outermost batch without starting external subscriptions.

React and Solid reuse computed results within a synchronous server view. Model preparation and server renders leave no new subscriptions behind, including for getters with `keepAlive`.

The shared graph now uses protocol 3. Rebuild and deploy the host and any independently bundled modules that share observables or injectors together. Protocol 2 and 3 runtimes keep separate reaction queues and injection contexts.
