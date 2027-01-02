import type * as React from "react"

type WordmarkStyle = "serif" | "sans"

interface LogoConcept {
  id: string
  number: string
  name: string
  description: string
  wordmark: WordmarkStyle
  Mark: () => React.JSX.Element
}

function FolioMark() {
  return (
    <g>
      <path
        d="M12 8h26l10 10v38H12z"
        style={{ fill: "var(--secondary)", stroke: "var(--foreground)" }}
        strokeWidth="2"
        strokeLinejoin="round"
      />
      <path
        d="M20 14h22l10 10v32H20z"
        style={{ fill: "var(--card)", stroke: "var(--foreground)" }}
        strokeWidth="2"
        strokeLinejoin="round"
      />
      <path d="M42 14l10 10h-10z" style={{ fill: "var(--primary)" }} />
      <path
        d="M26 28v25"
        fill="none"
        style={{ stroke: "var(--accent-text)" }}
        strokeWidth="1.5"
      />
      <path
        d="M32 32h14M32 39h14M32 46h9"
        fill="none"
        style={{ stroke: "var(--foreground)" }}
        strokeWidth="2"
        strokeLinecap="square"
      />
    </g>
  )
}

function OpenLedgerMark() {
  return (
    <g>
      <path
        d="M6 17c8-4 17-4 26 0v35c-9-4-18-4-26 0z"
        style={{ fill: "var(--card)", stroke: "var(--foreground)" }}
        strokeWidth="2"
        strokeLinejoin="round"
      />
      <path
        d="M58 17c-8-4-17-4-26 0v35c9-4 18-4 26 0z"
        style={{ fill: "var(--primary)", stroke: "var(--foreground)" }}
        strokeWidth="2"
        strokeLinejoin="round"
      />
      <path
        d="M32 17v35"
        fill="none"
        style={{ stroke: "var(--foreground)" }}
        strokeWidth="2"
      />
      <path
        d="M12 26h14M12 33h14M12 40h9"
        fill="none"
        style={{ stroke: "var(--muted-foreground)" }}
        strokeWidth="1.8"
        strokeLinecap="round"
      />
      <path
        d="M38 42l5-6 4 3 6-9"
        fill="none"
        style={{ stroke: "var(--primary-foreground)" }}
        strokeWidth="2.5"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </g>
  )
}

function CardStackMark() {
  return (
    <g>
      <rect
        x="9"
        y="35"
        width="42"
        height="18"
        rx="3"
        style={{ fill: "var(--secondary)", stroke: "var(--foreground)" }}
        strokeWidth="2"
      />
      <rect
        x="13"
        y="27"
        width="42"
        height="18"
        rx="3"
        style={{ fill: "var(--card)", stroke: "var(--foreground)" }}
        strokeWidth="2"
      />
      <g transform="rotate(-5 32 22)">
        <rect
          x="11"
          y="11"
          width="42"
          height="23"
          rx="3"
          style={{ fill: "var(--primary)", stroke: "var(--foreground)" }}
          strokeWidth="2"
        />
        <circle
          cx="20"
          cy="22.5"
          r="4"
          style={{ fill: "var(--primary-foreground)" }}
        />
        <path
          d="M28 19h16M28 26h11"
          fill="none"
          style={{ stroke: "var(--primary-foreground)" }}
          strokeWidth="2"
          strokeLinecap="round"
        />
      </g>
    </g>
  )
}

function BowlMonogramMark() {
  return (
    <g>
      <rect
        x="9"
        y="7"
        width="11"
        height="50"
        rx="5.5"
        style={{ fill: "var(--primary)" }}
      />
      <circle cx="34" cy="39" r="18" style={{ fill: "var(--primary)" }} />
      <circle cx="34" cy="39" r="8.5" style={{ fill: "var(--card)" }} />
      <circle cx="34" cy="39" r="3.5" style={{ fill: "var(--chart-2)" }} />
    </g>
  )
}

