import type { EstafetPeran } from '../types'

export type Keputusan = 'ACCEPT' | 'MODIFY' | 'REJECT'
export type Tingkat = 'kritis' | 'mayor' | 'minor'
export type Temuan = { tingkat: Tingkat; isi: string; lokasi?: string }
export type Vonis = { keputusan: Keputusan; temuan: Temuan[] }
/** serah: a finished step; vonis: a review's verdict; permintaan: asking another role for input. */
export type Jenis = 'serah' | 'vonis' | 'permintaan'

export type Pesan = {
  id: number
  jenis: Jenis
  dari: EstafetPeran
  ke: EstafetPeran
  judul: string
  isi: string
  berkas: string[]
  vonis?: Vonis
  /** One line on the sender's gates when it sent, if it has any. */
  gerbang?: string
  waktu: string
  isDibaca: boolean
}

export type Papan = { nextId: number; pesan: Pesan[] }
export const PAPAN_KOSONG: Papan = { nextId: 1, pesan: [] }
const MAX_PESAN = 200

export const boardKey = (projectKey: string) => `papan:${projectKey}`
export const registryKey = (projectKey: string) => `sesi:${projectKey}`

export type Registri = Record<string, { peran: EstafetPeran; lastSeen: number }>
/** A session that has not polled for this long is taken as closed. */
export const ACTIVE_MS = 90_000

export const activeSessionsFor = (reg: Registri, peran: EstafetPeran, now: number, self: string) =>
  Object.entries(reg)
    .filter(([id, r]) => id !== self && r.peran === peran && now - r.lastSeen < ACTIVE_MS)
    .sort((a, b) => b[1].lastSeen - a[1].lastSeen)
    .map(([id]) => id)

export const pruneRegistry = (reg: Registri, now: number): Registri =>
  Object.fromEntries(Object.entries(reg).filter(([, r]) => now - r.lastSeen < 24 * 3600_000))

export const addMessage = (papan: Papan, draft: Omit<Pesan, 'id' | 'isDibaca'>): { papan: Papan; pesan: Pesan } => {
  const pesan: Pesan = { ...draft, id: papan.nextId, isDibaca: false }
  return { papan: { nextId: papan.nextId + 1, pesan: [...papan.pesan, pesan].slice(-MAX_PESAN) }, pesan }
}

export const unreadFor = (papan: Papan, peran: EstafetPeran) =>
  papan.pesan.filter(p => p.ke === peran && !p.isDibaca)

export const setRead = (papan: Papan, ids: readonly number[], isDibaca = true): Papan => ({
  ...papan,
  pesan: papan.pesan.map(p => (ids.includes(p.id) ? { ...p, isDibaca } : p)),
})

const formatVonis = (v: Vonis) => {
  const rows = v.temuan.map(t => `- [${t.tingkat}] ${t.isi}${t.lokasi ? ` (${t.lokasi})` : ''}`)
  return `Vonis: ${v.keputusan}${rows.length === 0 ? '' : `\n${rows.join('\n')}`}`
}

export const formatMessage = (p: Pesan): string =>
  [
    `#${p.id} [${p.jenis}] dari ${p.dari} → ${p.ke} (${p.waktu}): ${p.judul}`,
    p.isi,
    p.vonis === undefined ? '' : formatVonis(p.vonis),
    p.gerbang === undefined ? '' : `Gerbang pengirim: ${p.gerbang}`,
    p.berkas.length === 0 ? '' : `Berkas: ${p.berkas.join(', ')}`,
  ].filter(s => s !== '').join('\n')

export const formatInbox = (list: readonly Pesan[]): string =>
  `[estafet] ${list.length} serah-terima masuk untuk peran ini:\n\n${list.map(formatMessage).join('\n\n---\n\n')}`

export const formatBoard = (papan: Papan, peran: EstafetPeran): string => {
  if (papan.pesan.length === 0) return 'Papan estafet masih kosong.'
  const rows = papan.pesan.slice(-10).map(
    p => `${p.isDibaca ? ' ' : '•'} #${p.id} ${p.jenis.padEnd(10)} ${p.dari} → ${p.ke}: ${p.judul}${p.vonis ? ` [${p.vonis.keputusan}]` : ''}`,
  )
  return `Papan estafet (10 terakhir; • belum dibaca). Pesan baru untuk ${peran}: ${unreadFor(papan, peran).length}\n${rows.join('\n')}`
}

/** Why a verdict is malformed, or undefined when it is sound. */
export const checkVonis = (v: unknown): string | undefined => {
  const x = v as Partial<Vonis> | undefined
  if (x === undefined || !['ACCEPT', 'MODIFY', 'REJECT'].includes(String(x.keputusan))) return 'vonis.keputusan harus ACCEPT, MODIFY, atau REJECT.'
  if (!Array.isArray(x.temuan)) return 'vonis.temuan harus berupa daftar (boleh kosong).'
  const bad = x.temuan.find(t => !['kritis', 'mayor', 'minor'].includes(String(t?.tingkat)) || typeof t?.isi !== 'string')
  if (bad !== undefined) return 'setiap temuan butuh tingkat (kritis/mayor/minor) dan isi.'
  if (x.keputusan === 'ACCEPT' && x.temuan.some(t => t.tingkat !== 'minor')) return 'ACCEPT tidak boleh memuat temuan kritis atau mayor.'
  return undefined
}

/** A file name for the project_memory mirror of one message. */
export const mirrorName = (p: Pesan) => `${String(p.id).padStart(3, '0')}-${p.jenis}-${p.dari}-ke-${p.ke}.md`
