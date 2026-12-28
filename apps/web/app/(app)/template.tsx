export default function AppTemplate({
  children,
}: {
  children: React.ReactNode
}) {
  return (
    <div className="page-enter flex min-w-0 flex-1 flex-col gap-6">
      {children}
    </div>
  )
}
