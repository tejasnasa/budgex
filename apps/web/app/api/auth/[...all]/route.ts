import { getAuth } from "@/server/auth"

async function handle(request: Request) {
  return getAuth().handler(request)
}

export { handle as GET, handle as POST }
