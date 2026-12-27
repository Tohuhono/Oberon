"use client"
import { zodResolver } from "@hookform/resolvers/zod"
import { useMutation, useQuery } from "@tanstack/react-query"
import { Button } from "@tohuhono/ui/button"
import { Form, FormControl, FormField, FormItem, FormMessage } from "@tohuhono/ui/form"
import { Grid, GridHeading } from "@tohuhono/ui/grid"
import { Input } from "@tohuhono/ui/input"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@tohuhono/ui/select"
import { Spinner } from "@tohuhono/ui/spinner"
import { useForm } from "react-hook-form"
import { z } from "zod"

import { useRefresh } from "../hooks/use-oberon"
import { AddUserSchema, OberonUser, roles } from "../lib/dtd"
import { rpc } from "../lib/rpc-client"

function useUserMutations() {
  const refresh = useRefresh(rpc.users.key(), rpc.site.can.key())
  const update = useMutation(rpc.users.changeRole.mutationOptions({ onSuccess: refresh }))
  const remove = useMutation(rpc.users.delete.mutationOptions({ onSuccess: refresh }))
  return { update, remove }
}

function useUsers() {
  const list = useQuery(rpc.users.list.queryOptions())
  const refresh = useRefresh(rpc.users.key(), rpc.site.can.key())
  const form = useForm<z.infer<typeof AddUserSchema>>({
    resolver: zodResolver(AddUserSchema),
    defaultValues: {
      email: "",
      role: "user",
    },
  })
  const create = useMutation(
    rpc.users.add.mutationOptions({
      onSuccess: () => {
        form.reset()
        return refresh()
      },
      onError: (error) => form.setError("email", { message: error.message }),
    }),
  )
  return {
    form,
    users: list.data ?? [],
    isPending: list.isPending,
    isCreating: create.isPending,
    pendingUser: create.isPending ? create.variables : undefined,
    onSubmit: form.handleSubmit((data) => create.mutate(data)),
  }
}

function UserRow({ user }: { user: z.infer<typeof AddUserSchema> & { id?: string } }) {
  const { update, remove } = useUserMutations()
  const { id, email } = user
  const pending = !id || update.isPending || remove.isPending

  return (
    <>
      <div className="pr-6">{email}</div>
      <Select
        value={update.isPending ? update.variables.role : user.role}
        disabled={pending}
        onValueChange={(nextRole: OberonUser["role"] | null) => {
          if (id && nextRole) {
            update.mutate({ id, role: nextRole })
          }
        }}
      >
        <SelectTrigger aria-label={`Role ${email}`} className="h-6 text-xs">
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          {roles.map((role) => (
            <SelectItem key={role} value={role}>
              {role}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
      <Button
        aria-label={`Delete ${email}`}
        variant="destructive"
        size="sm"
        disabled={pending}
        onClick={() => id && remove.mutate({ id })}
      >
        Delete
      </Button>
    </>
  )
}

export function Users() {
  const { form, users, isPending, isCreating, pendingUser, onSubmit } = useUsers()

  return (
    <Grid className="grid-cols-[1fr_auto_auto]">
      <GridHeading>Email</GridHeading>
      <GridHeading>Role</GridHeading>
      <GridHeading></GridHeading>
      <Form {...form}>
        <form className="contents" onSubmit={onSubmit}>
          <FormField
            control={form.control}
            name="email"
            render={({ field }) => (
              <FormItem className="row-span-2">
                <FormControl>
                  <Input disabled={isCreating} aria-label="User email" placeholder="" {...field} />
                </FormControl>
                <FormMessage role="alert">{form.formState.errors.email?.message}</FormMessage>
              </FormItem>
            )}
          />
          <FormField
            control={form.control}
            name="role"
            render={({ field }) => (
              <FormItem className="row-span-2">
                <Select
                  disabled={isCreating}
                  onValueChange={field.onChange}
                  value={field.value.toString()}
                >
                  <FormControl>
                    <SelectTrigger>
                      <SelectValue />
                    </SelectTrigger>
                  </FormControl>
                  <SelectContent>
                    {roles.map((role) => (
                      <SelectItem key={role} value={role}>
                        {role}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                <FormMessage role="alert">{form.formState.errors.role?.message}</FormMessage>
              </FormItem>
            )}
          />
          <Button className="row-span-2" type="submit" disabled={isCreating}>
            Add User
          </Button>
        </form>
      </Form>
      {isPending ? (
        <Spinner className="col-span-full" />
      ) : (
        <>
          {users.map((user) => (
            <UserRow key={user.id} user={user} />
          ))}
          {pendingUser && !users.some((user) => user.email === pendingUser.email) && (
            <UserRow user={pendingUser} />
          )}
        </>
      )}
    </Grid>
  )
}
