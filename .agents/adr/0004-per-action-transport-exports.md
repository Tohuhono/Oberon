# Host apps export one Oberon action transport per action

Superseded by [ADR 0010](0010-cms-handler.md).

Host apps expose a separate static Oberon action transport for each Oberon action, such as Next.js
`"use server"` exports and TanStack Start `createServerFn` handlers. They do not collapse all Oberon
actions behind one generic RPC dispatcher.

Next.js requires static exports for bundler analysis, and TanStack Start constructs server functions
per entrypoint. The composed Adapter remains the framework-neutral seam behind these transports.

## Considered options

- Route all Oberon actions through one generic RPC dispatcher. This fights framework bundler rules
  and weakens per-action typing and static analysis.
