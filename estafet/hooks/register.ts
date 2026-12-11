import { atom, read, update } from 'claude-code'
import type { EngineInterface, Register } from 'claude-code'

import type { EstafetAlur, EstafetGerbang, EstafetMode, EstafetPeran, EstafetSesi } from '../types'
import { agentPrompt, checkSpesialis, disallowedFor, mergeSpesialis, SPESIALIS_BAWAAN, spesialisFor } from './agen'
import type { Spesialis } from './agen'
import {
  AGEN_FILE, fillCommand, formatGateRun, HARNESS_FILE, isChangingCommand, isHarnessPath, isHarnessWrite, parseHarness,
  refuseByGate, summarizeGate, tailOutput,
} from './harness'
import type { Harness } from './harness'
import {
  activeSessionsFor, addMessage, boardKey, checkVonis, formatBoard, formatInbox, formatMessage, mirrorName,
  PAPAN_KOSONG, pruneRegistry, registryKey, setRead, unreadFor,
} from './papan'
import type { Jenis, Papan, Pesan, Registri, Vonis } from './papan'
import { ALUR, describeRules, isReviewRole, MODE, PERAN, refuseWrite, SEMUA_ALUR, SEMUA_MODE, SEMUA_PERAN } from './peran'

const POLL_MS = 20_000
const TOOL_KIRIM = 'mcp__estafet__kirim' as const
const TOOL_BACA = 'mcp__estafet__baca' as const
const TOOL_UJI = 'mcp__estafet__uji' as const
/** Template files /harness init writes for each pipeline: [file in hooks/templat, path in the project]. */
const TEMPLATES: Record<EstafetAlur, [string, string][]> = {
  riset: [
    ['harness.json', HARNESS_FILE],
    ['agen.json', AGEN_FILE],
    ['cek_raw_hash.R', 'harness/cek_raw_hash.R'],
    ['cek_mcmc.R', 'harness/cek_mcmc.R'],
    ['cek_angka.R', 'harness/cek_angka.R'],
  ],
  'buku-ajar': [
    ['harness-buku.json', HARNESS_FILE],
    ['agen.json', AGEN_FILE],
  ],
}
const alurKey = (projectKey: string) => `alur:${projectKey}`

const SESI_AWAL: EstafetSesi = {
  alur: 'riset',
  peran: 'bebas', mode: 'standar', projectKey: '', cwd: '', announced: '', lastUnread: 0, lastChangeAt: 0, isHarnessUnlocked: false,
}
const sesi = atom({ plugin: 'estafet', key: 'sesi' } as const, SESI_AWAL, { shape: 'sesi-3' })

/** Specialist agent names registered this load, per review role. Rebuilt at every session.start. */
let registeredAgents: { spesialis: Spesialis; agent: string }[] = []

const isPeran = (v: string): v is EstafetPeran => (SEMUA_PERAN as readonly string[]).includes(v)
const isMode = (v: string): v is EstafetMode => (SEMUA_MODE as readonly string[]).includes(v)
const isAlur = (v: string): v is EstafetAlur => (SEMUA_ALUR as readonly string[]).includes(v)

const loadAlur = async ($: EngineInterface, projectKey: string): Promise<EstafetAlur> => {
  const stored = (await $.store.get(alurKey(projectKey))) as string | undefined
  return stored !== undefined && isAlur(stored) ? stored : 'riset'
}

const listRoles = (alur: EstafetAlur) =>
  ALUR[alur].map(p => `  ${p.padEnd(15)} ${PERAN[p].label} (mode bawaan ${PERAN[p].modeBawaan})`).join('\n')
const nowText = () => new Date().toISOString().slice(0, 16).replace('T', ' ')

// ---- shared store -------------------------------------------------------

/** Read-modify-write of a store key, retried when another session wrote first. */
const changeStore = async <V, T>($: EngineInterface, key: string, empty: V, fn: (v: V) => { value: V; out: T }) => {
  for (let attempt = 0; attempt < 6; attempt++) {
    const held = (await $.store.get(key, { isVersioned: true })) as { value?: V; version: number }
    const { value, out } = fn(held.value ?? empty)
    const { isSet } = (await $.store.set(key, value as never, { ifVersion: held.version })) as { isSet: boolean }
    if (isSet) return out
  }
  throw new Error('estafet: penyimpanan sedang ditulis sesi lain; coba lagi.')
}

