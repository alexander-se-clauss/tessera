import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { afterEach, expect, it } from 'vitest'
import { findProblems, readImports } from '../importRules.ts'

let project: string | null = null

afterEach(() => {
  if (project) rmSync(project, { recursive: true })
  project = null
})

const MODEL = 'src/features/editor/model'

/** The problems of a project with these files and the import settings of the frontend. */
function check(files: Record<string, string>) {
  project = mkdtempSync(path.join(tmpdir(), 'import-rules-'))
  const compilerOptions = {
    target: 'es2023', module: 'esnext', moduleResolution: 'bundler', verbatimModuleSyntax: true, jsx: 'react-jsx', noEmit: true,
    allowImportingTsExtensions: true, types: [], paths: { '@editor/*': ['./src/features/editor/*'] },
  }
  const all = { ...files, 'tsconfig.json': JSON.stringify({ compilerOptions, include: ['src'] }) }
  for (const [name, content] of Object.entries(all)) {
    const file = path.join(project, name)
    mkdirSync(path.dirname(file), { recursive: true })
    writeFileSync(file, content)
  }
  return findProblems(readImports(path.join(project, 'tsconfig.json')))
}

const cycle = (...names: string[]) => `Runtime import cycle:\n  ${names.join('\n  -> ')}`
const loadsUi = (...names: string[]) => `The editor model must not load UI code:\n  ${names.join('\n  -> ')}`

it('accepts modules that import each other in one direction', () => {
  expect(check({
    'src/a.ts': "import { b } from './b'\nimport { c } from './c'\nexport const a = b + c",
    'src/b.ts': "import { c } from './c'\nexport const b = c",
    'src/c.ts': 'export const c = 1',
  })).toEqual([])
})

it('shows the way around a cycle once', () => {
  expect(check({
    'src/a.ts': "import { b } from './b'\nexport const a = () => b",
    'src/b.ts': "import { c } from './c'\nexport const b = () => c",
    'src/c.ts': "import { a } from './a'\nexport const c = () => a",
    'src/main.ts': "import { a } from './a'\na()",
  })).toEqual([cycle('src/a.ts', 'src/b.ts', 'src/c.ts', 'src/a.ts')])
})

it('follows re-exports, aliases and dynamic imports', () => {
  expect(check({
    'src/features/editor/a.ts': "import { c } from '@editor/index'\nexport const a = () => c",
    'src/features/editor/index.ts': "export * from './b'",
    'src/features/editor/b.ts': "export const c = () => import('./a')",
  })).toEqual([cycle('src/features/editor/a.ts', 'src/features/editor/index.ts', 'src/features/editor/b.ts', 'src/features/editor/a.ts')])
})

it('ignores type-only imports and exports', () => {
  expect(check({
    [`${MODEL}/a.ts`]: "import type { B } from './b'\nexport type { Props } from '../components/Panel'\nexport type A = B",
    [`${MODEL}/b.ts`]: "import type { A } from './a'\nimport type { ReactNode } from 'react'\nexport type B = A | ReactNode",
    'src/features/editor/components/Panel.tsx': "import { useState } from 'react'\nexport type Props = object\nexport const Panel = useState",
  })).toEqual([])
})

it('counts an import with inline types, because it still loads the module', () => {
  expect(check({
    'src/a.ts': "import { type B } from './b'\nexport type A = B",
    'src/b.ts': "import { type A } from './a'\nexport type B = A",
  })).toEqual([cycle('src/a.ts', 'src/b.ts', 'src/a.ts')])
})

it.each([
  ['a component', '../components/Panel', 'src/features/editor/components/Panel.tsx'],
  ['a hook', '../hooks/usePanel', 'src/features/editor/hooks/usePanel.ts'],
  ['a component in another directory', '../npcs/NpcLayer', 'src/features/editor/npcs/NpcLayer.tsx'],
])('rejects %s in the model', (_, specifier, file) => {
  expect(check({
    [`${MODEL}/a.ts`]: `import { x } from '${specifier}'\nexport const a = x`,
    [file]: 'export const x = 1',
  })).toEqual([loadsUi(`${MODEL}/a.ts`, file)])
})

it.each(['react', 'react/jsx-runtime', 'react-redux', '@mui/material', '@reduxjs/toolkit/query/react'])('rejects the package %s in the model', (name) => {
  expect(check({ [`${MODEL}/a.ts`]: `import * as x from '${name}'\nexport const a = x` })).toEqual([loadsUi(`${MODEL}/a.ts`, name)])
})

it('accepts packages without UI in the model', () => {
  expect(check({ [`${MODEL}/a.ts`]: "import * as x from '@reduxjs/toolkit'\nexport const a = x" })).toEqual([])
})

it('shows the way to UI code through other modules, only for the model module that leaves the model', () => {
  const model = 'src/features/editor/sprites/model'
  expect(check({
    [`${model}/a.ts`]: "import { b } from './b'\nexport const a = b",
    [`${model}/b.ts`]: "import { c } from '../utils/c'\nexport const b = c",
    'src/features/editor/sprites/utils/c.ts': "import { Panel } from '../components/Panel'\nexport const c = Panel",
    'src/features/editor/sprites/components/Panel.tsx': 'export const Panel = 1',
  })).toEqual([loadsUi(`${model}/b.ts`, 'src/features/editor/sprites/utils/c.ts', 'src/features/editor/sprites/components/Panel.tsx')])
})

it('ignores tests, and lets UI code use the model', () => {
  expect(check({
    [`${MODEL}/a.ts`]: 'export const a = 1',
    [`${MODEL}/__tests__/a.test.ts`]: "import { Panel } from '../../components/Panel'\nPanel()",
    'src/features/editor/components/Panel.tsx': "import { a } from '../model/a'\nexport const Panel = () => a",
  })).toEqual([])
})
