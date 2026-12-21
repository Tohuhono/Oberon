import { useQuery, useQueryClient, type QueryKey } from "@tanstack/react-query"
import { toast } from "@tohuhono/ui/toast"
import { useContext } from "react"

import { OberonClient } from "../components/provider"
import { actions, rpc } from "../lib/rpc-client"

const useOberon = () => {
  const oberon = useContext(OberonClient)

  if (!oberon) {
    throw new Error("No Oberon Client Context provided")
  }

  return oberon
}

export const useOberonActions = () => actions

export function useCan(input: Parameters<typeof actions.site.can>[0]) {
  const query = useQuery(rpc.site.can.queryOptions({ input }))
  return query.isSuccess && query.data
}
export function reportError(error: Error) {
  toast({ variant: "destructive", title: error.message })
}
export function useRefresh(...keys: QueryKey[]) {
  const client = useQueryClient()
  return async () => {
    const results = await Promise.allSettled(
      keys.map((queryKey) => client.invalidateQueries({ queryKey }, { throwOnError: true })),
    )
    if (results.some((result) => result.status === "rejected"))
      toast({ variant: "destructive", title: "Changes saved. Could not refresh data." })
  }
}

export const useOberonClient = () => {
  const { context } = useOberon()

  return context
}

export const useOberonNavigation = () => {
  const { navigation } = useOberon()

  return navigation
}