const loadBoard = async ($: EngineInterface, projectKey: string) =>
  ((await $.store.get(boardKey(projectKey))) as Papan | undefined) ?? PAPAN_KOSONG

const heartbeat = async ($: EngineInterface, s: EstafetSesi) => {
  if (s.projectKey === '') return
  const id = await $.session.id()
  const now = Date.now()
  await changeStore<Registri, void>($, registryKey(s.projectKey), {}, reg => ({
    value: pruneRegistry({ ...reg, [id]: { peran: s.peran, lastSeen: now } }, now),
    out: undefined,
  }))
}

// ---- project files ------------------------------------------------------

const readJson = async ($: EngineInterface, path: string) => {
  const stat = await $.fs.stat(path).catch(() => undefined)
  return stat?.kind === 'file' ? (JSON.parse(await $.fs.read(path)) as unknown) : undefined
}

const loadHarness = async ($: EngineInterface, cwd: string): Promise<Harness> => {
  const text = await readJson($, `${cwd}/${HARNESS_FILE}`)
  return text === undefined ? {} : parseHarness(JSON.stringify(text))
}

const loadProjectSpesialis = async ($: EngineInterface, cwd: string) => {
  const raw = (await readJson($, `${cwd}/${AGEN_FILE}`).catch(() => undefined)) as { spesialis?: Partial<Spesialis>[] } | undefined
  const good: Spesialis[] = []
  const errors: string[] = []
  for (const entry of raw?.spesialis ?? []) {
    const why = checkSpesialis(entry)
    if (why === undefined) good.push(entry as Spesialis)
    else errors.push(why)
  }
  return { good, errors }
}

const registerSpesialis = async ($: EngineInterface, cwd: string) => {
  const { good, errors } = await loadProjectSpesialis($, cwd)
  const list = mergeSpesialis(SPESIALIS_BAWAAN, good)
  const out: typeof registeredAgents = []
  for (const s of list) {
    const { agent } = await $.agent.register({
      name: s.nama,
      description: `Penelaah spesialis estafet (${s.untuk.join(', ')}): ${s.fokus}`,
      prompt: agentPrompt(s),
      model: s.model,
      disallowedTools: disallowedFor(s),
    })
    out.push({ spesialis: s, agent })
  }
  registeredAgents = out
  return errors
}

const agentsFor = (peran: EstafetPeran, mode: EstafetMode) => {
  const chosen = spesialisFor(registeredAgents.map(r => r.spesialis), peran, mode === 'hemat')
  return registeredAgents.filter(r => chosen.includes(r.spesialis)).map(r => r.agent)
}

const findProjectKey = async ($: EngineInterface, cwd: string) => {
  const ran = await $.process
    .run(['git', 'rev-parse', '--path-format=absolute', '--git-common-dir'], { cwd, timeoutMs: 5000 })
    .catch(() => undefined)
  const dir = ran?.exitCode === 0 ? ran.stdout.trim() : ''
  return dir === '' ? cwd : dir.replace(/[\\/]\.git$/, '')
}

const mirrorToProject = async ($: EngineInterface, cwd: string, pesan: Pesan) => {
  const stat = await $.fs.stat(`${cwd}/project_memory`).catch(() => undefined)
  if (stat?.kind !== 'dir') return
  await $.fs.write(`${cwd}/project_memory/estafet/${mirrorName(pesan)}`, `# ${pesan.judul}\n\n${formatMessage(pesan)}\n`)
}

const showStatus = ($: EngineInterface, s: EstafetSesi, unread: number) => {
  const gate = s.gerbang === undefined || s.gerbang.peran !== s.peran ? '' : s.gerbang.isLolos && s.gerbang.at >= s.lastChangeAt ? ' · gerbang ✓' : ' · gerbang ✗'
  $.ui.status(`estafet ${s.peran}·${s.mode}${gate}${unread > 0 ? ` · ${unread} pesan baru` : ''}`)
}

