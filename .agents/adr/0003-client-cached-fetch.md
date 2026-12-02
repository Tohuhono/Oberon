# CMS UI uses a client cached-fetch model

Oberon CMS UI reads dynamic server state, such as permission checks and CMS data, through a client
cached-fetch model. The UI currently uses SWR and plans to migrate to TanStack Query. It does not
push synchronized capability or data state through `OberonClientContext`.

This design keeps server-rendered context minimal and avoids coupling server renders to client state
synchronization. Do not replace client cached fetches with server-pushed capability or state
synchronization.

## Considered options

- Push permissions and CMS state from server renders through `OberonClientContext`. This expands the
  serialized context boundary and couples server rendering to client cache invalidation.
