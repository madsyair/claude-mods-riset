import type { EstafetGerbang, EstafetPeran } from '../types'

export const HARNESS_FILE = '.estafet/harness.json'
export const AGEN_FILE = '.estafet/agen.json'

export type Gerbang = { nama: string; perintah: string[]; timeoutDetik?: number }
export type Harness = Partial<Record<EstafetPeran, Gerbang[]>>

/** Parses .estafet/harness.json; keys starting with "_" are notes. Throws with a fixable message. */
export const parseHarness = (text: string): Harness => {
  const raw = JSON.parse(text) as Record<string, unknown>
  const out: Harness = {}
  for (const [peran, list] of Object.entries(raw)) {
    if (peran.startsWith('_')) continue
    if (!Array.isArray(list)) throw new Error(`${HARNESS_FILE}: "${peran}" harus berupa daftar gerbang.`)
    out[peran as EstafetPeran] = list.map((g, i) => {
      const x = g as Partial<Gerbang>
      if (typeof x.nama !== 'string' || !Array.isArray(x.perintah) || x.perintah.length === 0 || x.perintah.some(a => typeof a !== 'string')) {
        throw new Error(`${HARNESS_FILE}: gerbang ke-${i + 1} peran ${peran} butuh "nama" dan "perintah" (daftar argumen, misalnya ["Rscript", "harness/cek.R"]).`)
      }
      return { nama: x.nama, perintah: x.perintah, timeoutDetik: x.timeoutDetik }
    })
  }
  return out
}

/**
 * Fills {name} placeholders in a gate's command from the uji tool's param.
 * Returns the names it could not fill, so the caller can ask for them.
 */
export const fillCommand = (perintah: readonly string[], param: Record<string, string>): { argv: string[]; missing: string[] } => {
  const missing = new Set<string>()
  const argv = perintah.map(arg =>
    arg.replace(/\{([a-zA-Z_][\w-]*)\}/g, (whole, name: string) => {
      const value = param[name]
      if (value === undefined || value === '') {
        missing.add(name)
        return whole
      }
      return value
    }),
  )
  return { argv, missing: [...missing] }
}

/** Why the sender may not hand off yet, or undefined when its gates allow it. */
export const refuseByGate = (gates: Gerbang[] | undefined, peran: EstafetPeran, last: EstafetGerbang | undefined, lastChangeAt: number): string | undefined => {
  if (gates === undefined || gates.length === 0) return undefined
  if (last === undefined || last.peran !== peran) return `peran ${peran} punya ${gates.length} gerbang di ${HARNESS_FILE}; jalankan alat mcp__estafet__uji dulu.`
  if (!last.isLolos) return `gerbang belum lolos: ${last.hasil.filter(h => !h.isLolos).map(h => h.nama).join(', ')}. Perbaiki lalu jalankan mcp__estafet__uji lagi.`
  if (last.at < lastChangeAt) return 'ada perubahan setelah gerbang terakhir dijalankan; jalankan mcp__estafet__uji lagi.'
  return undefined
}

export const summarizeGate = (g: EstafetGerbang) =>
  `${g.isLolos ? 'LOLOS' : 'GAGAL'} (${g.hasil.map(h => `${h.nama}: ${h.isLolos ? 'ok' : 'gagal'}`).join('; ')})`

export const formatGateRun = (g: EstafetGerbang) =>
  [`Gerbang peran ${g.peran}: ${g.isLolos ? 'SEMUA LOLOS' : 'ADA YANG GAGAL'}`, ...g.hasil.map(h => `\n## ${h.isLolos ? '✓' : '✗'} ${h.nama}\n${h.ringkas}`)].join('\n')

/** Last part of a command's output, enough to see why it failed. */
export const tailOutput = (stdout: string, stderr: string, max = 1500) => {
  const text = [stdout.trim(), stderr.trim()].filter(s => s !== '').join('\n--- stderr ---\n')
  return text.length <= max ? text : `…${text.slice(-max)}`
}

const segments = (path: string) => path.split(/[\\/]+/).filter(s => s !== '' && s !== '.')
/** True when the path is harness code or config, which the model may not change. */
export const isHarnessPath = (path: string) => segments(path).some(s => s === 'harness' || s === '.estafet')

const WRITE_OP = String.raw`(?:>>?|\btee\b|\bsed\s+-i|\brm\b|\bmv\b|\bcp\b|\btruncate\b|\bchmod\b|\bln\b|\bperl\s+-p?i)`
const HARNESS_TARGET = String.raw`(?:^|[\s'"=/])(?:harness|\.estafet)/`
/**
 * Drops heredoc bodies: text written into a file is data, not a command. The
 * heredoc's own line (cat > harness/x <<EOF) stays and is still checked.
 */
export const stripHeredocs = (command: string): string =>
  command.replace(/(<<-?\s*(['"]?)(\w+)\2[^\n]*)\n[\s\S]*?\n\s*\3\s*(?=\n|$)/g, '$1')

/** Best effort: a shell command that writes into harness/ or .estafet/. */
export const isHarnessWrite = (command: string) =>
  stripHeredocs(command)
    .split(/[;&|\n]+/)
    .some(part => new RegExp(WRITE_OP).test(part) && new RegExp(HARNESS_TARGET).test(part))

/** A shell command that may change files: it makes an earlier gate run stale. */
export const isChangingCommand = (command: string) =>
  /(?:>>?|\btee\b|\bsed\s+-i|\brm\b|\bmv\b|\bcp\b|\bRscript\b|\bpython3?\b|\bquarto\b|\bjulia\b|\bmake\b|\bgit\s+(?:checkout|apply|reset|merge|pull|stash)\b)/.test(command)