// ---- hand-off -----------------------------------------------------------

type KirimInput = { jenis?: string; ke: string; judul: string; isi: string; berkas?: string[]; vonis?: Vonis }

/** Why a hand-off is refused, or undefined. */
const refuseKirim = async ($: EngineInterface, s: EstafetSesi, input: KirimInput, jenis: Jenis) => {
  if (!isPeran(input.ke) || input.ke === 'bebas') return `peran tujuan tidak dikenal: ${input.ke}. Pilih: ${SEMUA_PERAN.filter(p => p !== 'bebas').join(', ')}.`
  if (s.projectKey === '') return 'proyek belum dikenali; mulai ulang sesi.'
  if (!ALUR[s.alur].includes(input.ke)) return `peran ${input.ke} tidak ada di alur ${s.alur}. Peran alur ini: ${ALUR[s.alur].filter(p => p !== 'bebas').join(', ')}.`
  if (isReviewRole(s.peran) && jenis === 'serah') return `peran ${s.peran} mengirim jenis "vonis", bukan "serah".`
  if (jenis === 'vonis') {
    const why = checkVonis(input.vonis)
    if (why !== undefined) return why
  }
  if (jenis === 'serah') {
    const harness = await loadHarness($, s.cwd)
    return refuseByGate(harness[s.peran], s.peran, s.gerbang, s.lastChangeAt)
  }
  return undefined
}

/** Wakes an open session of the receiving role; the message is marked read before sending so it is never shown twice. */
const deliverNow = async ($: EngineInterface, s: EstafetSesi, pesan: Pesan) => {
  const self = await $.session.id()
  const reg = ((await $.store.get(registryKey(s.projectKey))) as Registri | undefined) ?? {}
  const [target] = activeSessionsFor(reg, pesan.ke, Date.now(), self)
  if (target === undefined) return false
  await changeStore($, boardKey(s.projectKey), PAPAN_KOSONG, (p: Papan) => ({ value: setRead(p, [pesan.id]), out: undefined }))
  const sent = (await $.session
    .send({ to: { sessionId: target }, text: `[estafet] Serah-terima untuk peran ${pesan.ke}:\n\n${formatMessage(pesan)}` } as never)
    .catch(() => ({ isDelivered: false }))) as { isDelivered?: boolean }
  if (sent.isDelivered === true) return true
  await changeStore($, boardKey(s.projectKey), PAPAN_KOSONG, (p: Papan) => ({ value: setRead(p, [pesan.id], false), out: undefined }))
  return false
}

const runGates = async ($: EngineInterface, s: EstafetSesi, param: Record<string, string>): Promise<EstafetGerbang | string> => {
  const harness = await loadHarness($, s.cwd)
  const gates = harness[s.peran] ?? []
  if (gates.length === 0) return `Peran ${s.peran} belum punya gerbang di ${HARNESS_FILE}. Jalankan /harness init untuk templat, atau serahkan tanpa gerbang.`
  const filled = gates.map(g => ({ g, ...fillCommand(g.perintah, param) }))
  const missing = [...new Set(filled.flatMap(f => f.missing))]
  if (missing.length > 0) return `Gerbang peran ${s.peran} butuh param: ${missing.join(', ')}. Panggil mcp__estafet__uji lagi dengan param, misalnya {"param": {${missing.map(m => `"${m}": "..."`).join(', ')}}}.`
  const hasil = []
  for (const { g, argv } of filled) {
    const ran = await $.process
      .run(argv, { cwd: s.cwd, timeoutMs: (g.timeoutDetik ?? 300) * 1000 })
      .catch((err: unknown) => ({ exitCode: -1, stdout: '', stderr: String(err) }))
    hasil.push({ nama: g.nama, isLolos: ran.exitCode === 0, ringkas: tailOutput(ran.stdout, ran.stderr) })
  }
  return { peran: s.peran, isLolos: hasil.every(h => h.isLolos), at: Date.now(), hasil }
}

