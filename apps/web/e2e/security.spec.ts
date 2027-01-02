import { expect, test } from "@playwright/test"

test("health endpoint reports database status", async ({ request }) => {
  const response = await request.get("/api/health")
  expect(response.status()).toBe(200)
  const body = (await response.json()) as { status: string; database: string }
  expect(body.status).toBe("ok")
  expect(body.database).toBe("ok")
})

test("landing page sends baseline security headers", async ({ request }) => {
  const response = await request.get("/")
  expect(response.status()).toBe(200)
  const headers = response.headers()
  expect(headers["content-security-policy"]).toContain("default-src 'self'")
  expect(headers["content-security-policy"]).toContain("frame-ancestors 'none'")
  expect(headers["x-content-type-options"]).toBe("nosniff")
  expect(headers["x-frame-options"]).toBe("DENY")
  expect(headers["referrer-policy"]).toBe("strict-origin-when-cross-origin")
  expect(headers["permissions-policy"]).toContain("camera=()")
  expect(headers["x-powered-by"]).toBeUndefined()
})

test("cross-site API mutation is rejected", async ({ request }) => {
  const response = await request.post("/api/v1/accounts", {
    headers: {
      origin: "https://evil.example",
      "sec-fetch-site": "cross-site",
    },
    data: { name: "Injected", type: "CASH", currency: "INR" },
  })
  expect(response.status()).toBe(403)
})

test("robots and sitemap are served", async ({ request }) => {
  const robots = await request.get("/robots.txt")
  expect(robots.status()).toBe(200)
  expect(await robots.text()).toContain("Sitemap:")
  const sitemap = await request.get("/sitemap.xml")
  expect(sitemap.status()).toBe(200)
  expect(await sitemap.text()).toContain("<urlset")
})
