# Ubiquitous language

Use these canonical names in code, issues, tests, and documentation. For behavior and API contracts,
use the public documentation linked from [ARCHITECTURE.md](ARCHITECTURE.md). This glossary defines
names, not planned implementation.

## Runtime and integration

| Term                        | Definition                                                                     | Aliases to avoid                |
| --------------------------- | ------------------------------------------------------------------------------ | ------------------------------- |
| **Oberon config**           | Server-only configuration containing client config and an ordered Plugin list. | definition, runtime config      |
| **Oberon client config**    | Browser-safe component and editor configuration.                               | site config                     |
| **Oberon runtime**          | An OberonCMS instance configured from an Oberon config.                        | core, CMS instance              |
| **Plugin**                  | An integration that contributes runtime or bootstrap capabilities.             | extension, addon, adapter       |
| **Adapter capability**      | A composable capability supplied by a Plugin.                                  | plugin type, feature group      |
| **Plugin adapter**          | A plugin's implementation of an Adapter capability.                            | provider, service               |
| **Adapter**                 | The composed programmatic CMS interface.                                       | data adapter, plugin, client    |
| **Runtime composition**     | Plugin composition that produces the runtime Adapter.                          | final composition, live adapter |
| **Bootstrap composition**   | Plugin composition used for initialization before a build.                     | prebuild adapter, setup adapter |
| **Oberon bootstrap**        | Initialization that prepares CMS data before app output.                       | prepare, setup                  |
| **Framework integration**   | A Plugin and related entrypoints that connect the runtime to a host framework. | app adapter                     |
| **Framework contribution**  | A capability supplied by a Framework integration.                              | route prop, adapter smuggling   |
| **Auth Plugin**             | An integration that supplies authentication behavior.                          | framework auth integration      |
| **Request authority**       | Request-scoped auth state supplied by the host framework.                      | caller-provided headers         |
| **Handler**                 | A framework-native HTTP entrypoint for plugin requests.                        | API, endpoint                   |
| **Routing adapter**         | Server-side routing methods supplied by a Framework integration.               | redirect helper                 |
| **Router adapter**          | The framework Link component supplied to Oberon UI.                            | navigation adapter              |
| **Oberon Link component**   | A UI link rendered through framework routing.                                  | Next Link, anchor wrapper       |
| **Oberon action**           | A framework-neutral CMS operation exposed to UI.                               | server action, client action    |
| **Oberon action transport** | Framework code that exposes actions across the client/server boundary.         | action wrapper                  |
| **Oberon action response**  | An action's success or error result.                                           | server action response          |
| **Client route effects**    | Navigation or refresh after a client workflow.                                 | action effects                  |

## Content

| Term                          | Definition                                                                                                               | Aliases to avoid                                          |
| ----------------------------- | ------------------------------------------------------------------------------------------------------------------------ | --------------------------------------------------------- |
| **Component**                 | An immutable-keyed record of authored Puck data and its publication state.                                               | fragment, document, entry                                 |
| **Component type**            | A Component's classification, such as `page` or `shared`.                                                                | collection                                                |
| **Revision**                  | An immutable saved snapshot of a Component's authored Puck data.                                                         | draft, version, snapshot                                  |
| **Release**                   | A publishable batch of Component changes that can be previewed together and published atomically.                        | changeset, bundle, publication                            |
| **Page**                      | A Component of type `page` mapped from a slash-prefixed public path.                                                     | document, route, entry                                    |
| **Puck component**            | A configured component used within an authored Puck tree.                                                                | block, widget                                             |
| **Custom component**          | A reusable Component managed in the Library. Currently stored as a Shared component (`type: "shared"`, `/_shared/` key). | Named composition, shell, partial Page, Shared definition |
| **Library**                   | The CMS view (`/cms/library`) where Custom components are created and managed.                                           | Shared list                                               |
| **Shared component**          | The current Custom component type (`type: "shared"`), authored for reuse inside Pages or other Custom components.        | Named composition, shell, partial Page, Shared definition |
| **Shared component instance** | A reference to a Shared component in a component tree, with its own prop values.                                         | Composition instance                                      |
| **Exposed prop**              | A selected internal component prop surfaced as a prop of a Shared component.                                             |                                                           |
| **Exposed slot**              | An Exposed prop whose field is a slot.                                                                                   |                                                           |
| **Instance-owned content**    | The Puck components inside an Exposed slot of one Shared component instance.                                             | local content, override                                   |
| **Instance rendering**        | Rendering a Shared component instance from its Shared component, Exposed prop values and Instance-owned content.         | render bridge                                             |
| **Consumer**                  | A Component that contains a Shared component instance.                                                                   | host, parent Page                                         |
| **Image**                     | A media record managed through storage and database capabilities.                                                        | file, asset                                               |
| **Oberon Image component**    | A component that displays an Image through framework image support.                                                      | Next Image                                                |
| **User**                      | An authenticated identity used by CMS permission checks.                                                                 | account, editor                                           |
| **Site state**                | Stored CMS-wide version and component migration data.                                                                    | config, settings                                          |
| **Tailwind style assets**     | CSS generated from published Component data.                                                                             | Tailwind config                                           |

