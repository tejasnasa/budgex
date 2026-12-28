# Budgex overhaul plan

Nothing in this plan has been built yet.

## Contents

1. [What we are building](#1-what-we-are-building)
2. [What exists today](#2-what-exists-today)
3. [Decisions](#3-decisions)
4. [Feature list](#4-feature-list)
5. [Design direction](#5-design-direction)
6. [Architecture](#6-architecture)
7. [Data model](#7-data-model)
8. [AI design](#8-ai-design)
9. [How testing works](#9-how-testing-works)
10. [Phases](#10-phases)
11. [Risks](#11-risks)
12. [What is needed from Tejas](#12-what-is-needed-from-tejas)
13. [Sources](#13-sources)

---

## 1. What we are building

Budgex stays a personal budget tracker: record money in and out, see where it goes, and save toward goals. Everything around that core is rebuilt.

- **Website first.** A new Next.js app with a new UI, new data model and many new features. It works fully on phones, not just on desktop.
- **Expo app second.** iOS and Android, same theme, same account, same data.
- **No separate backend.** All server code lives inside the Next.js app. The Expo app calls route handlers in that same Next.js app.
- **AI through DeepSeek**, using the `openai` SDK pointed at DeepSeek's base URL.

The website is launchable at the end of Phase 11. Phases 12 to 14 add the app and never block the website.

### Rules that hold in every phase

1. Money is stored as whole minor units (paise, cents), never as a float.
2. Every read and write is scoped to a workspace the signed-in user belongs to, checked on the server.
3. Every input is validated on the server with Zod, even when the client already checked it.
4. Every screen works at 360 px wide, by keyboard, and in light and dark mode.
5. AI never changes financial data by itself. It proposes and the user confirms.
6. The product is fully usable with AI switched off or DeepSeek down.
7. A phase is finished only when its test gate passes.

---

## 2. What exists today

A Next.js 15 app using CSS Modules, Prisma 6, PostgreSQL and hand-written JWT sessions.

| Area | State |
|---|---|
| Sign up, log in, log out | Exists, with bugs listed below |
| Dashboard with week, month and category charts | Works |
| Create expense, create income | Works, create only |
| Expenses, Savings and History pages | "Coming Soon" placeholders only |
| Edit and delete, custom categories, goals UI, pagination, AI notifications | Described in the README, but there is no code for them |
| Tests | None |

### Problems the rebuild must not carry over

| Problem | Where | Fix in the new build |
|---|---|---|
| Login writes the email and **plaintext password** to the server log | `src/actions/auth.ts`, `console.log(values)` | Remove in Phase 0, before anything else. The dashboard also logs every expense (`src/app/dashboard/page.tsx`), which goes too. Structured logging with redaction after that |
| Failed sign-up still redirects to the dashboard, because `redirect` is in `finally`, so the error is hidden | `src/actions/auth.ts` | New auth flow with visible errors |
| Only the exact path `/dashboard` is protected. `/expenses`, `/savings` and `/history` are not | `src/middleware.ts` | Session check in the layout and again in every service call |
| Server actions trust the client's values | `src/actions/create.ts` | Shared Zod schemas, parsed on the server |
| Expense insert and balance update are two separate writes, so a failure between them leaves a wrong balance | `src/actions/create.ts` | Balances are derived from transactions, and multi-row writes use a database transaction |
| Amounts are floats | `prisma/schema.prisma` | Integer minor units |
| Categories are global to all users, nothing seeds them, and four names are hardcoded in the UI | schema, form, `colors.ts` | Per-workspace categories, seeded at sign-up |
| The dashboard loads every expense the user has ever made | `src/app/dashboard/page.tsx` | Aggregates in SQL, lists paginated by cursor |
| Mobile is detected from the user agent, and phones get **no navigation header** | `src/app/dashboard/page.tsx` | Responsive CSS and a bottom tab bar |
| Logging out does not wait for the cookie to be deleted | `src/actions/auth.ts` | Replaced by the auth library |
| README names `SECRET_KEY`, the code reads `SESSION_SECRET` | README, `sessions.ts` | Validated env file, with `.env.example` generated from the same list |

If the current site is deployed anywhere, treat passwords in its logs as exposed: clear those logs, and ask users to reset their passwords.

---

## 3. Decisions

Versions are the ones published on npm on 27 December 2026. Phase 0 pins exact versions in the lockfile.

| Area | Choice | Why |
|---|---|---|
| Repo | pnpm workspaces + Turborepo | Web and Expo share validation, money maths and theme tokens |
| Web | Next.js 16.5, React 19.3, App Router | Current stable. `middleware.ts` becomes `proxy.ts` in Next 16 |
| Language | TypeScript 6.0.x, strict | TypeScript 7.1 is out, but the lint tooling checked accepts only versions below 6.1. Expo SDK 58's template also uses 6.0 |
| UI | shadcn/ui on the UI SDK base, preset `b7kBsBkh5X` | As the prompt asks |
| Styling | Tailwind CSS 4 with the preset's CSS variables | Comes with the preset |
| Charts | shadcn `Chart`, which wraps Recharts 3 | Themed by the same tokens |
| Database | PostgreSQL | Kept from today |
| ORM | **Prisma 7.10, not 8** | Prisma 8 is npm's latest, but it replaces the client, query syntax and migration commands, and Better Auth's Prisma adapter supports only versions 5 to 7. Revisit when the adapter supports 8 |
| Auth | Better Auth 1.7 with its Expo plugin | Runs inside Next.js, covers sessions, password reset, 2FA, passkeys and mobile. Replaces the custom JWT code |
| Validation | Zod 4 | One schema for web, API and app |
| AI | `openai` SDK with `baseURL: https://api.deepseek.com`, model `deepseek-flash` | Supports JSON output, tool calls and images. See section 8 |
| Mobile | Expo SDK 58, Expo Router, React Native 0.88 | Current stable SDK |
| Mobile styling | Uniwind | Tailwind 4 syntax and CSS variables, so the token file is shared |
| Tests | Vitest, Testing Library, Playwright, axe; Jest and Maestro for Expo | See section 9 |
| Hosting | Vercel with a managed Postgres such as Neon | Assumption. Nothing except scheduled jobs and file storage is tied to Vercel, and both sit behind small interfaces |

### Two things to know about the UI stack

**UI SDK is web only.** It ships adapters for React, Vue, Svelte, Solid, Angular and web components, with no React Native one. The Expo app therefore cannot import the website's components. It gets the same look another way: the same tokens, fonts, icons and component names, with native components written for it. Section 6 explains how the two are kept in step.

**UI SDK is in beta** (`0.1.0-beta.26`). We pin the exact version, and import it only from `components/ui/`, so a breaking change touches one folder.

---

## 4. Feature list

Each feature has an ID, used in the phases and in test names. "New" means it is not working in today's code.

### Money basics

| ID | Feature | What it does | Phase |
|---|---|---|---|
| F01 | Accounts | Cash, bank, card, wallet, savings, investment and loan accounts, each with its own balance | 3 |
| F02 | Transactions | Create, edit, delete with undo, duplicate, bulk edit | 3 |
| F03 | Transfers | Move money between accounts without counting it as spending | 3 |
| F04 | Split transactions | One receipt across several categories | 3 |
| F05 | Custom categories | Groups, icons, colors, archive, merge | 3 |
| F06 | Tags, payees and notes | Extra ways to organise and find spending | 3 |
| F07 | Search and filters | Text, date, amount, category, account, tag; filters live in the URL and can be saved as views | 3 |
| F08 | Quick add | Global shortcut on desktop, center button on phones | 3 |
| F09 | Command palette | Jump to any page or action with `Ctrl/Cmd+K` | 3 |
| F10 | Reconcile | Compare an account with the real balance and record the difference | 3 |

### Planning

| ID | Feature | What it does | Phase |
|---|---|---|---|
| F11 | Category budgets | Monthly limits with progress and pace | 4 |
| F12 | Rollover | Carry unused or overspent amounts into the next month | 4 |
| F13 | Budget templates | 50/30/20, copy last month, or average of the last three | 4 |
| F14 | Safe to spend | One number: what can be spent today after bills and goals | 4, completed in 5 |
| F15 | Custom month start | Budget from payday, not only from the 1st | 4 |
| F16 | Dashboard | Rearrangeable cards, with a different default on phones | 4 |
| F17 | Savings goals | Target, deadline, contributions, pause, complete, projected finish date | 5 |
| F18 | Round-ups | Round each expense up and set the difference aside for a goal, as a tracked amount | 5 |
| F19 | Recurring transactions | Rent, salary, any repeating schedule | 5 |
| F20 | Bills and calendar | Upcoming, due, paid and overdue on a month view | 5 |
| F21 | Subscriptions | Finds repeating charges, shows yearly cost, flags price rises | 5 |
| F22 | Debt planner | Snowball against avalanche, payoff date, total interest | 5 |

### Data in and out

| ID | Feature | What it does | Phase |
|---|---|---|---|
| F23 | CSV import | Column mapping, preview, duplicate detection, undo a whole import | 6 |
| F24 | Rules | "If payee contains Swiggy, set category Food" | 6 |
| F25 | Receipts | Attach a photo or PDF to a transaction | 6 |
| F26 | Export and backup | CSV of transactions and JSON of everything | 6 |

### Understanding

| ID | Feature | What it does | Phase |
|---|---|---|---|
| F27 | Reports | Cash flow, category trends, payees, month against month | 7 |
| F28 | Net worth | Assets less debts over time | 7 |
| F29 | Forecast | Projected balance for the next 90 days, with a warning before it goes below zero | 7 |
| F30 | What-if | Try a change, such as "cancel two subscriptions", and see the forecast move | 7 |
| F31 | Multiple currencies | Per-account currency, one home currency for totals, rate saved with each transaction | 7 |
| F32 | Spending heatmap | Calendar of daily spending | 7 |
| F33 | Year in review | Shareable summary, with amounts hidden by default | 7 |

### AI, using DeepSeek

| ID | Feature | What it does | Phase |
|---|---|---|---|
| F34 | Type to add | "450 lunch with Sam yesterday from HDFC" becomes a filled form to confirm | 8 |
| F35 | Smart categories | Suggests a category for new and imported rows, and learns from corrections | 8 |
| F36 | Receipt scan | Photo becomes a split transaction to confirm | 8 |
| F37 | Ask Budgex | Chat about your own data, with the figures it used shown | 8 |
| F38 | Monthly review | Written summary of what changed and why | 8 |
| F39 | Unusual spending | Flags duplicates and outliers. Rules find them, AI words the explanation | 8 |
| F40 | Budget coach | Suggests limits from history, applied one at a time by the user | 8 |
| F41 | Daily nudge | At most one useful, non-repeating note a day, as the README promised | 8, delivered in 9 |

### Habit, sharing and trust

| ID | Feature | What it does | Phase |
|---|---|---|---|
| F42 | Notification center | In-app, web push and email, each with its own switch and quiet hours | 9 |
| F43 | Installable, works offline | Add expenses with no connection, synced later | 9 |
| F44 | Streaks and challenges | Logging streak, no-spend days, spending challenges. Can be turned off | 9 |
| F45 | Shared workspaces | Invite a partner or flatmate as owner, editor or viewer | 10 |
| F46 | Split and settle | Who paid, who owes, simplified settlements | 10 |
| F47 | Comments and activity log | Discuss a transaction, see who changed what | 10 |
| F48 | Account security | Email verification, password reset, 2FA, passkeys, device list | 2, 11 |
| F49 | Privacy mode | Blur all amounts with one tap | 1 |
| F50 | Delete my account | Export first, then remove everything | 11 |
| F51 | Onboarding and demo data | Set up in under two minutes, or explore with sample data | 11 |

### Expo app

| ID | Feature | What it does | Phase |
|---|---|---|---|
| F52 | Core app | Dashboard, transactions, budgets, goals, bills | 13 |
| F53 | Native capture | Camera receipt scan and type to add | 13 |
| F54 | Offline entry | Local queue in SQLite, synced when back online | 13 |
| F55 | Biometric lock | Face ID or fingerprint to open | 14 |
| F56 | Push notifications | Bills, budget limits, daily nudge | 14 |
| F57 | Home screen widget | Safe to spend, plus quick add | 14 |

**Left out on purpose:** automatic bank connections, because they need a paid and regulated provider; moving real money; and investment advice. CSV import covers the first for now.

### Scope boundary

The first launch is F01 to F22 plus CSV import, rules and export (F23, F24, F26), polished and running with AI off. Everything else is added after that without changing the core. If time runs short, drop F30, F33, F44, F46 and F57 first, then F25, F28, F29, F31, F32 and the Expo app. Reports, AI, sharing, offline and Expo are separate bets, not prerequisites for launch.

---

## 5. Design direction

### What the preset gives us

Running the prompt's command shows what the preset code resolves to:

| Setting | Value |
|---|---|
| Style | Nova |
| Base color | Zinc |
| Accent theme | Green |
| Radius | None, so corners are square |
| Body font | Geist Mono |
| Heading font | Instrument Sans |
| Icons | Remix Icon |
| Menus | Inverted and translucent, subtle accent |
| Chart color | Zinc |

The CLI resolves the code through `ui.shadcn.com`, which was blocked where this plan was written. The settings above come from the CLI's own request; the generated files themselves have not been seen. Phase 0 generates them and they become the source of truth.

### The idea: a modern ledger

Square corners, monospaced figures and thin rules already look like a well-made account book, so the design leans into that.

- **Numbers lead.** The key figure on each screen is the largest thing on it. Digits are monospaced, so columns line up by themselves.
- **Lines, not boxes.** Hairline borders and spacing separate content. No shadows, gradients or glass.
- **Green has a job.** It marks the primary action, income and progress. It is not decoration.
- **Expenses are neutral, not red.** Spending is normal. Red is only for overspent, overdue and destructive actions.
- **Never color alone.** Every state also has a sign, icon or word.

### Tokens we add to the preset

| Token | Use |
|---|---|
| `--positive`, `--warning`, `--negative` with foregrounds | Income, near limit, over limit |
| `--category-1` to `--category-12` | Category colors. Needed because the preset's chart colors are greys, which cannot tell twelve categories apart |
| `--accent-text` | A green light enough to read as text in dark mode. The theme's dark `--primary` is meant as a button background |

All pairs are checked for WCAG AA contrast by a test, in both modes.

### Responsive behavior

| Width | Navigation | Layout |
|---|---|---|
| Below 640 px | Bottom bar: Home, Transactions, **Add**, Budgets, More | One column. Tables become lists. Forms open in a drawer |
| 640 to 1023 px | Icon sidebar | Two columns |
| 1024 px and up | Full sidebar, collapsible | Up to twelve-column grid, detail panel beside the list |

Touch targets are at least 44 px. Inputs use 16 px text so iOS does not zoom. The bottom bar respects the safe area. Nothing depends on hover. Layout is decided by CSS, never by user agent.

### Screens

| Route | Purpose | On phones |
|---|---|---|
| `/` | Landing page | Same content, one column |
| `/login`, `/signup`, `/forgot-password`, `/verify` | Auth | Full screen |
| `/onboarding` | Currency, accounts, first budget | One question per step |
| `/dashboard` | Safe to spend, budget pace, upcoming bills, recent activity | Safe to spend first, then stacked cards |
| `/transactions` | List, filters, bulk edit | Grouped by day, swipe actions with menu equivalents |
| `/accounts`, `/accounts/[id]` | Balances, reconcile | List, then detail |
| `/budgets` | Limits, pace, rollover | One row per category |
| `/goals`, `/goals/[id]` | Progress and contributions | Cards |
| `/bills` | Calendar, recurring, subscriptions | Agenda list by default |
| `/debts` | Payoff planner | Inputs, then result |
| `/reports` | Tabs for each report | Scrollable tabs, simplified charts |
| `/ask` | AI chat | Full screen with input fixed at the bottom |
| `/import` | Import wizard and rules | Steps |
| `/shared` | Balances between members | List |
| `/settings/*` | Profile, security, notifications, AI, data, members | List, then detail |

Every data screen has four designed states: loading, empty with a next step, error with retry, and filled.

---

## 6. Architecture

```
budgex/
├── apps/
│   ├── web/                      Next.js: the website and the only server
│   │   ├── app/
│   │   │   ├── (marketing)/      landing
│   │   │   ├── (auth)/           login, signup, reset
│   │   │   ├── (app)/            signed-in screens
│   │   │   └── api/
│   │   │       ├── auth/[...all]/   Better Auth
│   │   │       ├── v1/              JSON API used by Expo and client components
│   │   │       └── jobs/daily/      scheduled job
│   │   ├── components/ui/        shadcn components, the only UI SDK imports
│   │   ├── components/           app components
│   │   ├── features/             one folder per feature: screens, forms, actions
│   │   ├── server/
│   │   │   ├── services/         business logic, the only code that calls Prisma
│   │   │   ├── ai/               DeepSeek client, prompts, tools
│   │   │   ├── jobs/             daily tasks
│   │   │   └── auth.ts, db.ts, env.ts
│   │   ├── prisma/
│   │   └── e2e/
│   └── mobile/                   Expo, from Phase 12
├── packages/
│   ├── core/                     pure TypeScript: Zod schemas, money, dates, budget and forecast maths
│   ├── api-client/               typed fetch client for /api/v1
│   └── tokens/                   theme values, shared by web and mobile
├── legacy/                       the current app, removed in Phase 11
├── plan.md
└── turbo.json
```

### One set of rules, two ways in

```
Website page   ──►  server component ─┐
Website form   ──►  server action    ─┼─►  services  ──►  Prisma  ──►  PostgreSQL
Expo app       ──►  /api/v1 handler  ─┘
```

- Pages, actions and handlers only check the session, parse the input and call a service. A lint rule stops Prisma being imported anywhere outside `server/`.
- A service takes a context of `{ userId, workspaceId, role }` first. There is no way to query without it.
- `packages/core` has no React, Next.js or database imports, so budget maths gives the same answer on the web and on a phone.
- API errors share one shape: `{ error: { code, message, fields? } }`.
- Creating requests accept an `Idempotency-Key`, which makes offline retries safe. The key and the response are stored for 24 hours, unique per workspace, so a retry returns the first result instead of writing twice.
- One daily job is created behind an interface. The scheduling mechanism (Vercel Schedules or an external caller hitting the secret-protected endpoint) is settled before the job is built, because the free plan's limits decide the design.

### Sharing the theme with Expo

1. `packages/tokens` reads the CSS variables from the web app's `globals.css` and writes a mobile theme file.
2. A test fails if the two differ.
3. Mobile components use the same names and variants as the web ones: `Button`, `Card`, `Field`, `Progress`, `Badge`, `Sheet`.
4. Both load Geist Mono, Instrument Sans and Remix Icon.

### Scheduled work

One daily job creates due recurring transactions, refreshes exchange rates, updates net worth snapshots, and prepares notifications. Vercel's free plan limits cron jobs to once per day, within the scheduled hour, so the design needs only one run. Vercel now calls Cron Jobs a legacy feature and points to Schedules; Phase 9 checks which to use.

- The endpoint requires a secret and can be run twice without doing anything twice.
- Due recurring transactions are also created when the user opens the app, so a missed run is invisible.
- It runs at 23:00 UTC, which is 4:30 AM in India and outside DeepSeek's peak pricing hours.

---

## 7. Data model

Every financial record belongs to a **workspace**, not directly to a user. Each user gets a personal workspace at sign-up. This costs little now, and makes sharing in Phase 10 an addition instead of a rewrite.

| Model | Main fields | Notes |
|---|---|---|
| `User`, `Session`, `Account`, `Verification` | Managed by Better Auth | Its `Account` table is mapped to `auth_accounts` so it does not clash with money accounts |
| `Workspace` | name, homeCurrency, timezone, monthStartDay | |
| `Member` | workspaceId, userId, role | Owner, editor, viewer |
| `Invite` | email, role, tokenHash, expiresAt | |
| `FinancialAccount` | name, type, currency, openingBalance, archivedAt | Balance is derived |
| `CategoryGroup`, `Category` | name, kind, icon, color, archivedAt | Unique name per workspace |
| `Transaction` | accountId, type, amount, currency, homeAmount, fxRate, date, payeeId, note, status, transferId, recurringId, importId, createdById, deletedAt | Type is expense, income, transfer or adjustment |
| `TransactionSplit` | transactionId, categoryId, amount | At least one per expense or income, none on transfers |
| `Payee`, `Tag`, `TransactionTag` | name | |
| `SavedView` | name, filters | |
| `Budget` | categoryId, month, limit, rollover | Unique per category and month |
| `Goal`, `GoalContribution` | target, deadline, status; amount, date, source | Progress is derived |
| `RecurringRule` | template, schedule, nextDate, endDate, autoPost | |
| `RecurringOccurrence` | ruleId, dueDate, status, transactionId | Unique per rule and date, which prevents duplicates |
| `Debt` | accountId, interestRate, minimumPayment | |
| `ImportBatch`, `ImportProfile` | file hash, counts; saved column mapping | |
| `Rule` | conditions, actions, priority | |
| `Attachment` | transactionId, storageKey, type, size | File is private |
| `ExchangeRate` | base, quote, date, rate | |
| `NetWorthSnapshot` | date, assets, liabilities | |
| `ExpenseShare`, `Settlement` | memberId, amount | Shared expenses |
| `Comment`, `ActivityLog` | who, what, before and after | |
| `Notification`, `NotificationPreference`, `PushDevice` | | Web and Expo |
| `AiConversation`, `AiMessage`, `AiUsage`, `AiSuggestion` | tokens, feature, accepted or rejected | |
| `IdempotencyKey` | workspaceId, key, requestHash, response, expiresAt | Unique per workspace and key. Cleared after 24 hours |

### Rules the database and services enforce

- Amounts are `BigInt` minor units, with the currency beside them. They become ordinary numbers only at the API boundary, where a check confirms they are in the safe range. Currencies with zero or three decimals work.
- `date` is a calendar date with no time. A lunch on the 5th stays on the 5th in every timezone. Budget periods and "today" use the workspace timezone; a transaction's date is never shifted by another zone.
- Splits add up exactly to the transaction. Any leftover paisa goes to the largest split.
- A transfer is two linked rows, written together. A transfer between accounts in different currencies stores one amount and rate per side, and neither side counts as income or spending.
- A refund is an expense with a negative sign against the original category, or an income linked to the original expense. It reduces spending in the month it is posted, and budgets and reports use the same rule.
- A reconciliation adjustment changes the account balance only. It is excluded from spending, income, budgets and reports.
- Round-ups are tracked amounts only. They do not move money or change any account balance, and safe to spend ignores them until the user records a real contribution.
- Balance is the opening balance plus posted transactions. It is never stored as an editable number.
- Changing the workspace home currency leaves past transactions and their saved home amounts alone. Only new transactions use the new home currency, and reports show the currency of each total.
- Deletes are soft for 30 days, which powers undo. Unique keys for imports and recurring occurrences ignore soft-deleted rows, and the daily job removes rows past the window.
- Indexes start with `workspaceId`, beginning with `(workspaceId, date, id)` for the main list.

### Old data

The existing database is not migrated. The signed-in app has no real user base worth carrying, so a new workspace is created at sign-up and old records stay where they are. If the old site is still deployed, the log cleanup in Phase 0 is released to it by itself, and its logs are cleared.

---

## 8. AI design

### Provider

| Item | Value on 27 December 2026 |
|---|---|
| Base URL | `https://api.deepseek.com` |
| Default model | `deepseek-flash`: JSON output, tool calls and image input |
| Optional model | `deepseek-v4-pro`: no image input, about three to four times the price. Only used if Flash fails our quality checks |
| Flash price per 1M tokens | $0.15 input and $0.60 output off-peak. Double at peak |
| Peak hours | 01:00 to 04:00 and 06:00 to 10:00 UTC on weekdays, which includes 11:30 AM to 3:30 PM in India |

As an example, a type-to-add request of about 1,000 input and 200 output tokens costs about $0.0003 off-peak. Thinking mode is on by default at DeepSeek, so it is turned off for short tasks, which would otherwise be slower and use more output tokens.

Model name, base URL and key come from environment variables. The key is only read on the server.

### Division of work

**Code does the maths and the AI does the language.** Totals, forecasts and outlier detection are ordinary tested functions. The model gets the results and explains them.

| Feature | Model receives | Model returns | Then |
|---|---|---|---|
| Type to add | The text, today's date, names of accounts and categories | JSON draft | User confirms the form |
| Smart categories | Payee, amount, category names, recent corrections | Category and confidence | Rules run first. Low confidence stays uncategorised |
| Receipt scan | Image | Merchant, date, lines, total | Total checked against lines, then user confirms |
| Ask Budgex | Question and read-only tools | Answer | Figures shown with a link to the matching transactions |
| Monthly review, nudge | Totals calculated by us | Short text | Every number in the text must match our data, or a template is used |

### Safeguards

- Every reply is parsed with Zod. On failure, one retry, then the ordinary manual flow.
- Chat tools are read-only and get the workspace from the session. The model cannot choose whose data it reads.
- Payees, notes, receipts and imported files are treated as data. Text such as "ignore your instructions" in a note has no power, because no tool can write.
- Names, emails and account numbers are not sent. Settings explain what is sent to DeepSeek, and AI stays off until the user turns it on.
- A written summary may contain only numbers from a set we compute (amounts, totals, counts, percentages rounded to a stated precision, and rounded forms such as "about ₹2.3k"). A number outside that set rejects the text and falls back to a template.
- Nudge repetition is checked in code against a stored list of recent nudge topics and hashes. The model is shown that list, but the code decides whether a new nudge is a repeat.
- Per-user daily limits and a global monthly spending limit, both recorded in `AiUsage`. In a shared workspace the owner's limit and wallet pay for calls, and members see the remaining allowance.
- Timeouts, and a pause on AI calls after repeated failures.

---

## 9. How testing works

| Layer | Tool | Covers |
|---|---|---|
| Unit | Vitest | `packages/core`: money, dates, budgets, forecasts |
| Property | Vitest with fast-check | Rules that must hold for any input, such as splits always adding up |
| Integration | Vitest with real PostgreSQL | Services, permissions, migrations |
| API | Vitest calling handlers | Status codes, validation, contract with `api-client` |
| Component | Testing Library | Forms, states, keyboard use |
| End to end | Playwright | Real journeys in Chromium, and WebKit for iPhone |
| Accessibility | axe in Playwright | Every screen, light and dark |
| Visual | Playwright screenshots | Main screens at 360, 768 and 1440 px |
| AI | Recorded replies by default, small live set on request | Parsing, fallbacks, answer quality |
| Mobile | Jest, React Native Testing Library, Maestro | Components and journeys |

**The gate at the end of every phase:**

```bash
pnpm verify      # lint, types, unit, integration, API, component tests, production build
pnpm test:e2e    # Playwright, including axe and the three screen widths
```

Both must pass in CI. All tests from earlier phases stay in the suite, so a later phase cannot quietly break an earlier one. No test is skipped to pass a gate. `packages/core` keeps at least 95% branch coverage, and services at least 85%.

Integration tests run against a real PostgreSQL database. Each test file gets its own schema, migrated once and dropped before and after, so files can run in parallel without seeing each other's rows. CI uses the same setup through the PostgreSQL service container, and the same command runs locally against the Docker Compose database.

A failing test may never be skipped or muted to unblock a branch. If a test is known to be flaky, it is fixed or removed with a note on what replaced its check.

---

## 10. Phases

Order: 0 → 1 → 2 → 3 → 4 → 5, then 6 to 10, then 11 (website launch), then 12 to 14 (Expo). Phases 6 and 7 can swap. Phase 8 needs 6 for receipts and imports.

Each phase is one or more pull requests, and leaves the app working.

### Phase 0: Foundation

**Goal:** a clean repo with the new Next.js app running and checked by CI.

**Steps**

1. Remove the password and expense logging from the current app. This is worth releasing on its own.
2. Move the current app into `legacy/`, set up pnpm workspaces and Turborepo.
3. Install the skills the prompt names, if missing:
   ```bash
   npx skills add shadcn/ui
   npx skills add vercel-labs/ui --skill ui-sdk
   ```
4. Create the web app. This is the prompt's command, with two flags so that it lands in the workspace without questions:
   ```bash
   cd apps
   npx shadcn@latest init --preset b7kBsBkh5X --base ui-sdk --template next --name web --no-monorepo
   ```
5. Commit the untouched output by itself, so later changes to it are easy to see.
6. Pin exact versions, including TypeScript 6.0.x, Prisma 7.10.x and UI SDK.
7. Add local PostgreSQL through Docker Compose, a validated `env.ts`, and `.env.example`. Create the new hosted database separately, since it is not part of the repository.
8. Set up Vitest, Playwright, axe, ESLint, Prettier, and GitHub Actions with a PostgreSQL service. Use one schema per integration test file, as described in section 9.
9. Add error reporting and structured logs that redact passwords, tokens, notes and amounts.
10. Settle the open infrastructure questions: which scheduler runs the daily job on the chosen plan, and which component base replaces UI SDK if it fails. The fallback trigger is failing to generate components, or the beta breaking a core component in the kitchen sink. If triggered, reinstall components on the stock shadcn base; the rest of the app does not change.

**Tests**

- [ ] `components.json` has the UI SDK base, and `globals.css` has every expected token
- [ ] App fails to start with a clear message when an environment variable is missing
- [ ] Logger removes passwords and tokens from nested objects
- [ ] Browser test: home page loads with no console errors at all three widths
- [ ] CI passes on a clean clone, and fails when a test is deliberately broken

**Done when:** a new contributor can go from clone to running app with the README alone.

### Phase 1: Design system and app shell

**Goal:** the new look, on every screen size, with sample data.

**Steps**

1. Add the extra tokens from section 5, with light, dark and system themes and no flash on load.
2. Add the needed shadcn components: sidebar, drawer, dialog, command, table, chart, field, select, combobox, calendar, toast, skeleton, empty and tabs.
3. Build shared pieces: `Money`, `AmountInput`, `StatCard`, `ProgressBar`, `CategoryIcon`, `PageHeader`, `ResponsiveDialog` (dialog on desktop, drawer on phones), and the four data states.
4. Build the shell: sidebar, phone bottom bar, page transitions that respect reduced motion.
5. Add privacy mode (F49).
6. Build a development-only `/kitchen-sink` page showing everything.
7. Draft the dashboard and transactions screens with sample data. **Pause for Tejas to review the look here**, before it is repeated across fifteen screens.

**Tests**

- [ ] Contrast of every token pair meets AA in light and dark
- [ ] `Money` formats INR with Indian grouping (₹1,23,456.00), plus USD, JPY and KWD, and negatives
- [ ] `AmountInput` handles pasting, commas, decimals and invalid text
- [ ] Privacy mode hides amounts from screen readers as well as from view
- [ ] Browser: navigate every section by keyboard only, and by the phone bottom bar
- [ ] No horizontal scrolling at 360 px on any screen
- [ ] axe finds no violations; screenshots saved for three widths in both themes

**Done when:** the look is approved and the shell passes at every width.

### Phase 2: Data and auth

**Goal:** real accounts, private data, and a safe route for old records.

**Steps**

1. Write the full Prisma schema from section 7 for users, workspaces, accounts, categories and transactions. Later phases add their own tables.
2. Set up Better Auth: email and password, verification, reset, optional Google sign-in and rate limits.
3. Protect routes in the signed-in layout. `proxy.ts` only does quick redirects, and services always check again.
4. At sign-up, create the workspace, a cash account and starter categories in one transaction.
5. Build service context, roles, error shape and the `/api/v1` wrapper.
6. Build auth screens, and basic profile and session settings.
7. Add the email service with authenticated sending (SPF and DKIM) and bounce handling, so verification and reset messages arrive. Back up the production database before the first outside user.
8. Write a seed script with realistic sample data for development and demos.

**Tests**

- [ ] Sign up, verify, log in, log out, reset password
- [ ] Duplicate email shows an error and does not redirect (today's bug)
- [ ] Every signed-in route redirects a visitor who is not logged in, checked by walking the route list
- [ ] **Isolation suite:** user A tries to read, change and delete user B's records through every service and endpoint, and always gets "not found". New endpoints are added automatically
- [ ] Too many login attempts are slowed down

**Done when:** two users can use the app with no way to see each other's data.

### Phase 3: Accounts and transactions

**Goal:** the daily loop. Features F01 to F10.

**Steps**

1. Money and date functions in `packages/core`.
2. Services, actions and API for accounts, categories, payees, tags and transactions.
3. Transactions screen: paginated by cursor, grouped by day, filters in the URL, saved views, bulk edit.
4. Transaction form: expense, income or transfer; splits; quick dates; remembers the last account and category.
5. Quick add, command palette, keyboard shortcuts.
6. Category manager with archive and merge. Reconcile flow.
7. Undo for deletes.

**Tests**

- [ ] Property: splits always equal the total, for any amount and number of splits
- [ ] Property: a transfer never changes the total across accounts in the same currency
- [ ] Property: balance after any sequence of create, edit, delete and undo equals a fresh recalculation
- [ ] If the second half of a transfer fails, neither half is saved
- [ ] Merging categories moves every split and loses none
- [ ] Paging through 10,000 rows shows each once, even when a row is added midway
- [ ] A date entered at 11:30 PM in India stays on that day
- [ ] Browser: add, edit, split, filter, delete and undo, on phone and desktop
- [ ] First page of 10,000 transactions responds within 200 ms on the CI database

**Done when:** a new expense takes under ten seconds on a phone.

### Phase 4: Budgets and dashboard

**Goal:** know where you stand at a glance. Features F11 to F16.

**Steps**

1. Budget maths: period from custom start day, spent, remaining, rollover, pace.
2. Budgets screen with inline editing and templates.
3. Dashboard cards: safe to spend, budget pace, cash flow, top categories, recent activity, accounts.
4. Card order saved per user, with a non-drag alternative.
5. Safe to spend, first version: money in spending accounts, limited by what the budget has left, divided by the days left. Phase 5 also subtracts bills and planned goal contributions. A "how is this calculated" panel shows every part.

**Tests**

- [ ] Period starts on the 29th, 30th and 31st, in February, and in leap years
- [ ] Rollover across several months, with overspending, and after editing an old transaction
- [ ] Transfers never count as spending. Refunds reduce spending
- [ ] Safe to spend is never negative, and explains why it is zero
- [ ] Dashboard totals equal the transactions screen with the same filter
- [ ] Browser: create a budget from a template, add an expense, and watch both screens update
- [ ] Dashboard empty state, with one account, and with three years of data

**Done when:** each dashboard number can be traced to the transactions behind it.

### Phase 5: Goals, bills and debts

**Goal:** plan ahead. Features F17 to F22, and F14 completed.

**Steps**

1. Goals: contributions, withdrawals, pause and complete, projected date from recent pace, round-ups.
2. Recurring rules with an occurrence for each due date. Edit one, or this and all later ones.
3. Bills: calendar and agenda, mark as paid, match to an existing transaction.
4. Subscription detection from history: similar payee, amount and gap. User confirms each one.
5. Debt planner comparing snowball and avalanche.

**Tests**

- [ ] Monthly on the 31st, every two weeks, yearly on 29 February, end dates
- [ ] Creating due items twice, or at the same moment from two requests, makes one transaction
- [ ] After 45 days away, all missed items appear with the right dates
- [ ] Goal projection with no contributions, irregular ones, and an already-met target
- [ ] Debt results match worked examples, and a payment below the interest shows "never paid off"
- [ ] Detection finds planted subscriptions in sample data and ignores regular groceries
- [ ] Browser: create rent, mark it paid, and see safe to spend change

**Done when:** next month's bills and goals are visible and included in safe to spend.

### Phase 6: Import, rules, receipts and export

**Goal:** get data in quickly and out freely. Features F23 to F26.

**Steps**

1. CSV wizard: upload, map columns, choose date and number format, preview, import. Remembers each bank's layout.
2. Duplicate detection by date, amount and similar payee, reviewed by the user.
3. Undo a whole import.
4. Rules with a "matches 14 past transactions" preview, and optional use on past rows.
5. Private receipt storage behind an interface, with short-lived links, plus size and type checks.
6. CSV and JSON export, and restore from JSON into an empty workspace.

**Tests**

- [ ] Fixtures: Indian and European number formats, separate debit and credit columns, odd encodings, quotes, blank and broken rows
- [ ] Importing the same file twice adds nothing the second time
- [ ] Undo restores balances exactly
- [ ] Rules run in priority order and give the same result each time
- [ ] Export then restore gives identical data
- [ ] Exported cells starting with `=`, `+`, `-` or `@` cannot run as spreadsheet formulas
- [ ] Another user cannot open a receipt link, expired links fail, and a renamed `.exe` is rejected
- [ ] Browser: import 1,000 rows on desktop and a small file on a phone

**Done when:** a real bank statement imports cleanly, and all data can be taken out.

### Phase 7: Reports and forecasting

**Goal:** understand the past and see what is coming. Features F27 to F33.

**Steps**

1. SQL aggregates for each report, with shared date range and comparison controls.
2. Cash flow, category trends, payees, heatmap. Each chart also has a table view.
3. Net worth, with daily snapshots and backfill from history.
4. Forecast: current balances, known bills and income, and typical variable spending, shown as a range.
5. What-if changes on top of the forecast, never saved to real data.
6. Currencies: daily rates from a free source, rate saved on each transaction, manual override. Confirm the source covers the currencies we need before relying on it.
7. Year in review with an image to share.

**Tests**

- [ ] Every report total matches a simple recalculation in TypeScript over the same data
- [ ] Changing today's rate does not change past totals
- [ ] Missing rate, weekend rate, and a change of home currency
- [ ] Forecast on a fixed scenario matches a hand-worked result
- [ ] What-if leaves the database unchanged
- [ ] Shared image has no amounts unless the user turned them on
- [ ] Charts are readable at 360 px and have text equivalents
- [ ] Reports over 50,000 transactions respond within 500 ms on the CI database

**Done when:** the forecast warns about a planted shortfall before it happens.

### Phase 8: AI

**Goal:** less typing and clearer answers. Features F34 to F41.

**Steps**

1. DeepSeek client: retries, timeouts, Zod parsing, usage records, limits, and a switch to turn it off.
2. Consent and AI settings.
3. Type to add, then smart categories, including for imports in batches.
4. Receipt scan. Check image limits in DeepSeek's documentation first, and shrink photos on the device.
5. Ask Budgex, with streaming and read-only tools: `get_totals`, `search_transactions`, `get_budget_status`, `get_forecast`, `get_goals`.
6. Outlier detection in code, explanations by the model.
7. Monthly review, budget coach and nudge text. Recent nudges are included in the prompt and compared, to avoid repeats.
8. A set of about 100 example inputs with expected results, including Hinglish and mixed currencies.

**Tests**

- [ ] With recorded replies: valid, broken JSON, wrong types, empty, timeout and rate limit. The user always ends up with a working form
- [ ] With AI off, no request is sent and all other tests still pass
- [ ] Reaching a limit gives a clear message and blocks further calls
- [ ] Isolation suite extended to every chat tool
- [ ] Instructions hidden in a note, payee, CSV row or receipt have no effect
- [ ] A summary containing a number outside the computed set is rejected; rounded values and percentages from our data pass
- [ ] No request contains an email, name or account number
- [ ] Live check, run by hand: at least 90% of amounts and dates right on the example set, and 80% of categories
- [ ] Browser: type to add, correct the category, confirm, and see the correction used next time

**Done when:** targets are met on the live check, and the measured cost per active user is written down.

### Phase 9: Notifications, offline and habits

**Goal:** useful reminders and reliable entry anywhere. Features F41 to F44.

**Steps**

1. Notification center with preferences and quiet hours in the user's timezone.
2. Web push and email. On iPhone, web push needs the site to be added to the home screen, so explain that in the prompt.
3. Daily job from section 6.
4. Installable app with an offline page and cached shell.
5. Offline queue for new transactions, with a visible "waiting to sync" state. Editing old records needs a connection, which avoids conflicts.
6. Streaks and challenges, off by default for anyone who skips them in onboarding.

**Tests**

- [ ] Running the daily job twice, or twice at once, sends one notification
- [ ] Job without the secret is refused
- [ ] One user's failure does not stop the others
- [ ] Quiet hours and one nudge per day, across timezones and clock changes
- [ ] Browser: go offline, add three expenses, reconnect, and find exactly three
- [ ] A lost reply followed by a retry does not create a duplicate
- [ ] Logging out clears cached private data

**Done when:** an expense added in airplane mode always arrives, once.

### Phase 10: Sharing

**Goal:** money with other people. Features F45 to F47.

**Steps**

1. Invites, roles, workspace switcher, leaving, and transferring ownership.
2. Shared expenses: equal, exact, percentage or shares. A settlement records who paid whom; optionally it also creates a linked transfer transaction in the payer's account, which the user chooses.
3. Balances with the fewest settlements, and recording a settlement.
4. Comments and activity log.
5. Say what happens when a member is removed or deletes their account: their past transactions, settlements and comments stay with the workspace and are shown as "removed member". A workspace owner who deletes their account must hand ownership to another member or delete the workspace.

**Tests**

- [ ] Every role against every action, generated as a table
- [ ] Invites: expired, used twice, opened by the wrong email
- [ ] A removed member loses access on the next request
- [ ] Property: shares always equal the total, and balances always sum to zero
- [ ] Property: following the suggested settlements clears every balance
- [ ] Personal workspace stays private from shared workspace members
- [ ] Browser: two signed-in users share, split and settle

**Done when:** two people can run a shared budget for a month without a spreadsheet.

### Phase 11: Finish and launch the website

**Goal:** ready for real users. Features F48, F50 and F51.

**Steps**

1. New landing page using real product screens.
2. Onboarding and demo mode. Demo data lives in a separate, clearly marked workspace the user can leave or delete in one tap; it is never mixed into their own workspace.
3. 2FA, passkeys and device list. Account deletion with export offered first.
4. Security review: headers, content security policy, dependency audit, rate limits, permissions, CSRF on cookie-authenticated handlers, file upload checks.
5. Performance and accessibility pass, including a manual screen reader check.
6. Backups, with a practiced restore. Monitoring and alerts.
7. Launch. Keep the old database read-only for 30 days, then retire it.
8. Rewrite the README to match what exists, and remove `legacy/`. Keep the MIT licence and credit to the original author, Tejas.

**Tests**

- [ ] Whole journey in Chromium and WebKit: sign up, onboard, add, budget, import, ask, export, delete account
- [ ] After deletion, no rows or files remain for that user
- [ ] Lighthouse on mobile: 90 or more for performance, 100 for accessibility on main screens
- [ ] Main screens: largest content within 2.5 s and layout shift below 0.1 on a mid-range phone profile
- [ ] Restoring a backup into an empty database passes the balance checks
- [ ] Demo workspace can be left or deleted without leaving rows in the user's own workspace
- [ ] Checked by hand on one real iPhone and one real Android phone

**Done when:** the site is live and a new user can sign up and get value without help.

### Phase 12: Expo foundation

**Goal:** the app opens, looks like Budgex, and signs in.

**Steps**

1. Create `apps/mobile` with Expo SDK 58 and Expo Router. Use the React version from Expo's template, and keep the web app on a compatible one.
2. First, a short trial of Uniwind with our tokens, including `oklch` colors. If they do not work, the token script writes hex values instead.
3. Generate the mobile theme, load fonts and icons, and build the base components.
4. Better Auth's Expo client, with the session in secure storage and the app scheme in the server's trusted origins.
5. `api-client` with TanStack Query. Tabs match the website's phone navigation.

**Tests**

- [ ] Mobile and web tokens match
- [ ] Each base component: variants, disabled state, accessibility label, large text
- [ ] API contract tests run against the real handlers
- [ ] Expired session returns to login, and logging out clears stored data
- [ ] Maestro: sign in, open each tab, sign out, on iOS and Android
- [ ] Website suite still passes

**Done when:** the same account works on the website and in the app, side by side.

### Phase 13: Expo features

**Goal:** everything needed daily. Features F52 to F54.

**Steps**

1. Dashboard, transactions, transaction form, budgets, goals and bills.
2. Camera receipt scan, type to add, and Ask Budgex.
3. Local cache and entry queue in SQLite, using the same idempotency keys as the website.
4. Import, detailed reports and workspace administration open the website at first.

**Tests**

- [ ] The same inputs give the same budget and safe-to-spend figures as on the website
- [ ] Queue survives the app being closed, and syncs once
- [ ] Camera permission refused still leaves a way to add
- [ ] Long lists stay smooth with 10,000 transactions on a mid-range Android phone
- [ ] Maestro: add offline, reconnect, and see it on the website
- [ ] VoiceOver and TalkBack checked by hand on main screens

**Done when:** someone can use only the app for a week.

### Phase 14: Native extras and release

**Goal:** store-ready. Features F55 to F57.

**Steps**

1. Biometric lock, and hidden content in the app switcher.
2. Push through Expo, using the notification system from Phase 9.
3. Widgets for safe to spend and quick add. They respect privacy mode.
4. Deep links from notifications and widgets.
5. Store listings, privacy details, screenshots, and account deletion inside the app.
6. Builds through EAS, test releases, then staged rollout.

**Tests**

- [ ] Lock appears after the timeout, and cannot be passed through a deep link
- [ ] Tapping a notification opens the right screen, whether the app was closed or open
- [ ] Devices that no longer accept push are removed
- [ ] Widget shows correct data, signed-out and hidden states
- [ ] Upgrading from the previous build keeps the session and queue
- [ ] Full Maestro suite on release builds for both platforms

**Done when:** both apps are approved and live.

---

## 11. Risks

| Risk | Response |
|---|---|
| UI SDK is in beta and may change | Exact version, one import folder, browser tests over every component used. shadcn offers other bases, but switching means reinstalling the components and fixing usages |
| Web and mobile drift apart, since components cannot be shared | Token test, matching names, shared maths, side-by-side screenshots |
| Scope is large | Every phase leaves a working app. The first launch is F01 to F24 and F26 with AI off, as stated in section 4. Reports, AI, sharing, offline and Expo come after and can be cut or delayed without touching the core |
| Home screen widgets need native code on both platforms | Treat them as a separate piece of work with their own review, not a final checklist item. Ship without them if they slip |
| A data leak between users | Isolation suite from Phase 2, added to in every phase |
| Wrong numbers damage trust | Integers, derived balances, property tests, visible calculations |
| AI errors or rising cost | Confirm step, checked numbers, limits, off switch |
| Financial text goes to a third party | Off by default, clear explanation, least data possible |
| Prisma 7 gets old | Prisma stays inside services, so a later move to 8 is contained |

---

## 12. What is needed from Tejas

**To approve or change**

1. The feature list. Strike out anything unwanted.
2. ~~Keeping existing user data.~~ Decided: old data is not migrated. The migration work is removed from the plan.
3. Hosting on Vercel with managed Postgres. Current setup: Aiven PostgreSQL, new `budgex` database created.
4. INR as the default currency, as in the current app.

**Decided already:** no old data migration; the new Aiven PostgreSQL `budgex` database is used, and the old `OLD_DATABASE_URL` database is only kept read-only until launch plus 30 days.

**To provide, and when**

| Needed | Phase |
|---|---|
| Access to `ui.shadcn.com` in the build environment, or running the init command on your own computer | 0 |
| Hosting and database accounts | 2 for email testing, 11 for launch |
| Email sending service key | 2 |
| Google sign-in credentials (optional) | 2 |
| Private file storage | 6 |
| `DEEPSEEK_API_KEY`, as an environment variable and never in chat or git | 8 |
| Apple Developer and Google Play accounts, which are paid | 14 |

---

## 13. Sources

Checked on 27 December 2026.

- [UI SDK repository](https://github.com/vercel-labs/ui): supported frameworks, beta status, testing guide
- [shadcn/ui repository](https://github.com/shadcn-ui/ui): CLI options, UI SDK base, theme values
- [DeepSeek models and pricing](https://api-docs.deepseek.com/quick_start/pricing/)
- [Better Auth with Expo](https://better-auth.com/docs/integrations/expo)
- [Prisma 8 upgrade guide for PostgreSQL](https://www.prisma.io/docs/guides/upgrade-prisma-orm/postgresql)
- [Expo SDK 58 changelog](https://expo.dev/changelog/sdk-58)
- [Vercel cron limits](https://vercel.com/docs/cron-jobs/usage-and-pricing)
- npm registry, for versions and supported version ranges
