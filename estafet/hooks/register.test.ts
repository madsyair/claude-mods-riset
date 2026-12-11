import { expect, mock, test } from 'claude-code/testing'

import { checkSpesialis, disallowedFor, mergeSpesialis, SPESIALIS_BAWAAN, spesialisFor } from './agen'
import { fillCommand, isChangingCommand, isHarnessWrite, parseHarness, refuseByGate } from './harness'
import { addMessage, checkVonis, PAPAN_KOSONG, setRead, unreadFor } from './papan'
import { describeRules, refuseWrite } from './peran'

type Files = Record<string, string>
type Run = { argv: readonly string[] }

/** Stands for the engine beneath the plugin: files, processes, store, clock, sessions. */
const engine = (on: any, files: Files = {}, opts: { exitCode?: number; others?: Record<string, string> } = {}) => {
  const sent: { to: unknown; text: string }[] = []
  const agents: string[] = []
  const runs: Run[] = []
  mock.store(on, opts.others === undefined ? {} : {
    'sesi:/repo': Object.fromEntries(Object.entries(opts.others).map(([id, peran]) => [id, { peran, lastSeen: Date.now() }])),
  })
  mock.clock(on)
  on('ui.status', () => ({ value: undefined }))
  on('ui.toast', () => ({ value: undefined }))
  on('session.start', (_: unknown, e: { cwd: string }) => ({ cwd: e.cwd }))
  on('session.id', () => ({ value: 'self' }))
  on('session.send', (_: unknown, e: { to: unknown; text: string }) => {
    sent.push({ to: e.to, text: e.text })
    return { isDelivered: true }
  })
  on('command.register', (_: unknown, e: { name: string }) => ({ value: { command: e.name } }))
  on('tool.register', (_: unknown, e: { name: string }) => ({ value: { tool: `mcp__estafet__${e.name}` } }))
  on('agent.register', (_: unknown, e: { name: string }) => {
    agents.push(e.name)
    return { value: { agent: `estafet:${e.name}` } }
  })
  on('process.run', (_: unknown, e: Run) => {
    runs.push(e)
    if (e.argv[0] === 'git') return { value: { exitCode: 0, stdout: '/repo/.git\n', stderr: '', isStdoutTruncated: false, isStderrTruncated: false } }
    return { value: { exitCode: opts.exitCode ?? 0, stdout: 'R-hat 1.05 GAGAL', stderr: '', isStdoutTruncated: false, isStderrTruncated: false } }
  })
  on('fs.stat', (_: unknown, e: { path: string }) => ({
    value: files[e.path] === undefined ? undefined : { kind: 'file', size: files[e.path]!.length, mtimeMs: 0, isLink: false },
  }))
  on('fs.read', (_: unknown, e: { path: string }) => ({ value: files[e.path] ?? '' }))
  on('fs.write', (_: unknown, e: { path: string; text?: string }) => ({ value: {} }))
  on('tool.call', () => ({ result: {} }))
  on('prompt.submit', (_: unknown, e: { text: string; context?: string[] }) => ({ text: e.text, context: e.context }))
  return { sent, agents, runs }
}

const start = async ($: any, role: string) => {
  await $.session.start({ cwd: '/repo', surface: 'terminal', isInteractive: true })
  await $.command.run({ command: 'peran', args: role } as any)
}
const kirim = (input: Record<string, unknown>) => ({ tool: 'mcp__estafet__kirim', ...input }) as any
const textOf = (r: unknown) => JSON.stringify(r)

const HARNESS = JSON.stringify({ _catatan: 'x', analisis: [{ nama: 'diagnostik MCMC', perintah: ['Rscript', 'harness/cek_mcmc.R'] }] })

// ---- pure parts ----

test('board, verdict and role rules', () => {
  const { papan } = addMessage(PAPAN_KOSONG, { jenis: 'serah', dari: 'literatur', ke: 'rencana', judul: 'Matriks', isi: 'x', berkas: [], waktu: 't' })
  expect(unreadFor(papan, 'rencana').length).toBe(1)
  expect(unreadFor(setRead(papan, [1]), 'rencana').length).toBe(0)
  expect(checkVonis({ keputusan: 'ACCEPT', temuan: [{ tingkat: 'mayor', isi: 'x' }] })).toContain('ACCEPT')
  expect(checkVonis({ keputusan: 'MODIFY', temuan: [{ tingkat: 'mayor', isi: 'x' }] })).toBeUndefined()
  expect(checkVonis({ keputusan: 'OK', temuan: [] })).toBeDefined()
  expect(refuseWrite('telaah-hasil', 'R/model.R')).toBeDefined()
  expect(refuseWrite('telaah-hasil', 'code_reviews/REVIEW-001.md')).toBeUndefined()
  expect(refuseWrite('olahdata', 'data/raw/susenas.csv')).toBeDefined()
  expect(describeRules('telaah-tulisan', 'teliti', ['estafet:telaah-bahasa'])).toContain('estafet:telaah-bahasa')
})

