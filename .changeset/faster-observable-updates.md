---
'@xmob/core': patch
---

Speed up class store creation, reaction updates, batched writes and common array, map and set operations. Observable objects store their metadata under a non-enumerable symbol. Call `makeObservable` and `makeAutoObservable` on extensible instances. The full core now has a 6.5 KiB gzip budget. The framework and internal reference box budgets are unchanged.

The shared graph now uses protocol 4. Rebuild and deploy the host and independently bundled modules that share observables or injectors together. Protocols 3 and 4 keep separate reaction queues and injection contexts.
