import type { UseQueryResult } from "@tanstack/react-query"
import { Button } from "@tohuhono/ui/button"
import { Spinner } from "@tohuhono/ui/spinner"

export function QueryStatus({ query }: { query: UseQueryResult }) {
  if (query.isError)
    return (
      <div>
        <p role="alert">{query.error.message}</p>
        <Button disabled={query.isFetching} onClick={() => query.refetch()}>
          Retry loading data
        </Button>
      </div>
    )
  return <Spinner />
}
