# Error codes

Find the production code or development message below. Each guide includes a failing example and a tested fix.

For AI help, copy **Diagnose** to trace the cause without edits or **Fix** to request a tested patch. Include a redacted stack trace and reproduction steps.

## Views and reactivity

| Code             | Development message and first check                                |
| ---------------- | ------------------------------------------------------------------ |
| [`xmob 1`](1.md) | `xmob() needs Vite`<br> Which build loaded the view?               |
| [`xmob 2`](2.md) | `Circular reaction`<br> Which write schedules the reaction again?  |
| [`xmob 3`](3.md) | `Circular computed`<br> Which getter reads itself?                 |
| [`xmob 4`](4.md) | `No setter`<br> Which source value should change?                  |
| [`xmob 5`](5.md) | `No observable`<br> Which object and key did the listener receive? |
| [`xmob 6`](6.md) | `Already observable`<br> Where was the field first registered?     |

## Dependency injection

| Code               | Development message and first check                                 |
| ------------------ | ------------------------------------------------------------------- |
| [`xmob 7`](7.md)   | `Already destroyed`<br> What ran after the scope closed?            |
| [`xmob 8`](8.md)   | `No context`<br> Where did the synchronous call to `inject` happen? |
| [`xmob 9`](9.md)   | `Already resolved …`<br> Who first requested this token?            |
| [`xmob 10`](10.md) | `Circular …`<br> Which provider leads back to the same token?       |
| [`xmob 11`](11.md) | `No provider …`<br> Is the exact token visible to this injector?    |

For codes 9–11, reproduce the error in development to see the token name or description. The link contains only the code. See [testing and troubleshooting](/testing.md#production-error-codes) for build modes, warnings and cancellation messages.