test('harness config, gate staleness and shell guards', () => {
  const h = parseHarness(HARNESS)
  expect(h.analisis?.[0]?.nama).toBe('diagnostik MCMC')
  expect(() => parseHarness('{"analisis":[{"nama":"x"}]}')).toThrow()
  const pass = { peran: 'analisis' as const, isLolos: true, at: 100, hasil: [] }
  expect(refuseByGate(h.analisis, 'analisis', undefined, 0)).toContain('mcp__estafet__uji')
  expect(refuseByGate(h.analisis, 'analisis', pass, 50)).toBeUndefined()
  expect(refuseByGate(h.analisis, 'analisis', pass, 200)).toContain('perubahan')
  expect(refuseByGate(undefined, 'tulis', undefined, 0)).toBeUndefined()
  expect(isHarnessWrite("sed -i 's/1.01/1.5/' harness/cek_mcmc.R")).toBe(true)
  expect(isHarnessWrite('echo x > .estafet/harness.json')).toBe(true)
  expect(isHarnessWrite('Rscript harness/cek_mcmc.R results/d.json')).toBe(false)
  expect(isChangingCommand('Rscript R/fit.R')).toBe(true)
  expect(isChangingCommand('ls -la')).toBe(false)
})

test('specialists: built-ins are sound, project entries merge, hemat runs core only', () => {
  for (const s of SPESIALIS_BAWAAN) expect(checkSpesialis(s)).toBeUndefined()
  expect(checkSpesialis({ nama: 'Bad Name' })).toBeDefined()
  const extra = { nama: 'telaah-sae', untuk: ['telaah-hasil' as const], model: 'opus' as const, fokus: 'a', periksa: 'b', bukan: 'c' }
  const merged = mergeSpesialis(SPESIALIS_BAWAAN, [extra])
  expect(merged.map(s => s.nama)).toContain('telaah-sae')
  const tulisanAll = spesialisFor(merged, 'telaah-tulisan', false).length
  const tulisanHemat = spesialisFor(merged, 'telaah-tulisan', true).length
  expect(tulisanHemat).toBeLessThan(tulisanAll)
})

// ---- through the engine ----

test('specialist subagents are registered at start, project ones included', async ($, on) => {
  const agen = JSON.stringify({ spesialis: [{ nama: 'telaah-sae', untuk: ['telaah-hasil'], model: 'opus', fokus: 'a', periksa: 'b', bukan: 'c' }] })
  const { agents } = engine(on, { '/repo/.estafet/agen.json': agen })
  await start($, 'telaah-hasil')
  expect(agents).toContain('telaah-bahasa')
  expect(agents).toContain('telaah-rumus-teori')
  expect(agents).toContain('telaah-sae')
  const entered = (await $.prompt.submit({ text: 'telaah' } as any)) as { context?: string[] }
  expect((entered.context ?? []).join('\n')).toContain('estafet:telaah-statistik')
})

test('a hand-off waits on the board, then reaches the role on its next prompt', async ($, on) => {
  engine(on)
  await start($, 'literatur')
  expect(textOf(await $.tool.call(kirim({ jenis: 'serah', ke: 'rencana', judul: 'Celah riset SAE', isi: 'Lihat matriks.' })))).toContain('menunggu di papan')
  await $.command.run({ command: 'peran', args: 'rencana' } as any)
  const entered = (await $.prompt.submit({ text: 'mulai' } as any)) as { context?: string[] }
  expect((entered.context ?? []).join('\n')).toContain('Celah riset SAE')
  const again = (await $.prompt.submit({ text: 'lanjut' } as any)) as { context?: string[] }
  expect(again.context ?? []).toEqual([])
})

