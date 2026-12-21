# Core owns the CMS HTTP Handler

This decision supersedes [ADR 0004](0004-per-action-transport-exports.md). Per-action host bindings
required source edits after package upgrades. Both Framework integrations now pass requests through
the existing Handler route. After the one-time host migration, upgrade packages and rebuild to get
new operations.

Core selects each callable CMS operation in a resource router. Each oRPC procedure validates its
input with Zod and declares its required permission through middleware. The client derives types
from the router. The private protocol can change with the package. Server callers that need
authorised CMS operations can use `createActionHandler`. The Adapter and Plugin contracts stay
independent of oRPC and TanStack Query.

The Fetch Handler accepts POST with CSRF protection. Its interceptor checks Site read permission
before it decodes the body for all CMS routes outside the `public` namespace. The host or reverse
proxy limits body size. Permission errors return 403. Other expected errors return 400. Hide
unexpected errors and prevent shared caching.

Keep authentication, file upload and Release preview in their specialised Handlers. Resolve public
Pages directly on the server with `resolvePath(adapter, path)` — off the HTTP RPC router. In
TanStack Start, construct the CMS loader server function so the browser never imports the Adapter.
