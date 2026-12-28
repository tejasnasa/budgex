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

export const NAV_ITEMS: NavItem[] = [
  { href: "/dashboard", label: "Dashboard", icon: RiDashboardLine },
  { href: "/transactions", label: "Transactions", icon: RiExchangeDollarLine },
  { href: "/accounts", label: "Accounts", icon: RiWallet3Line },
  { href: "/budgets", label: "Budgets", icon: RiPieChart2Line },
  { href: "/goals", label: "Goals", icon: RiFlag2Line },
  { href: "/bills", label: "Bills", icon: RiCalendarLine },
  { href: "/debts", label: "Debts", icon: RiHandCoinLine },
  { href: "/reports", label: "Reports", icon: RiBarChart2Line },
  { href: "/ask", label: "Ask", icon: RiChat3Line },
  { href: "/import", label: "Import", icon: RiFileUploadLine },
  { href: "/shared", label: "Shared", icon: RiGroupLine },
  { href: "/settings", label: "Settings", icon: RiSettings3Line },
]

export const MOBILE_BAR_PATHS = ["/dashboard", "/transactions", "/budgets"]