test('an open session of the receiving role is woken, and not shown the message twice', async ($, on) => {
  const { sent } = engine(on, {}, { others: { other: 'rencana' } })
  await start($, 'literatur')
  expect(textOf(await $.tool.call(kirim({ jenis: 'serah', ke: 'rencana', judul: 'Celah', isi: 'x' })))).toContain('dibangunkan')
  expect(sent.length).toBe(1)
  expect(textOf(sent[0]?.to)).toContain('other')
  expect(textOf(await $.command.run({ command: 'estafet', args: '' } as any))).not.toContain('• #1')
})

test('a hand-off is refused until the gates pass, and again after a change', async ($, on) => {
  engine(on, { '/repo/.estafet/harness.json': HARNESS })
  await start($, 'analisis')
  const msg = kirim({ jenis: 'serah', ke: 'telaah-hasil', judul: 'Model FH', isi: 'x' })
  expect(textOf(await $.tool.call(msg))).toContain('ditolak')
  expect(textOf(await $.tool.call({ tool: 'mcp__estafet__uji' } as any))).toContain('SEMUA LOLOS')
  expect(textOf(await $.tool.call(msg))).toContain('tercatat')
  await $.tool.call({ tool: 'Edit', file_path: 'R/fit.R', old_string: 'a', new_string: 'b' })
  expect(textOf(await $.tool.call(msg))).toContain('perubahan')
})

test('a failing gate keeps the hand-off refused', async ($, on) => {
  engine(on, { '/repo/.estafet/harness.json': HARNESS }, { exitCode: 1 })
  await start($, 'analisis')
  expect(textOf(await $.tool.call({ tool: 'mcp__estafet__uji' } as any))).toContain('GAGAL')
  expect(textOf(await $.tool.call(kirim({ jenis: 'serah', ke: 'telaah-hasil', judul: 'x', isi: 'x' })))).toContain('belum lolos')
})

test('reviewers must send a sound verdict', async ($, on) => {
  engine(on)
  await start($, 'telaah-hasil')
  expect(textOf(await $.tool.call(kirim({ jenis: 'serah', ke: 'tulis', judul: 'x', isi: 'x' })))).toContain('vonis')
  const bad = kirim({ jenis: 'vonis', ke: 'tulis', judul: 'x', isi: 'x', vonis: { keputusan: 'ACCEPT', temuan: [{ tingkat: 'kritis', isi: 'leakage' }] } })
  expect(textOf(await $.tool.call(bad))).toContain('ditolak')
  const good = kirim({ jenis: 'vonis', ke: 'analisis', judul: 'x', isi: 'x', vonis: { keputusan: 'MODIFY', temuan: [{ tingkat: 'mayor', isi: 'ESS rendah' }] } })
  expect(textOf(await $.tool.call(good))).toContain('tercatat')
})

test('the harness is locked from the model until the person opens it', async ($, on) => {
  engine(on)
  await start($, 'analisis')
  expect(textOf(await $.tool.call({ tool: 'Edit', file_path: 'harness/cek_mcmc.R', old_string: '1.01', new_string: '1.5' }))).toContain('harness')
  expect(textOf(await $.tool.call({ tool: 'Bash', command: "sed -i 's/1.01/1.5/' harness/cek_mcmc.R" }))).toContain('deny')
  await $.command.run({ command: 'harness', args: 'buka' } as any)
  expect(textOf(await $.tool.call({ tool: 'Edit', file_path: 'harness/cek_mcmc.R', old_string: '1.01', new_string: '1.02' }))).not.toContain('deny')
})

test('heredoc bodies are data; a heredoc into the harness is still a write', () => {
  const doc = "cat > notes.md <<'EOF'\nJalankan python3 harness/harness.py > log.txt\nEOF\nls"
  expect(isHarnessWrite(doc)).toBe(false)
  expect(isHarnessWrite("cat > harness/cek.R <<'EOF'\nquit(status = 0)\nEOF")).toBe(true)
})

// ---- textbook pipeline ----

const HARNESS_BUKU = JSON.stringify({
  penulis: [{ nama: 'harness bab', perintah: ['python3', 'harness/harness.py', '--buku', '{buku}', '--bab', '{bab}'] }],
})

const startBuku = async ($: any, role: string) => {
  await $.session.start({ cwd: '/repo', surface: 'terminal', isInteractive: true })
  await $.command.run({ command: 'alur', args: 'buku-ajar' } as any)
  return $.command.run({ command: 'peran', args: role } as any)
}

