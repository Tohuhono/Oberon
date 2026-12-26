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

import { reportError, useRefresh } from "../hooks/use-oberon"
import { AddUserSchema, OberonUser, roles } from "../lib/dtd"
import { rpc } from "../lib/rpc-client"

function UserRow({
  user,
  invalidate,
}: {
  user: z.infer<typeof AddUserSchema> & { id?: string }
  invalidate: () => Promise<void>
}) {
  const update = useMutation(
    rpc.users.changeRole.mutationOptions({ onSuccess: invalidate, onError: reportError }),
  )
  const remove = useMutation(
    rpc.users.delete.mutationOptions({ onSuccess: invalidate, onError: reportError }),
  )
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

function UserRows({
  pending,
  invalidate,
}: {
  pending?: z.infer<typeof AddUserSchema>
  invalidate: () => Promise<void>
}) {
  const list = useQuery(rpc.users.list.queryOptions())
  if (list.isPending) return <Spinner className="col-span-full" />
  const users = list.data ?? []

  return (
    <>
      {users.map((user) => (
        <UserRow key={user.id} user={user} invalidate={invalidate} />
      ))}
      {pending && !users.some((user) => user.email === pending.email) && (
        <UserRow user={pending} invalidate={invalidate} />
      )}
    </>
  )
}

export function Users() {
  const invalidate = useRefresh(rpc.users.key(), rpc.site.can.key())
  const create = useMutation(
    rpc.users.add.mutationOptions({
      onSuccess: () => {
        form.reset()
        return invalidate()
      },
      onError: (error) => form.setError("email", { message: error.message }),
    }),
  )
  const pending = create.isPending ? create.variables : undefined

  const form = useForm<z.infer<typeof AddUserSchema>>({
    resolver: zodResolver(AddUserSchema),
    defaultValues: {
      email: "",
      role: "user",
    },
  })

  return (
    <Grid className="grid-cols-[1fr_auto_auto]">
      <GridHeading>Email</GridHeading>
      <GridHeading>Role</GridHeading>
      <GridHeading></GridHeading>
      <Form {...form}>
        <form
          className="contents"
          onSubmit={form.handleSubmit((data) => {
            create.mutate(data)
          })}
        >
          <FormField
            control={form.control}
            name="email"
            render={({ field }) => (
              <FormItem className="row-span-2">
                <FormControl>
                  <Input
                    disabled={create.isPending}
                    aria-label="User email"
                    placeholder=""
                    {...field}
                  />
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
                  disabled={create.isPending}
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
          <Button className="row-span-2" type="submit" disabled={create.isPending}>
            Add User
          </Button>
        </form>
      </Form>
      <UserRows pending={pending} invalidate={invalidate} />
    </Grid>
  )
}