function InboxPocketMark() {
  return (
    <g>
      <rect
        x="21"
        y="5"
        width="22"
        height="26"
        rx="2"
        style={{ fill: "var(--primary)", stroke: "var(--foreground)" }}
        strokeWidth="2"
      />
      <path
        d="M26 12h12M26 18h8"
        fill="none"
        style={{ stroke: "var(--primary-foreground)" }}
        strokeWidth="2"
        strokeLinecap="round"
      />
      <path
        d="M8 24c0-2.2 1.8-4 4-4h40c2.2 0 4 1.8 4 4v27c0 2.2-1.8 4-4 4H12c-2.2 0-4-1.8-4-4z"
        style={{ fill: "var(--card)", stroke: "var(--foreground)" }}
        strokeWidth="2"
      />
      <path
        d="M8 25l24 16 24-16"
        fill="none"
        style={{ stroke: "var(--foreground)" }}
        strokeWidth="2"
        strokeLinejoin="round"
      />
    </g>
  )
}

function LedgerSealMark() {
  return (
    <g>
      <circle
        cx="32"
        cy="32"
        r="25"
        style={{ fill: "var(--card)", stroke: "var(--foreground)" }}
        strokeWidth="2.5"
      />
      <circle
        cx="32"
        cy="32"
        r="19"
        fill="none"
        style={{ stroke: "var(--primary)" }}
        strokeWidth="2"
        strokeDasharray="2.5 3.5"
      />
      <circle cx="32" cy="32" r="12" style={{ fill: "var(--primary)" }} />
      <path
        d="M25 28h14M25 34h9"
        fill="none"
        style={{ stroke: "var(--primary-foreground)" }}
        strokeWidth="2.5"
        strokeLinecap="round"
      />
    </g>
  )
}

const LOGO_CONCEPTS: LogoConcept[] = [
  {
    id: "folio",
    number: "01",
    name: "Folio",
    description:
      "Folded ledger page with ruled entries and a violet fold. Stationery-first, still legible at favicon size.",
    wordmark: "serif",
    Mark: FolioMark,
  },
  {
    id: "open-ledger",
    number: "02",
    name: "Open ledger",
    description:
      "An open checkbook with a rising tick on the right page. The most direct nod to money in and out.",
    wordmark: "serif",
    Mark: OpenLedgerMark,
  },
  {
    id: "card-stack",
    number: "03",
    name: "Card stack",
    description:
      "Three offset cards with a tilted top entry, like a register stack. Playful and compact.",
    wordmark: "serif",
    Mark: CardStackMark,
  },
  {
    id: "bowl-monogram",
    number: "04",
    name: "Bowl monogram",
    description:
      "A lowercase b drawn as a stem and bowl with a green target dot. Pairs with an uppercase sans wordmark.",
    wordmark: "sans",
    Mark: BowlMonogramMark,
  },
  {
    id: "inbox-pocket",
    number: "05",
    name: "Inbox pocket",
    description:
      "A receipt sliding into an envelope pocket. Leans toward intake, bills and records.",
    wordmark: "serif",
    Mark: InboxPocketMark,
  },
  {
    id: "ledger-seal",
    number: "06",
    name: "Ledger seal",
    description:
      "A circular seal with a dashed ring and ruled balance mark. The most stamp-and-approval of the set.",
    wordmark: "serif",
    Mark: LedgerSealMark,
  },
]

function LogoLockup({ concept }: { concept: LogoConcept }) {
  const Mark = concept.Mark
  const sans = concept.wordmark === "sans"

  return (
    <svg
      viewBox="0 0 320 88"
      role="img"
      aria-label={`${concept.name} logo concept`}
      className="h-auto w-full max-w-[320px]"
    >
      <g transform="translate(8 12)">
        <Mark />
      </g>
      {sans ? (
        <text
          x="86"
          y="48"
          fontSize="27"
          letterSpacing="3.5"
          style={{
            fill: "var(--foreground)",
            fontFamily: "var(--font-sans)",
            fontWeight: 700,
          }}
        >
          BUDGEX
        </text>
      ) : (
        <text
          x="86"
          y="51"
          fontSize="38"
          style={{
            fill: "var(--foreground)",
            fontFamily: "var(--font-display)",
          }}
        >
          budgex
          <tspan style={{ fill: "var(--accent-text)" }}>.</tspan>
        </text>
      )}
      <text
        x="88"
        y="68"
        fontSize="7.5"
        letterSpacing="2.2"
        style={{
          fill: "var(--muted-foreground)",
          fontFamily: "var(--font-mono)",
        }}
      >
        PERSONAL LEDGER
      </text>
    </svg>
  )
}

export { CardStackMark, LOGO_CONCEPTS, LogoLockup, type LogoConcept }
