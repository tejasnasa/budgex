/**
 * Renders the contents of `.env.example` from the environment variable list.
 *
 * @param {readonly { name: string, description: string, example: string, required: boolean }[]} spec
 */
export function renderEnvExample(spec) {
  const lines = [
    "# Copy this file to .env at the repository root and fill in the values.",
    "# Generated from apps/web/server/env-spec.mjs by `pnpm env:example`.",
  ]

  for (const item of spec) {
    lines.push(
      "",
      `# ${item.description}`,
      `# ${item.required ? "Required." : "Optional."}`
    )
    lines.push(`${item.name}="${item.example}"`)
  }

  return lines.join("\n") + "\n"
}
