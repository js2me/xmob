# Error codes

A production error such as `xmob #3` has the same cause as the development message `Circular computed`. Click the code to see a small example that fails and a tested fix.

Each error page has two English prompts. Copy **Diagnose** to investigate without editing files or **Fix** to request a patch with tests. Include steps to reproduce the error and remove sensitive data from the stack trace before sharing it.

## Components and state {#views-and-reactivity}

| Code                | Development message         | What to check                                                   |
| ------------------- | --------------------------- | --------------------------------------------------------------- |
| [`xmob #1`](1.md)   | `xmob() needs Vite`         | Check that `xmob()` runs in the build that loads the component. |
| [`xmob #2`](2.md)   | `Circular reaction`         | Find the write that triggers the same reaction again.           |
| [`xmob #3`](3.md)   | `Circular computed`         | Trace the getter’s reads until they lead back to it.            |
| [`xmob #4`](4.md)   | `No setter`                 | Look for an assignment to a read-only getter.                   |
| [`xmob #5`](5.md)   | `No observable`             | Check the object and field name passed to the listener.         |
| [`xmob #6`](6.md)   | `Already observable`        | Look for a second attempt to add the same field.                |
| [`xmob #12`](12.md) | `Uncaught error in autorun` | Check the callback’s inputs at the point it failed.             |

## Dependency injection

| Code                | Development message  | What to check                                             |
| ------------------- | -------------------- | --------------------------------------------------------- |
| [`xmob #7`](7.md)   | `Already destroyed`  | Look for a callback that ran after `destroy()`.           |
| [`xmob #8`](8.md)   | `No context`         | Check for `inject` after `await` or in a later callback.  |
| [`xmob #9`](9.md)   | `Already resolved …` | Find the first request for the token before the override. |
| [`xmob #10`](10.md) | `Circular …`         | Follow the providers that request one another.            |
| [`xmob #11`](11.md) | `No provider …`      | Check the token’s identity and where you registered it.   |

For codes 9–11 production errors omit the token’s name. Reproduce the error in development to see the token’s name or description. [Testing and debugging](/testing.md#production-error-codes) explains how the build mode affects errors, warnings and cancellation messages.
