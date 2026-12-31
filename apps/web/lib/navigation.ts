import {
  RiBarChart2Line,
  RiCalendarLine,
  RiChat3Line,
  RiDashboardLine,
  RiExchangeDollarLine,
  RiFileUploadLine,
  RiFlag2Line,
  RiGroupLine,
  RiHandCoinLine,
  RiPieChart2Line,
  RiSettings3Line,
  RiWallet3Line,
  type RemixiconComponentType,
} from "@remixicon/react"

export interface NavItem {
  href: string
  label: string
  icon: RemixiconComponentType
}

export interface NavGroup {
  label: string
  items: NavItem[]
}

export const NAV_GROUPS: NavGroup[] = [
  {
    label: "Book",
    items: [
      { href: "/dashboard", label: "Dashboard", icon: RiDashboardLine },
      {
        href: "/transactions",
        label: "Transactions",
        icon: RiExchangeDollarLine,
      },
      { href: "/accounts", label: "Accounts", icon: RiWallet3Line },
    ],
  },
  {
    label: "Plan",
    items: [
      { href: "/budgets", label: "Budgets", icon: RiPieChart2Line },
      { href: "/goals", label: "Goals", icon: RiFlag2Line },
      { href: "/bills", label: "Bills", icon: RiCalendarLine },
      { href: "/debts", label: "Debts", icon: RiHandCoinLine },
    ],
  },
  {
    label: "Review",
    items: [
      { href: "/reports", label: "Reports", icon: RiBarChart2Line },
      { href: "/ask", label: "Ask", icon: RiChat3Line },
    ],
  },
  {
    label: "Desk",
    items: [
      { href: "/import", label: "Import", icon: RiFileUploadLine },
      { href: "/shared", label: "Shared", icon: RiGroupLine },
      { href: "/settings", label: "Settings", icon: RiSettings3Line },
    ],
  },
]

export const NAV_ITEMS: NavItem[] = NAV_GROUPS.flatMap((group) => group.items)

export const MOBILE_BAR_PATHS = ["/dashboard", "/transactions", "/budgets"]
