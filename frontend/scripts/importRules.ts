import path from 'node:path'
import ts from 'typescript'

/** What a module loads at runtime: other modules of the project by their path, and packages by their name. */
type RuntimeImports = { modules: string[]; packages: string[] }
type ImportGraph = Map<string, RuntimeImports>

const isTest = (file: string) => file.includes('/__tests__/')
const isModel = (file: string) => /^src\/features\/editor\/(.+\/)?model\//.test(file)
const isUiModule = (file: string) => file.endsWith('.tsx') || /\/(components|hooks|pages)\//.test(file)
const isUiPackage = (name: string) => /^(react|react-dom|react-redux|react-router-dom|@mui|@emotion)(\/|$)/.test(name) || name.startsWith('@reduxjs/toolkit/query/react')

/**
 * The runtime imports of the modules that a TypeScript configuration includes, without tests. They are read from the output
 * of the compiler, which knows best what is left: with `verbatimModuleSyntax`, `import type { A }` disappears, but
 * `import { type A }` still loads the module.
 */
export function readImports(configFile: string): ImportGraph {
  const root = path.dirname(path.resolve(configFile))
  const fail = (diagnostic: ts.Diagnostic) => { throw new Error(ts.flattenDiagnosticMessageText(diagnostic.messageText, '\n')) }
  const config = ts.getParsedCommandLineOfConfigFile(configFile, {}, { ...ts.sys, onUnRecoverableConfigFileDiagnostic: fail })
  if (!config) throw new Error(`Cannot read ${configFile}.`)
  config.errors.forEach(fail)

  const nameOf = (file: string) => path.relative(root, file).split(path.sep).join('/')
  const files = new Map(config.fileNames.filter((file) => !file.endsWith('.d.ts')).map((file) => [file, nameOf(file)]))
  const graph: ImportGraph = new Map()
  for (const [file, name] of files) {
    if (isTest(name)) continue
    const { outputText } = ts.transpileModule(ts.sys.readFile(file) ?? '', { fileName: file, compilerOptions: config.options })
    const imports: RuntimeImports = { modules: [], packages: [] }
    for (const { fileName: specifier } of ts.preProcessFile(outputText, true, true).importedFiles) {
      const target = files.get(ts.resolveModuleName(specifier, file, config.options, ts.sys).resolvedModule?.resolvedFileName ?? '')
      if (target) imports.modules.push(target)
      else imports.packages.push(specifier)
    }
    graph.set(name, imports)
  }
  return graph
}

/** The shortest way from the imports of a module to a target. It does not go through modules that `isPassable` excludes. */
function findPath(graph: ImportGraph, start: string, isTarget: (name: string) => boolean, isPassable: (module: string) => boolean): string[] | null {
  const seen = new Set<string>()
  const queue = [[start]]
  for (const way of queue) {
    const { modules = [], packages = [] } = graph.get(way[way.length - 1]) ?? {}
    const target = [...modules, ...packages].find(isTarget)
    if (target) return [...way, target]
    for (const module of modules) {
      if (seen.has(module) || !isPassable(module)) continue
      seen.add(module)
      queue.push([...way, module])
    }
  }
  return null
}

const show = (way: string[]) => way.map((name, index) => `  ${index === 0 ? '' : '-> '}${name}`).join('\n')

/** A message with the import path for each broken rule. */
export function findProblems(graph: ImportGraph): string[] {
  const problems: string[] = []
  const reported = new Set<string>()
  for (const module of graph.keys()) {
    if (reported.has(module)) continue
    const cycle = findPath(graph, module, (name) => name === module, () => true)
    if (!cycle) continue
    for (const name of cycle) reported.add(name)
    problems.push(`Runtime import cycle:\n${show(cycle)}`)
  }
  for (const module of graph.keys()) {
    if (!isModel(module)) continue
    // Another model module on the way is reported itself.
    const way = findPath(graph, module, (name) => isUiPackage(name) || (graph.has(name) && isUiModule(name)), (name) => !isModel(name))
    if (way) problems.push(`The editor model must not load UI code:\n${show(way)}`)
  }
  return problems
}
