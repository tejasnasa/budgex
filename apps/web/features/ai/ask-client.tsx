"use client"

import { useState, useTransition } from "react"
import Link from "next/link"

import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { askBudgexAction, parseQuickEntryAction } from "./actions"

interface MessageItem {
  id: string
  question: string
  answer: string
  source: "ai" | "template"
  citations: Array<{ label: string; value: string }>
}

export function AskClient(props: {
  enabled: boolean
  configured: boolean
  usedToday: number
  dailyLimit: number
}) {
  const [question, setQuestion] = useState("")
  const [quickText, setQuickText] = useState("")
  const [quickResult, setQuickResult] = useState<{
    type: string
    amountText: string
    date: string
    accountHint: string | null
    categoryHint: string | null
    source: string
  } | null>(null)
  const [messages, setMessages] = useState<MessageItem[]>([])
  const [error, setError] = useState<string | null>(null)
  const [isPending, startTransition] = useTransition()

  function handleAsk(e: React.FormEvent) {
    e.preventDefault()
    if (!question.trim()) return
    setError(null)
    const current = question
    startTransition(async () => {
      try {
        const res = await askBudgexAction(current)
        setMessages((prev) => [
          {
            id: `${Date.now()}`,
            question: res.question,
            answer: res.answer,
            source: res.source,
            citations: res.citations,
          },
          ...prev,
        ])
        setQuestion("")
      } catch (err) {
        setError(
          err instanceof Error ? err.message : "Could not answer question."
        )
      }
    })
  }

  function handleQuickParse(e: React.FormEvent) {
    e.preventDefault()
    if (!quickText.trim()) return
    setError(null)
    startTransition(async () => {
      try {
        const res = await parseQuickEntryAction(quickText)
        setQuickResult({ ...res.draft, source: res.source })
      } catch (err) {
        setError(err instanceof Error ? err.message : "Could not parse entry.")
      }
    })
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border pb-4">
        <div>
          <h1 className="font-heading text-2xl font-semibold tracking-tight">
            Ask
          </h1>
          <p className="text-sm text-muted-foreground">
            Read-only Q&amp;A and quick entry parser backed by your ledger
            totals.
          </p>
        </div>
        <div className="flex items-center gap-2 text-xs text-muted-foreground">
          <span>
            {props.enabled && props.configured
              ? `AI active (${props.usedToday}/${props.dailyLimit} today)`
              : "Using local summary mode"}
          </span>
          <Link href="/settings/ai" className="underline hover:text-foreground">
            AI settings
          </Link>
        </div>
      </div>

      <section className="space-y-3 border border-border p-4">
        <h2 className="text-sm font-medium">Type to add</h2>
        <form
          onSubmit={handleQuickParse}
          className="flex flex-col gap-2 sm:flex-row"
        >
          <Input
            value={quickText}
            onChange={(e) => setQuickText(e.target.value)}
            placeholder="450 lunch with Sam yesterday from HDFC"
            aria-label="Quick entry text"
            className="text-base"
          />
          <Button type="submit" disabled={isPending}>
            Parse draft
          </Button>
        </form>
        {quickResult ? (
          <div className="border border-border bg-muted/30 p-3 text-sm">
            <p className="font-medium">
              Draft ({quickResult.source}): {quickResult.type}{" "}
              {quickResult.amountText || "0"} on {quickResult.date}
            </p>
            <p className="text-xs text-muted-foreground">
              Account: {quickResult.accountHint ?? "Choose manually"} ·
              Category: {quickResult.categoryHint ?? "Choose manually"}
            </p>
          </div>
        ) : null}
      </section>

      <section className="space-y-3 border border-border p-4">
        <h2 className="text-sm font-medium">Ask Budgex</h2>
        <form onSubmit={handleAsk} className="flex flex-col gap-2 sm:flex-row">
          <Input
            value={question}
            onChange={(e) => setQuestion(e.target.value)}
            placeholder="How did I spend over the last 30 days?"
            aria-label="Ask Budgex question"
            className="text-base"
          />
          <Button type="submit" disabled={isPending}>
            {isPending ? "Thinking..." : "Ask"}
          </Button>
        </form>

        {error ? <p className="text-sm text-destructive">{error}</p> : null}

        <div className="space-y-3">
          {messages.length === 0 ? (
            <p className="text-sm text-muted-foreground">
              Ask about spending, top categories, or flagged outliers. Every
              figure shown comes directly from your transactions.
            </p>
          ) : (
            messages.map((msg) => (
              <div key={msg.id} className="space-y-2 border border-border p-3">
                <p className="text-sm font-medium">{msg.question}</p>
                <p className="text-sm text-foreground">{msg.answer}</p>
                <div className="flex flex-wrap gap-3 pt-1 text-xs text-muted-foreground">
                  {msg.citations.map((c) => (
                    <span key={c.label}>
                      {c.label}:{" "}
                      <span className="font-mono text-foreground">
                        {c.value}
                      </span>
                    </span>
                  ))}
                  <span className="ml-auto uppercase">{msg.source}</span>
                </div>
              </div>
            ))
          )}
        </div>
      </section>
    </div>
  )
}
