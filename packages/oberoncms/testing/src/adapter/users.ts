import type { AdapterTestAPI } from "../adapter"

export function testUsers(test: AdapterTestAPI) {
  test.describe("Users", { tags: ["ai"] }, () => {
    const createdIds: string[] = []

    test.beforeEach(async ({ adapter, skip }) => {
      skip(
        !(
          "addUser" in adapter &&
          "getAllUsers" in adapter &&
          "changeRole" in adapter &&
          "deleteUser" in adapter
        ),
      )
    })

    test.afterEach(async ({ adapter }) => {
      while (createdIds.length > 0) {
        const id = createdIds.pop()
        if (id) {
          await adapter.deleteUser({ id })
        }
      }
    })

    test("returns an empty list before Users are added", async ({ adapter, expect }) => {
      await expect(adapter.getAllUsers()).resolves.toEqual([])
    })

    test("adds and lists Users", async ({ adapter, expect }) => {
      const editor = await adapter.addUser({ email: "editor@oberon.invalid", role: "user" })
      createdIds.push(editor.id)
      const admin = await adapter.addUser({ email: "admin@oberon.invalid", role: "admin" })
      createdIds.push(admin.id)

      expect(editor).toEqual({
        id: expect.any(String),
        email: "editor@oberon.invalid",
        role: "user",
      })
      expect(editor.id.length).toBeGreaterThan(0)
      expect(admin).toEqual({
        id: expect.any(String),
        email: "admin@oberon.invalid",
        role: "admin",
      })
      expect(admin.id).not.toBe(editor.id)

      const users = await adapter.getAllUsers()
      expect([...users].sort((a, b) => a.email.localeCompare(b.email))).toEqual([admin, editor])
    })

    test("changes a User role without affecting other Users", async ({ adapter, expect }) => {
      const firstUser = await adapter.addUser({ email: "first@oberon.invalid", role: "user" })
      createdIds.push(firstUser.id)
      const secondUser = await adapter.addUser({ email: "second@oberon.invalid", role: "user" })
      createdIds.push(secondUser.id)

      await adapter.changeRole({ id: firstUser.id, role: "admin" })

      const users = await adapter.getAllUsers()
      expect([...users].sort((a, b) => a.email.localeCompare(b.email))).toEqual([
        { ...firstUser, role: "admin" },
        secondUser,
      ])
    })

    test("deletes Users", async ({ adapter, expect }) => {
      const removable = await adapter.addUser({ email: "remove@oberon.invalid", role: "user" })
      createdIds.push(removable.id)
      const remaining = await adapter.addUser({ email: "keep@oberon.invalid", role: "admin" })
      createdIds.push(remaining.id)

      await adapter.deleteUser({ id: removable.id })

      await expect(adapter.getAllUsers()).resolves.toEqual([remaining])
    })
  })
}
