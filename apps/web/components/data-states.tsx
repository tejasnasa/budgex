"use client"

import type * as React from "react"
import { RiErrorWarningLine, RiRefreshLine } from "@remixicon/react"

import { Stamp, type StampTone } from "@/components/stamp"
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert"
import { Button } from "@/components/ui/button"
import {
  Empty,
  EmptyContent,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from "@/components/ui/empty"
import { Skeleton } from "@/components/ui/skeleton"

function LoadingState({
  label = "Loading",
  rows = 3,
}: {
  label?: string
  rows?: number
}) {
  return (
    <div
      role="status"
      aria-live="polite"
      className="flex w-full flex-col gap-3"
    >
      <span className="sr-only">{label}</span>
      {Array.from({ length: rows }, (_, index) => (
        <div
          key={index}
          className="flex items-center justify-between gap-4 border-b pb-3 last:border-0 last:pb-0"
        >
          <div className="flex items-center gap-3">
            <Skeleton className="size-9 rounded-[2px]" />
            <div className="flex flex-col gap-1.5">
              <Skeleton className="h-3.5 w-32" />
              <Skeleton className="h-3 w-20" />
            </div>
          </div>
          <Skeleton className="h-4 w-20" />
        </div>
      ))}
    </div>
  )
}

function EmptyState({
  icon,
  stamp,
  stampTone = "muted",
  title,
  description,
  action,
  className,
}: {
  icon?: React.ReactNode
  stamp?: string
  stampTone?: StampTone
  title: string
  description?: string
  action?: React.ReactNode
  className?: string
}) {
  return (
    <Empty className={className}>
      <EmptyHeader>
        {icon ? <EmptyMedia variant="icon">{icon}</EmptyMedia> : null}
        {stamp ? (
          <Stamp tone={stampTone} rotate="left" className="mb-1">
            {stamp}
          </Stamp>
        ) : null}
        <EmptyTitle>{title}</EmptyTitle>
        {description ? (
          <EmptyDescription>{description}</EmptyDescription>
        ) : null}
      </EmptyHeader>
      {action ? <EmptyContent>{action}</EmptyContent> : null}
    </Empty>
  )
}

function ErrorState({
  title = "Something went wrong",
  description = "The data could not be loaded. Try again.",
  onRetry,
  retryLabel = "Try again",
}: {
  title?: string
  description?: string
  onRetry?: () => void
  retryLabel?: string
}) {
  return (
    <Alert variant="destructive" className="p-4">
      <RiErrorWarningLine aria-hidden="true" />
      <AlertTitle>{title}</AlertTitle>
      <AlertDescription className="flex flex-col items-start gap-3">
        <p>{description}</p>
        {onRetry ? (
          <Button variant="outline" size="sm" onClick={onRetry}>
            <RiRefreshLine data-icon="inline-start" aria-hidden="true" />
            {retryLabel}
          </Button>
        ) : null}
      </AlertDescription>
    </Alert>
  )
}

export { LoadingState, EmptyState, ErrorState }