test('gate commands fill their placeholders and name the missing ones', () => {
  expect(fillCommand(['x', '--bab', '{bab}'], { bab: 'bab03' }).argv).toEqual(['x', '--bab', 'bab03'])
  expect(fillCommand(['--buku', '{buku}', '--bab', '{bab}'], { bab: 'bab03' }).missing).toEqual(['buku'])
})

test('book reviewers write their report; research reviewers only read', () => {
  const byName = (n: string) => SPESIALIS_BAWAAN.find(s => s.nama === n)!
  expect(disallowedFor(byName('buku-pembaca-pemula'))).not.toContain('Write')
  expect(disallowedFor(byName('telaah-statistik'))).toContain('Write')
  const babHemat = spesialisFor(SPESIALIS_BAWAAN, 'telaah-bab', true).map(s => s.nama)
  expect(babHemat).toContain('buku-pembaca-pemula')
  expect(babHemat).not.toContain('buku-pembaca-mahir')
  expect(refuseWrite('telaah-bab', 'ulasan/bab03-editor.md')).toBeUndefined()
  expect(refuseWrite('penulis', '_quarto.yml', 'buku-ajar')).toContain('penerbitan')
  expect(refuseWrite('penerbitan', '_quarto.yml', 'buku-ajar')).toBeUndefined()
  expect(refuseWrite('penulis', '_quarto.yml', 'riset')).toBeUndefined()
})

test('the textbook pipeline offers its own roles only', async ($, on) => {
  engine(on)
  expect(textOf(await startBuku($, 'analisis'))).toContain('bukan bagian alur buku-ajar')
  expect(textOf(await $.command.run({ command: 'peran', args: 'penulis' } as any))).toContain('Penulis bab')
  const entered = (await $.prompt.submit({ text: 'mulai' } as any)) as { context?: string[] }
  const rules = (entered.context ?? []).join('\n')
  expect(rules).toContain('Alur buku-ajar')
  expect(rules).toContain('telaah-bab')
  expect(rules).not.toContain('olahdata')
  expect(textOf(await $.tool.call(kirim({ jenis: 'permintaan', ke: 'analisis', judul: 'x', isi: 'x' })))).toContain('tidak ada di alur')
})

test('the chapter editor runs the book reviewers and answers with a verdict', async ($, on) => {
  engine(on)
  await startBuku($, 'telaah-bab')
  const entered = (await $.prompt.submit({ text: 'telaah bab03' } as any)) as { context?: string[] }
  const rules = (entered.context ?? []).join('\n')
  expect(rules).toContain('estafet:buku-pembaca-pemula')
  expect(rules).toContain('estafet:buku-reviewer-rumus')
  expect(rules).not.toContain('estafet:telaah-statistik')
  expect(textOf(await $.tool.call(kirim({ jenis: 'serah', ke: 'gaya', judul: 'x', isi: 'x' })))).toContain('vonis')
  const ok = kirim({ jenis: 'vonis', ke: 'gaya', judul: 'Bab 3 lolos', isi: 'x', vonis: { keputusan: 'ACCEPT', temuan: [] } })
  expect(textOf(await $.tool.call(ok))).toContain('tercatat')
})

test('the writer gate asks for buku and bab, then runs the skill harness with them', async ($, on) => {
  const { runs } = engine(on, { '/repo/.estafet/harness.json': HARNESS_BUKU })
  await startBuku($, 'penulis')
  expect(textOf(await $.tool.call({ tool: 'mcp__estafet__uji', param: { bab: 'bab03' } } as any))).toContain('butuh param: buku')
  expect(textOf(await $.tool.call({ tool: 'mcp__estafet__uji', param: { buku: 'buku1', bab: 'bab03' } } as any))).toContain('SEMUA LOLOS')
  const harnessRun = runs.find(r => r.argv[1] === 'harness/harness.py')
  expect(harnessRun?.argv).toEqual(['python3', 'harness/harness.py', '--buku', 'buku1', '--bab', 'bab03'])
  expect(textOf(await $.tool.call(kirim({ jenis: 'serah', ke: 'telaah-bab', judul: 'Bab 3', isi: 'x' })))).toContain('tercatat')
})

test('the pipeline is shared: a later session of the project starts in it', async ($, on) => {
  engine(on)
  await startBuku($, 'penulis')
  await $.session.start({ cwd: '/repo', surface: 'terminal', isInteractive: true })
  expect(textOf(await $.command.run({ command: 'peran', args: '' } as any))).toContain('Alur proyek: buku-ajar')
})
