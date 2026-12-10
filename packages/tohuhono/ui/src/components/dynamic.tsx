import { lazy, Suspense, use, type ComponentProps, type ComponentType, type ReactNode } from "react"
import { browser } from "react-dom"

export function dynamic<T extends ComponentType, TProps extends ComponentProps<T>>(
  loader: () => Promise<ComponentType<TProps>>,
  { ssr, fallback }: { ssr?: boolean; fallback?: ReactNode },
) {
  const Lazy = lazy(() => loader().then((c) => ({ default: c })))

  function Loader(props: TProps) {
    if (!ssr) {
      use(browser("dynamic: ssr is false"))
    }
    return <Lazy {...props} />
  }

  return function NoSSR(props: TProps) {
    return (
      <Suspense fallback={fallback}>
        <Loader {...props} />
      </Suspense>
    )
  }
}
