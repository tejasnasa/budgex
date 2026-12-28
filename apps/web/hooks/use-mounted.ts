import * as React from "react"

const subscribe = () => () => undefined

/** Returns false during server rendering and the first client render, then true. */
export function useMounted(): boolean {
  return React.useSyncExternalStore(
    subscribe,
    () => true,
    () => false
  )
}
