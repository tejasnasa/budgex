// @vitest-environment jsdom
import * as React from "react"
import { render, screen } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { describe, expect, it } from "vitest"

import { AmountInput } from "@/components/amount-input"

function Harness({
  currency = "INR",
  initial = null,
}: {
  currency?: string
  initial?: number | null
}) {
  const [amount, setAmount] = React.useState<number | null>(initial)
  return (
    <div>
      <label htmlFor="amount">Amount</label>
      <AmountInput
        id="amount"
        currency={currency}
        value={amount}
        onValueChange={setAmount}
        placeholder="0.00"
      />
      <output data-testid="parsed">
        {amount === null ? "empty" : String(amount)}
      </output>
    </div>
  )
}

describe("AmountInput", () => {
  it("parses typed commas and decimals as minor units", async () => {
    const user = userEvent.setup()
    render(<Harness />)

    await user.type(screen.getByLabelText("Amount"), "1,23,456.78")

    expect(screen.getByTestId("parsed")).toHaveTextContent("12345678")
    expect(screen.getByLabelText("Amount")).not.toHaveAttribute("aria-invalid")
  })

  it("handles pasted text with a currency symbol and spaces", async () => {
    const user = userEvent.setup()
    render(<Harness />)
    const input = screen.getByLabelText("Amount")

    await user.click(input)
    await user.paste("₹ 4,500.50")

    expect(input).toHaveValue("₹ 4,500.50")
    expect(screen.getByTestId("parsed")).toHaveTextContent("450050")
  })

  it("shows an error for invalid text and reports no amount", async () => {
    const user = userEvent.setup()
    render(<Harness />)
    const input = screen.getByLabelText("Amount")

    await user.type(input, "12abc")

    expect(input).toHaveAttribute("aria-invalid", "true")
    const error = screen.getByRole("alert")
    expect(error).toHaveTextContent("Enter a valid number")
    expect(input).toHaveAttribute("aria-describedby", error.id)
    expect(screen.getByTestId("parsed")).toHaveTextContent("empty")
  })

  it("recovers after the invalid text is replaced", async () => {
    const user = userEvent.setup()
    render(<Harness />)
    const input = screen.getByLabelText("Amount")

    await user.type(input, "abc")
    expect(screen.getByRole("alert")).toBeInTheDocument()

    await user.clear(input)
    await user.type(input, "250")

    expect(screen.queryByRole("alert")).not.toBeInTheDocument()
    expect(input).not.toHaveAttribute("aria-invalid")
    expect(screen.getByTestId("parsed")).toHaveTextContent("25000")
  })

  it("clears the error and the value when emptied", async () => {
    const user = userEvent.setup()
    render(<Harness initial={5000} />)
    const input = screen.getByLabelText("Amount")

    await user.clear(input)

    expect(screen.getByTestId("parsed")).toHaveTextContent("empty")
    expect(screen.queryByRole("alert")).not.toBeInTheDocument()
  })

  it("uses the currency's decimal places", async () => {
    const user = userEvent.setup()
    render(<Harness currency="JPY" />)

    await user.type(screen.getByLabelText("Amount"), "123.6")

    expect(screen.getByTestId("parsed")).toHaveTextContent("124")
  })
})
