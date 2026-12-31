import { dispatchApiRequest } from "@/server/api/dispatch"

interface RouteContext {
  params: Promise<{ path: string[] }>
}

async function handle(request: Request, context: RouteContext) {
  const { path } = await context.params
  return dispatchApiRequest(request, path)
}

export {
  handle as DELETE,
  handle as GET,
  handle as PATCH,
  handle as POST,
  handle as PUT,
}
