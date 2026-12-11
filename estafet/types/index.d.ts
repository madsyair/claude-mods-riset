export type EstafetPeran =
  | 'literatur'
  | 'rencana'
  | 'olahdata'
  | 'koding'
  | 'analisis'
  | 'telaah-hasil'
  | 'tulis'
  | 'telaah-tulisan'
  | 'bebas'
export type EstafetMode = 'hemat' | 'standar' | 'teliti' | 'maksimal'

/** One gate's outcome from the last harness run. */
export type EstafetHasilGerbang = { nama: string; isLolos: boolean; ringkas: string }

/** The last harness run of this session's role. */
export type EstafetGerbang = { peran: EstafetPeran; isLolos: boolean; at: number; hasil: EstafetHasilGerbang[] }

export type EstafetSesi = {
  peran: EstafetPeran
  mode: EstafetMode
  /** Shared board key: the repository root, so worktrees of one repo share a board. */
  projectKey: string
  /** The session's working folder, where .estafet/harness.json is read. */
  cwd: string
  /** peran+mode last told to the model; emptied after a compaction so the rules are sent again. */
  announced: string
  /** New messages counted at the last poll, to toast only on an increase. */
  lastUnread: number
  /** The last harness run, absent before the first. */
  gerbang?: EstafetGerbang
  /** Epoch ms of the last change a tool made; a gate run before it is stale. */
  lastChangeAt: number
  /** True while the person allows edits to harness/ and .estafet/. */
  isHarnessUnlocked: boolean
}

/** A review finding inside a verdict. */
export type EstafetTemuan = { tingkat: 'kritis' | 'mayor' | 'minor'; isi: string; lokasi?: string }

/** The input of the kirim tool. */
export type EstafetKirimInput = {
  jenis: 'serah' | 'vonis' | 'permintaan'
  ke: Exclude<EstafetPeran, 'bebas'>
  judul: string
  isi: string
  berkas?: string[]
  vonis?: { keputusan: 'ACCEPT' | 'MODIFY' | 'REJECT'; temuan: EstafetTemuan[] }
}

declare module 'claude-code' {
  interface McpToolInputs {
    mcp__estafet__kirim: EstafetKirimInput
    mcp__estafet__baca: { jumlah?: number }
    mcp__estafet__uji: {}
  }
  interface PluginState {
    estafet: { sesi: Shaped<EstafetSesi> }
  }
}
