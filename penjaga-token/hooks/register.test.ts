import { expect, test } from 'claude-code/testing'

import { findForbiddenInCommand, findForbiddenPart } from './register'

const BIG = 'baris\n'.repeat(600)
const SMALL = 'baris\n'.repeat(10)

const seedFiles = (on: any, files: Record<string, string>) => {
  on('fs.stat', (_: unknown, e: { path: string }) => {
    const text = files[e.path]
    return {
      value:
        text === undefined
          ? undefined
          : { kind: 'file', size: text.length, mtimeMs: 0, isLink: false, realPath: e.path },
    }
  })
  on('fs.read', (_: unknown, e: { path: string }) => ({ value: files[e.path] ?? '' }))
  on('tool.call', () => ({ result: {} }))
}

test('path segments are matched whole', () => {
  expect(findForbiddenPart('/p/project_memory/references/a.pdf')).toBe('project_memory/references')
  expect(findForbiddenPart('/p/archive/x.R')).toBe('archive')
  expect(findForbiddenPart('/p/golden/old_data.csv')).toBeUndefined()
  expect(findForbiddenPart('/p/references/ok.md')).toBeUndefined()
})

test('shell commands are checked best effort', () => {
  expect(findForbiddenInCommand('cat project_memory/references/a.txt')).toBeDefined()
  expect(findForbiddenInCommand('ls ./backup/')).toBeDefined()
  expect(findForbiddenInCommand('grep -rn foo src/old')).toBeDefined()
  expect(findForbiddenInCommand('echo old value; ls golden/')).toBeUndefined()
})

test('heredoc bodies are data, not paths', () => {
  const doc = "cat > README.md <<'EOF'\nJangan baca project_memory/references/ atau archive/.\nEOF\nls src"
  expect(findForbiddenInCommand(doc)).toBeUndefined()
  expect(findForbiddenInCommand(`${doc}; cat archive/a.R`)).toBeDefined()
  expect(findForbiddenInCommand('cat <<EOF > x\nhi\nEOF\ncat backup/x')).toBeDefined()
})

test('a read in a forbidden folder is denied, and /penjaga buka unlocks it', async ($, on) => {
  seedFiles(on, { '/p/archive/a.R': SMALL })
  on('command.register', () => ({ value: { command: 'penjaga' } }))
  on('session.start', (_, e) => ({ cwd: e.cwd }))

  const denied = await $.tool.call({ tool: 'Read', file_path: '/p/archive/a.R' })
  expect((denied as any).deny).toBeDefined()

  await $.session.start({ cwd: '/p', surface: 'terminal', isInteractive: true })
  await $.command.run({ command: 'penjaga', args: 'buka' })
  const allowed = await $.tool.call({ tool: 'Read', file_path: '/p/archive/a.R' })
  expect((allowed as any).deny).toBeUndefined()
})

test('a whole read of a long file is denied, a ranged one is not', async ($, on) => {
  seedFiles(on, { '/p/big.R': BIG, '/p/small.R': SMALL })

  expect((await $.tool.call({ tool: 'Read', file_path: '/p/big.R' }) as any).deny).toBeDefined()
  expect((await $.tool.call({ tool: 'Read', file_path: '/p/big.R', offset: 1, limit: 50 }) as any).deny).toBeUndefined()
  expect((await $.tool.call({ tool: 'Read', file_path: '/p/small.R' }) as any).deny).toBeUndefined()
})

test('Bash into a forbidden folder is denied', async ($, on) => {
  seedFiles(on, {})
  expect((await $.tool.call({ tool: 'Bash', command: 'cat project_memory/references/x.txt' }) as any).deny).toBeDefined()
  expect((await $.tool.call({ tool: 'Bash', command: 'ls R/' }) as any).deny).toBeUndefined()
})
