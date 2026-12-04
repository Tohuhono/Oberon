# Do not check or block references on Component unpublish or delete

Oberon does not scan Consumers or maintain a reference graph when an author unpublishes or deletes a
Component. Delete shows a generic confirmation regardless of references, and unpublish proceeds
without a reference warning.

References to missing or unpublished Shared components already degrade safely in both public pages
and the editor. Avoiding reference checks removes cross-Component scan and index overhead and lets
authors act without the CMS second-guessing their intent.

## Considered options

- Block unpublish or delete when any published Consumer references the Component. This requires
  maintaining a reference index or scanning all Components on every mutation and restricts valid
  author workflows.
- Warn with a list of referencing Consumers before confirming. This still adds reference-scanning
  overhead without preventing broken references.
