---
'@xmob/core': patch
---

Reuse computed results within an action or transaction, including nested calls and reads without subscribers. Changes to dependencies take effect on the next read. Release temporary caches after the outermost batch without starting external subscriptions.

The shared graph now uses protocol 3. Rebuild and deploy the host and any independently bundled modules that share observables or injectors together. Protocol 2 and 3 runtimes keep separate reaction queues and injection contexts.
