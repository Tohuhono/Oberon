# Database Plugins own their own schema and query implementation

Each Database Plugin owns its database schema, migrations, and query implementation for the Adapter
contract. Oberon does not share a dialect-agnostic query engine across Database Plugins.

`@oberoncms/core` supports local SQLite out of the box only. Other Database Plugins stay independent
and verify behavior against the Adapter contract.

## Considered options

- Share one dialect-agnostic ORM or query engine across all Database Plugins. This adds
  cross-dialect abstraction complexity and couples independent Plugin adapters to one query layer.
