import { notFound } from "next/navigation"

import { KitchenSink } from "@/components/kitchen-sink"

export default function KitchenSinkPage() {
  if (process.env.NODE_ENV === "production") notFound()
  return <KitchenSink />
}
