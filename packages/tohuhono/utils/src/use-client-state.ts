import { useEffect, useState, type DependencyList } from "react"

export const useClientState = <T>(clientState: () => T, deps: DependencyList, serverState?: T) => {
  const [current, setCurrent] = useState(serverState)

  // Syncs client-only state after hydration to avoid SSR mismatches:
  // https://react.dev/reference/eslint-plugin-react-hooks/lints/set-state-in-effect
  // oxlint-disable-next-line react-hooks/exhaustive-deps, react/set-state-in-effect
  useEffect(() => setCurrent(clientState()), deps)

  return current
}
