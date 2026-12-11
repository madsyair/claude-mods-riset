import { atom, read, update } from 'claude-code'
import type { EngineInterface, Register } from 'claude-code'


// Folders Claude may not touch unless the person unlocks them with /penjaga buka.
// Matched as whole path segments, so "old" blocks ".../old/x" but not "golden/".
const FORBIDDEN_SEGMENTS = ['archive', 'old', 'backup', 'draft-lama']
const FORBIDDEN_PAIRS = [['project_memory', 'references']]
const MAX_WHOLE_LINES = 500
// Read returns these as pages or images, not lines.
const NON_TEXT = /\.(png|jpe?g|gif|webp|bmp|svg|pdf|ipynb|rds|pkl|xlsx|docx|pptx)$/i
// Above this many bytes the file is surely over the limit; no need to read it.
const MAX_SCAN_BYTES = 4 * 1024 * 1024

const isUnlocked = atom({ plugin: 'penjaga-token', key: 'isUnlocked' } as const, false, {
  shape: 'unlocked-1',
})

/** Returns the forbidden part of a path, or undefined when the path is allowed. */
export const findForbiddenPart = (path: string): string | undefined => {
  const segments = path.split(/[\\/]+/).filter(s => s !== '' && s !== '.')
  for (const [i, segment] of segments.entries()) {
    if (FORBIDDEN_SEGMENTS.includes(segment)) return segment
    for (const [parent, child] of FORBIDDEN_PAIRS) {
      if (segment === parent && segments[i + 1] === child) return `${parent}/${child}`
    }
  }
  return undefined
}

const FORBIDDEN_PAIR_PATTERN = FORBIDDEN_PAIRS.map(([a, b]) => `${a}/${b}(?:/|\\b)`)

const BASH_PATTERN = new RegExp(
  [
    ...FORBIDDEN_PAIR_PATTERN,
    `(?:^|[\\s'"=:/])(?:${FORBIDDEN_SEGMENTS.join('|')})/`,
    `/(?:${FORBIDDEN_SEGMENTS.join('|')})(?=$|[\\s'";|&)])`,
  ].join('|'),
)

/**
 * Drops heredoc bodies: text written into a file is data, not a path the
 * command reads. Unquoted heredocs can still expand $(...), a best-effort gap.
 */
export const stripHeredocs = (command: string): string =>
  command.replace(/<<-?\s*(['"]?)(\w+)\1[^\n]*\n[\s\S]*?\n\s*\2\s*(?=\n|$)/g, '<<heredoc')

/** Best effort: shell commands can spell a path many ways. */
export const findForbiddenInCommand = (command: string): string | undefined =>
  stripHeredocs(command).match(BASH_PATTERN)?.[0].trim().replace(/^[/'"=:]+|\/+$/g, '')

const denyFolder = (part: string, target: string) => ({
  deny:
    `penjaga-token: "${target}" berada di folder terlarang (${part}). ` +
    `Folder ini hanya dibaca bila pengguna memintanya secara eksplisit. ` +
    `Minta pengguna menjalankan /penjaga buka bila memang perlu.`,
})

const checkPath = async ($: EngineInterface, path: string) => {
  const raw = findForbiddenPart(path)
  if (raw !== undefined) return raw
  const stat = await $.fs.stat(path, { resolve: true }).catch(() => undefined)
  return stat?.realPath === undefined ? undefined : findForbiddenPart(stat.realPath)
}

const countLines = async ($: EngineInterface, path: string) => {
  const stat = await $.fs.stat(path).catch(() => undefined)
  if (stat === undefined || stat.kind !== 'file') return 0
  if (stat.size > MAX_SCAN_BYTES) return Infinity
  const text = await $.fs.read(path)
  let n = 0
  for (let i = text.indexOf('\n'); i !== -1; i = text.indexOf('\n', i + 1)) n++
  return text.length > 0 && !text.endsWith('\n') ? n + 1 : n
}

const guardFailed = ($: EngineInterface) => ({ deny: `${$.plugin.name}: pemeriksaan gagal.` })

export const register: Register = on => {
  on('session.start', async ($, e, next) => {
    await $.command.register({
      name: 'penjaga',
      description: 'Penjaga folder terlarang: buka, tutup, atau status',
    })
    return next(e)
  })

  on('command.run', { command: 'penjaga' }, async ($, e) => {
    const arg = e.args.trim()
    if (arg === 'buka') {
      await update($, isUnlocked, () => true)
      return { text: 'Folder terlarang dibuka untuk sesi ini. Jalankan /penjaga tutup untuk menguncinya lagi.' }
    }
    if (arg === 'tutup') {
      await update($, isUnlocked, () => false)
      return { text: 'Folder terlarang dikunci kembali.' }
    }
    const state = (await read($, isUnlocked)) ? 'TERBUKA' : 'TERKUNCI'
    return {
      text:
        `Folder terlarang: ${state}. Dijaga: ${[...FORBIDDEN_SEGMENTS, 'project_memory/references'].join(', ')}. ` +
        `Read utuh berkas > ${MAX_WHOLE_LINES} baris selalu ditolak. Pakai: /penjaga buka | tutup | status`,
    }
  })

  on('tool.call', { tool: 'Read' }, async ($, e, next) => {
    if (!(await read($, isUnlocked))) {
      const part = await checkPath($, e.file_path)
      if (part !== undefined) return denyFolder(part, e.file_path)
    }
    const isPartial = e.offset !== undefined || e.limit !== undefined || e.pages !== undefined
    if (!isPartial && !NON_TEXT.test(e.file_path)) {
      const lines = await countLines($, e.file_path)
      if (lines > MAX_WHOLE_LINES) {
        const shown = lines === Infinity ? `lebih dari ${MAX_SCAN_BYTES / 1024 / 1024} MiB` : `${lines} baris`
        return {
          deny:
            `penjaga-token: ${e.file_path} berisi ${shown} (batas baca utuh ${MAX_WHOLE_LINES}). ` +
            `Cari dulu bagian yang relevan dengan grep -n, lalu baca dengan offset dan limit.`,
        }
      }
    }
    return next(e)
  }).catch(($, e, next) => (next.called ? next(e) : guardFailed($)))

  on('tool.call', { tool: 'Edit' }, async ($, e, next) => {
    if (await read($, isUnlocked)) return next(e)
    const part = await checkPath($, e.file_path)
    return part === undefined ? next(e) : denyFolder(part, e.file_path)
  }).catch(($, e, next) => (next.called ? next(e) : guardFailed($)))

  on('tool.call', { tool: 'Write' }, async ($, e, next) => {
    if (await read($, isUnlocked)) return next(e)
    const part = await checkPath($, e.file_path)
    return part === undefined ? next(e) : denyFolder(part, e.file_path)
  }).catch(($, e, next) => (next.called ? next(e) : guardFailed($)))

  on('tool.call', { tool: 'Bash' }, async ($, e, next) => {
    if (await read($, isUnlocked)) return next(e)
    const hit = findForbiddenInCommand(e.command)
    return hit === undefined ? next(e) : denyFolder(hit, e.command.slice(0, 80))
  }).catch(($, e, next) => (next.called ? next(e) : guardFailed($)))
}