const guardPath = async ($: EngineInterface, path: string) => {
  const s = await read($, sesi)
  if (!s.isHarnessUnlocked && isHarnessPath(path)) return `${path} adalah harness; model tidak boleh mengubah gerbangnya sendiri. Minta pengguna menjalankan /harness buka.`
  return refuseWrite(s.peran, path, s.alur)
}
const markChanged = ($: EngineInterface) => update($, sesi, s => ({ ...s, lastChangeAt: Date.now() }))

// ---- hooks --------------------------------------------------------------

export const register: Register = on => {
  on('session.start', async ($, e, next) => {
    const started = await next(e)
    const projectKey = await findProjectKey($, e.cwd)
    const alur = await loadAlur($, projectKey).catch(() => 'riset' as const)
    await update($, sesi, s => ({ ...s, projectKey, cwd: e.cwd, alur }))

    await $.command.register({ name: 'alur', description: `Set the project's pipeline: ${SEMUA_ALUR.join(' | ')}` })
    await $.command.register({ name: 'peran', description: "Set this session's role in the project's pipeline (/peran alone lists them)" })
    await $.command.register({ name: 'mode', description: `Set the work mode: ${SEMUA_MODE.join(' | ')}` })
    await $.command.register({ name: 'estafet', description: 'Show the hand-off board; "/estafet agen" reloads and lists reviewer subagents' })
    await $.command.register({ name: 'harness', description: 'Harness gates: init | buka | tutup | status' })
    await $.tool.register({
      name: 'kirim',
      description:
        'Hand off to another research session of this project (estafet). jenis "serah": a finished step (refused while this role\'s harness gates have not passed since the last change); ' +
        '"vonis": a review verdict, required from review roles; "permintaan": ask another role for input. An open session of the receiving role is woken at once.',
      inputSchema: {
        type: 'object',
        properties: {
          jenis: { type: 'string', enum: ['serah', 'vonis', 'permintaan'] },
          ke: { type: 'string', enum: SEMUA_PERAN.filter(p => p !== 'bebas') },
          judul: { type: 'string', description: 'One-line subject' },
          isi: { type: 'string', description: 'What was done, where the results are, what the receiver must do' },
          berkas: { type: 'array', items: { type: 'string' } },
          vonis: {
            type: 'object',
            description: 'Required when jenis is vonis',
            properties: {
              keputusan: { type: 'string', enum: ['ACCEPT', 'MODIFY', 'REJECT'] },
              temuan: {
                type: 'array',
                items: {
                  type: 'object',
                  properties: { tingkat: { type: 'string', enum: ['kritis', 'mayor', 'minor'] }, isi: { type: 'string' }, lokasi: { type: 'string' } },
                  required: ['tingkat', 'isi'],
                },
              },
            },
            required: ['keputusan', 'temuan'],
          },
        },
        required: ['jenis', 'ke', 'judul', 'isi'],
      },
    })
    await $.tool.register({
      name: 'baca',
      description: "Read the estafet hand-offs addressed to this session's role, including ones already read.",
      inputSchema: { type: 'object', properties: { jumlah: { type: 'number', description: 'How many recent messages, default 5' } } },
      isReadOnly: true,
    })
    await $.tool.register({
      name: 'uji',
      description: `Run this role's harness gates from ${HARNESS_FILE} and record the outcome. A passing run is required before a "serah" hand-off. Gates may need param values for {placeholders}, such as buku and bab.`,
      inputSchema: {
        type: 'object',
        properties: { param: { type: 'object', additionalProperties: { type: 'string' }, description: 'Values for {placeholders} in the gate commands, e.g. {"buku": "buku1", "bab": "bab03"}' } },
      },
    })
    const agentErrors = await registerSpesialis($, e.cwd).catch((err: unknown) => [String(err)])
    if (agentErrors.length > 0) $.ui.toast(`estafet: ${AGEN_FILE} bermasalah: ${agentErrors.join(' ')}`)

    $.clock.every(POLL_MS, () => {
      void (async () => {
        const s = await read($, sesi)
        if (s.peran === 'bebas' || s.projectKey === '') return showStatus($, s, 0)
        await heartbeat($, s)
        const alur = await loadAlur($, s.projectKey)
        if (alur !== s.alur) await update($, sesi, cur => ({ ...cur, alur, announced: '' }))
        const unread = unreadFor(await loadBoard($, s.projectKey), s.peran).length
        if (unread > s.lastUnread) $.ui.toast(`estafet: ${unread} serah-terima menunggu peran ${s.peran}`)
        await update($, sesi, cur => ({ ...cur, lastUnread: unread }))
        showStatus($, s, unread)
      })().catch(() => undefined)
    })
    showStatus($, await read($, sesi), 0)
    return started
  })

  // The model loses the rules in a compaction: send them again with the next prompt.
  on('session.compact', async ($, e, next) => {
    const done = await next(e)
    if (e.agentId === undefined) await update($, sesi, s => ({ ...s, announced: '' }))
    return done
  })

  on('command.run', { command: 'peran' }, async ($, e) => {
    const arg = e.args.trim()
    const { alur } = await read($, sesi)
    if (!isPeran(arg) || !ALUR[alur].includes(arg)) {
      const head = isPeran(arg) ? `Peran ${arg} bukan bagian alur ${alur}; ganti alur dengan /alur.\n` : ''
      return { text: `${head}Alur proyek: ${alur}. Pakai: /peran <nama>\n${listRoles(alur)}` }
    }
    const s = await update($, sesi, cur => ({ ...cur, peran: arg, mode: PERAN[arg].modeBawaan }))
    await heartbeat($, s).catch(() => undefined)
    showStatus($, s, 0)
    return { text: `Peran: ${arg} (${PERAN[arg].label}), mode ${s.mode}. Aturannya dikirim ke model bersama prompt berikutnya.` }
  })

  on('command.run', { command: 'alur' }, async ($, e) => {
    const arg = e.args.trim()
    const s = await read($, sesi)
    if (!isAlur(arg)) return { text: `Alur proyek: ${s.alur}. Pakai: /alur <${SEMUA_ALUR.join('|')}>\n${listRoles(s.alur)}` }
    await $.store.set(alurKey(s.projectKey), arg)
    const keep = ALUR[arg].includes(s.peran)
    const updated = await update($, sesi, cur => ({ ...cur, alur: arg, announced: '', ...(keep ? {} : { peran: 'bebas' as const, mode: 'standar' as const }) }))
    showStatus($, updated, 0)
    return {
      text: `Alur proyek: ${arg} (berlaku untuk semua sesi proyek ini).${keep ? '' : ' Peran sesi ini dilepas karena tidak ada di alur baru.'}\nPeran alur ini:\n${listRoles(arg)}\n` +
        `Jalankan /harness init untuk templat gerbang alur ini.`,
    }
  })

  on('command.run', { command: 'mode' }, async ($, e) => {
    const arg = e.args.trim()
    if (!isMode(arg)) {
      return { text: `Pakai: /mode <${SEMUA_MODE.join('|')}>\n${SEMUA_MODE.map(m => `  ${m.padEnd(9)} ${MODE[m].aturan}`).join('\n')}` }
    }
    const s = await update($, sesi, cur => ({ ...cur, mode: arg }))
    showStatus($, s, 0)
    return { text: `Mode: ${arg}. ${MODE[arg].aturan}` }
  })

  on('command.run', { command: 'estafet' }, async ($, e) => {
    const s = await read($, sesi)
    if (e.args.trim() === 'agen') {
      const errors = await registerSpesialis($, s.cwd)
      const rows = registeredAgents.map(r => `  ${r.agent.padEnd(32)} ${r.spesialis.model.padEnd(7)} ${r.spesialis.untuk.join(', ')}${r.spesialis.isInti ? ' (inti)' : ''}`)
      return { text: `Subagen penelaah (${registeredAgents.length}):\n${rows.join('\n')}${errors.length > 0 ? `\nGalat di ${AGEN_FILE}: ${errors.join(' ')}` : ''}` }
    }
    const reg = ((await $.store.get(registryKey(s.projectKey))) as Registri | undefined) ?? {}
    const now = Date.now()
    const open = Object.values(reg).filter(r => now - r.lastSeen < 90_000).map(r => r.peran)
    return {
      text: `Proyek: ${s.projectKey} (alur ${s.alur})\nPeran ${s.peran}, mode ${s.mode}. Sesi terbuka: ${open.length === 0 ? '-' : open.join(', ')}\n` +
        `${s.gerbang ? `Gerbang terakhir: ${summarizeGate(s.gerbang)}\n` : ''}${formatBoard(await loadBoard($, s.projectKey), s.peran)}`,
    }
  })

  on('command.run', { command: 'harness' }, async ($, e) => {
    const arg = e.args.trim()
    const s = await read($, sesi)
    if (arg === 'buka' || arg === 'tutup') {
      await update($, sesi, cur => ({ ...cur, isHarnessUnlocked: arg === 'buka' }))
      return { text: arg === 'buka' ? 'harness/ dan .estafet/ boleh diubah sampai /harness tutup.' : 'harness/ dan .estafet/ dikunci lagi.' }
    }
    if (arg === 'init') {
      const made: string[] = []
      for (const [from, to] of TEMPLATES[s.alur]) {
        const target = `${s.cwd}/${to}`
        if ((await $.fs.stat(target).catch(() => undefined)) !== undefined) continue
        await $.fs.write(target, await $.fs.read(`${$.plugin.root}/hooks/templat/${from}`))
        made.push(to)
      }
      return { text: made.length === 0 ? 'Semua berkas harness sudah ada; tidak ada yang ditimpa.' : `Alur ${s.alur}. Dibuat: ${made.join(', ')}. Sesuaikan perintahnya dengan proyek (perlu /harness buka untuk menyunting lewat Claude).` }
    }
    const harness = await loadHarness($, s.cwd).catch((err: unknown) => String(err))
    const gates = typeof harness === 'string' ? harness : Object.entries(harness).map(([p, g]) => `  ${p}: ${g?.map(x => x.nama).join(', ')}`).join('\n') || '  (belum ada; /harness init)'
    return { text: `Harness ${s.isHarnessUnlocked ? 'TERBUKA' : 'TERKUNCI'}.\nGerbang di ${HARNESS_FILE}:\n${gates}\nPakai: /harness init | buka | tutup | status` }
  })

  // Tell the model its rules when they change, and hand it the messages waiting for its role.
  on('prompt.submit', async ($, e, next) => {
    if (e.command !== undefined || e.isMeta === true) return next(e)
    const s = await read($, sesi)
    const extra: string[] = []
    const signature = `${s.alur}:${s.peran}:${s.mode}`
    if (signature !== s.announced && !(s.peran === 'bebas' && s.mode === 'standar')) extra.push(describeRules(s.peran, s.mode, agentsFor(s.peran, s.mode), s.alur))
    if (s.peran !== 'bebas' && s.projectKey !== '') {
      const inbox = await changeStore($, boardKey(s.projectKey), PAPAN_KOSONG, (papan: Papan) => {
        const list = unreadFor(papan, s.peran)
        return { value: setRead(papan, list.map(p => p.id)), out: list }
      })
      if (inbox.length > 0) extra.push(formatInbox(inbox))
    }
    await update($, sesi, cur => ({ ...cur, announced: signature, lastUnread: 0 }))
    showStatus($, s, 0)
    return extra.length === 0 ? next(e) : next({ ...e, context: [...(e.context ?? []), ...extra] })
  })

  // The mode's effort applies to the main conversation only; subagents keep their own.
  on('turn.step', async function* ($, e, next) {
    const effort = e.agentId === undefined ? MODE[(await read($, sesi)).mode].effort : undefined
    return yield* next(effort === undefined ? e : { ...e, effort })
  })

  on('tool.run', { tool: TOOL_KIRIM }, async ($, e) => {
    const input = e as unknown as KirimInput
    const jenis: Jenis = input.jenis === 'vonis' || input.jenis === 'permintaan' ? input.jenis : 'serah'
    const s = await read($, sesi)
    const why = await refuseKirim($, s, input, jenis)
    if (why !== undefined) return { result: `Serah-terima ditolak: ${why}` }
    const pesan = await changeStore($, boardKey(s.projectKey), PAPAN_KOSONG, (papan: Papan) => {
      const added = addMessage(papan, {
        jenis, dari: s.peran, ke: input.ke as EstafetPeran, judul: input.judul, isi: input.isi, berkas: input.berkas ?? [],
        vonis: jenis === 'vonis' ? input.vonis : undefined,
        gerbang: s.gerbang?.peran === s.peran ? summarizeGate(s.gerbang) : undefined,
        waktu: nowText(),
      })
      return { value: added.papan, out: added.pesan }
    })
    await mirrorToProject($, s.cwd, pesan).catch(() => undefined)
    const isWoken = await deliverNow($, s, pesan).catch(() => false)
    return {
      result: `Serah-terima #${pesan.id} (${jenis}) tercatat untuk peran ${pesan.ke}. ` +
        (isWoken ? 'Sesi penerima yang terbuka sudah dibangunkan.' : 'Belum ada sesi terbuka berperan itu; pesan menunggu di papan sampai sesi itu menerima prompt.'),
    }
  })

  on('tool.run', { tool: TOOL_BACA }, async ($, e) => {
    const jumlah = Number((e as unknown as { jumlah?: number }).jumlah ?? 5)
    const s = await read($, sesi)
    const mine = (await loadBoard($, s.projectKey)).pesan.filter(p => p.ke === s.peran).slice(-Math.max(1, jumlah))
    return { result: mine.length === 0 ? `Belum ada serah-terima untuk peran ${s.peran}.` : mine.map(formatMessage).join('\n\n---\n\n') }
  })

  on('tool.run', { tool: TOOL_UJI }, async ($, e) => {
    const s = await read($, sesi)
    const run = await runGates($, s, e.param ?? {}).catch((err: unknown) => `Harness gagal dibaca: ${String(err)}`)
    if (typeof run === 'string') return { result: run }
    const updated = await update($, sesi, cur => ({ ...cur, gerbang: run }))
    showStatus($, updated, 0)
    return { result: formatGateRun(run) }
  })

  on('tool.call', { tool: 'Edit' }, async ($, e, next) => {
    const why = await guardPath($, e.file_path)
    if (why !== undefined) return { deny: `estafet: ${why}` }
    const ran = await next(e)
    if (ran.deny === undefined) await markChanged($)
    return ran
  }).catch(($, e, next) => (next.called ? next(e) : { deny: 'estafet: pemeriksaan peran gagal.' }))

  on('tool.call', { tool: 'Write' }, async ($, e, next) => {
    const why = await guardPath($, e.file_path)
    if (why !== undefined) return { deny: `estafet: ${why}` }
    const ran = await next(e)
    if (ran.deny === undefined) await markChanged($)
    return ran
  }).catch(($, e, next) => (next.called ? next(e) : { deny: 'estafet: pemeriksaan peran gagal.' }))

  on('tool.call', { tool: 'NotebookEdit' }, async ($, e, next) => {
    const why = await guardPath($, e.notebook_path)
    if (why !== undefined) return { deny: `estafet: ${why}` }
    const ran = await next(e)
    if (ran.deny === undefined) await markChanged($)
    return ran
  }).catch(($, e, next) => (next.called ? next(e) : { deny: 'estafet: pemeriksaan peran gagal.' }))

  on('tool.call', { tool: 'Bash' }, async ($, e, next) => {
    const s = await read($, sesi)
    if (!s.isHarnessUnlocked && isHarnessWrite(e.command)) {
      return { deny: 'estafet: perintah ini menulis ke harness/ atau .estafet/; model tidak boleh mengubah gerbangnya sendiri. Minta pengguna menjalankan /harness buka.' }
    }
    const ran = await next(e)
    if (ran.deny === undefined && isChangingCommand(e.command)) await markChanged($)
    return ran
  }).catch(($, e, next) => (next.called ? next(e) : { deny: 'estafet: pemeriksaan harness gagal.' }))
}
