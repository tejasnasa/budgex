// @vitest-environment jsdom
import { render, screen } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { afterEach, beforeEach, describe, expect, it } from "vitest"

import { Money } from "@/components/money"
import { PrivacyProvider, usePrivacy } from "@/components/privacy-provider"

function Toggle() {
  const { toggle, hidden } = usePrivacy()
  return (
    <button type="button" onClick={toggle}>
      {hidden ? "Show amounts" : "Hide amounts"}
    </button>
  )
}

function renderMoney() {
  return render(
    <PrivacyProvider>
      <Toggle />
      <Money amountMinor={12345600} currency="INR" />
    </PrivacyProvider>
  )
}

beforeEach(() => {
  window.localStorage.clear()
})

afterEach(() => {
  window.localStorage.clear()
})

describe("Money with privacy mode", () => {
  it("shows the formatted amount by default", () => {
    renderMoney()
    expect(screen.getByText("₹1,23,456.00")).toBeInTheDocument()
    expect(screen.queryByText("Amount hidden")).not.toBeInTheDocument()
  })

  it("replaces the amount with a hidden marker and removes it from the page", async () => {
    const user = userEvent.setup()
    renderMoney()

    await user.click(screen.getByRole("button", { name: "Hide amounts" }))

    expect(screen.queryByText("₹1,23,456.00")).not.toBeInTheDocument()
    expect(screen.getByText("Amount hidden")).toHaveClass("sr-only")

    const visual = screen.getByText("••••••")
    expect(visual).toHaveAttribute("aria-hidden", "true")
    expect(visual).toHaveClass("blur-[5px]")
  })

  it("can be turned back on and remembers the choice", async () => {
    const user = userEvent.setup()
    const { unmount } = renderMoney()

    await user.click(screen.getByRole("button", { name: "Hide amounts" }))
    expect(screen.getByRole("button", { name: "Show amounts" })).toBeVisible()
    expect(window.localStorage.getItem("budgex:privacy")).toBe("1")

    unmount()
    renderMoney()
    expect(await screen.findByText("Amount hidden")).toBeInTheDocument()
    expect(screen.queryByText("₹1,23,456.00")).not.toBeInTheDocument()

    await user.click(screen.getByRole("button", { name: "Show amounts" }))
    expect(screen.getByText("₹1,23,456.00")).toBeInTheDocument()
    expect(window.localStorage.getItem("budgex:privacy")).toBe("0")
  })
})
