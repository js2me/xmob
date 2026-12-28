# Error codes

A production error such as `xmob 3` has the same cause as the development message `Circular computed`. Click the code to see a small example that fails and a tested fix.

To ask an AI assistant for help, copy **Diagnose** to investigate without editing files or **Fix** to request a patch with tests. Describe how to reproduce the error and remove sensitive data from the stack trace before sharing it.

## Components and state {#views-and-reactivity}

| Code             | Development message and where to look                                                 |
| ---------------- | ------------------------------------------------------------------------------------- |
| [`xmob 1`](1.md) | `xmob() needs Vite`<br>Check the Vite plugins for the build that loads the component. |
| [`xmob 2`](2.md) | `Circular reaction`<br>Find the write that triggers the same reaction again.          |
| [`xmob 3`](3.md) | `Circular computed`<br>Trace the getter’s reads until they lead back to it.           |
| [`xmob 4`](4.md) | `No setter`<br>Look for an assignment to a read-only getter.                          |
| [`xmob 5`](5.md) | `No observable`<br>Check the object and field name passed to the listener.            |
| [`xmob 6`](6.md) | `Already observable`<br>Look for a second attempt to add the same field.              |

## Dependency injection

| Code               | Development message and where to look                                             |
| ------------------ | --------------------------------------------------------------------------------- |
| [`xmob 7`](7.md)   | `Already destroyed`<br>Look for a callback that ran after `destroy()`.            |
| [`xmob 8`](8.md)   | `No context`<br>Check for `inject` after `await` or in a later callback.          |
| [`xmob 9`](9.md)   | `Already resolved …`<br>Find the first request for the token before the override. |
| [`xmob 10`](10.md) | `Circular …`<br>Follow the providers that request one another.                    |
| [`xmob 11`](11.md) | `No provider …`<br>Check the token’s identity and where you registered it.        |

For codes 9–11 the URL contains only the number. Reproduce the error in development to see the token’s name or description. [Testing and debugging](/testing.md#production-error-codes) explains how the build mode affects errors, warnings and cancellation messages.
