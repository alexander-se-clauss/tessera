import path from 'node:path'
import { findProblems, readImports } from './importRules.ts'

// See "Import rules" in docs/architecture/frontend.md.
const graph = readImports(path.join(import.meta.dirname, '../tsconfig.app.json'))
const problems = findProblems(graph)
if (problems.length > 0) {
  console.error(`${problems.join('\n\n')}\n\nMove the shared code to a lower module, or use \`import type\` if only types are needed. \`import { type A }\` still loads the module.`)
  process.exitCode = 1
} else {
  console.log(`Checked the runtime imports of ${graph.size} modules.`)
}
