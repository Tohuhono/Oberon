import { useState } from "react"

export function useAsyncAction() {
  const [isPending, setIsPending] = useState(false)

  const run = async (action: () => Promise<void>, onError?: (error: unknown) => void) => {
    setIsPending(true)
    try {
      await action()
    } catch (error) {
      onError?.(error)
    } finally {
      setIsPending(false)
    }
  }

  return { isPending, run }
}
