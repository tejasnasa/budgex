"use client"

import * as React from "react"

const STORAGE_KEY = "budgex:privacy"
const listeners = new Set<() => void>()

function readStored(): boolean {
  try {
    return window.localStorage.getItem(STORAGE_KEY) === "1"
  } catch {
    return false
  }
}

function store(hidden: boolean): void {
  try {
    window.localStorage.setItem(STORAGE_KEY, hidden ? "1" : "0")
  } catch {
    // Storage can be blocked in private browsing; privacy still works for the session.
  }
  for (const listener of listeners) listener()
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener)
  window.addEventListener("storage", listener)
  return () => {
    listeners.delete(listener)
    window.removeEventListener("storage", listener)
  }
}

const getSnapshot = () => readStored()
const getServerSnapshot = () => false

interface PrivacyContextValue {
  hidden: boolean
  setHidden: (hidden: boolean) => void
  toggle: () => void
}

const PrivacyContext = React.createContext<PrivacyContextValue | null>(null)

function PrivacyProvider({ children }: { children: React.ReactNode }) {
  const hidden = React.useSyncExternalStore(
    subscribe,
    getSnapshot,
    getServerSnapshot
  )

  const setHidden = React.useCallback((next: boolean) => {
    store(next)
  }, [])

  const toggle = React.useCallback(() => {
    store(!hidden)
  }, [hidden])

  const value = React.useMemo(
    () => ({ hidden, setHidden, toggle }),
    [hidden, setHidden, toggle]
  )

  return (
    <PrivacyContext.Provider value={value}>{children}</PrivacyContext.Provider>
  )
}

function usePrivacy(): PrivacyContextValue {
  const context = React.useContext(PrivacyContext)
  if (!context) {
    throw new Error("usePrivacy must be used within PrivacyProvider")
  }
  return context
}

export { PrivacyProvider, usePrivacy }