## Project surfaces

| Term                   | Definition                                                    | Aliases to avoid            |
| ---------------------- | ------------------------------------------------------------- | --------------------------- |
| **create-oberon-app**  | The CLI that creates a Starter app from a Recipe.             | generator, bootstrap script |
| **Recipe**             | A framework-specific app structure used by the installer.     | example app, boilerplate    |
| **Starter app**        | An app generated by `create-oberon-app`.                      | recipe, playground          |
| **Playground**         | A repo-owned development app that exercises OberonCMS.        | starter app, demo           |
| **Next.js Playground** | The Next.js development app at `apps/playground`.             | legacy app                  |
| **CMS parity**         | Equivalent CMS workflow coverage across supported frameworks. | feature complete            |
| **Documentation app**  | The repo-owned website and CMS demo.                          | playground                  |
| **Demo**               | The public CMS example in the Documentation app.              | starter app                 |

## Invariants

- An Oberon config is the canonical source for the client config and ordered Plugin list.
- Runtime composition and Bootstrap composition use the same Oberon config.
- Runtime composition exposes one Adapter.
- Oberon bootstrap does not add lifecycle methods to the Adapter.
- A Framework integration projects plugin request dispatch into a framework-native Handler.
- A Plugin can contribute more than one capability. Its package category does not limit it.
- Request authority comes from the Framework integration. Callers do not supply auth headers.
- The Auth Plugin owns authentication behavior. The Framework integration supplies host plumbing.
- Server routing decisions and Client route effects are different capabilities.
- Site state is persisted CMS data. It is not part of the Oberon config.
- A Component key is immutable and identifies one record across all Component types.
- A Component type classifies the record. The key alone identifies it.
- A Page's public path maps to its Component key and can change independently of Component history.
- An unexposed prop belongs to the Shared component. An Exposed prop value belongs to the Shared
  component instance.
- Instance-owned content belongs to one Shared component instance.
- A Consumer stores a reference and instance values, never a copy of the Shared component.
- A Starter app is generated from a Recipe. Playgrounds and the Documentation app are not Starter
  apps.

## Ambiguous terms

- Use **Oberon config** for server configuration, **Oberon client config** for browser-safe
  configuration, and **Site state** for persisted CMS-wide data.
- Use **Plugin** for an integration and **Plugin adapter** for one capability implementation.
- Use **Starter app** for generated output. Use the specific surface name for repo-owned apps.
- Use **Component** for the stored record and **Puck component** for a component within that tree.
  Reserve "block" for package names.
- Use **Component type** for record classification. Use **key** for record identity.
- Use **Custom component** and **Library** in UI copy and user-facing documentation, with "Edit" in
  Library rows and "Edit component" in the selected-instance panel. Keep **Shared component**
  (`type: "shared"`, `/_shared/`) for database records and internal code. Do not use "source" or
  "definition" in UI text.
- Use **Oberon runtime** for the composed system. Reserve "core package" for `@oberoncms/core`.
