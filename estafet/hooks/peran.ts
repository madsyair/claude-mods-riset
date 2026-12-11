import type { EstafetAlur, EstafetMode, EstafetPeran } from '../types'

export const SEMUA_PERAN: readonly EstafetPeran[] = [
  'literatur', 'rencana', 'olahdata', 'koding', 'analisis', 'telaah-hasil', 'tulis', 'telaah-tulisan',
  'perencana-buku', 'penulis', 'telaah-bab', 'gaya', 'kunci', 'penerbitan', 'bebas',
]
export const SEMUA_ALUR: readonly EstafetAlur[] = ['riset', 'buku-ajar']

/** The roles of each pipeline, in their usual order. */
export const ALUR: Record<EstafetAlur, readonly EstafetPeran[]> = {
  riset: ['literatur', 'rencana', 'olahdata', 'koding', 'analisis', 'telaah-hasil', 'tulis', 'telaah-tulisan', 'bebas'],
  'buku-ajar': ['literatur', 'perencana-buku', 'penulis', 'telaah-bab', 'gaya', 'kunci', 'penerbitan', 'bebas'],
}

/** Points a role at its file in the buku-ajar skill, when that skill is installed. */
const skillBuku = (berkas: string) =>
  `Bila skill buku-ajar terpasang, muat Skill("buku-ajar") dan ikuti berkas perannya (${berkas}), termasuk daftar periksa dan kriteria lulusnya; aturan di sini ringkasannya.`
export const SEMUA_MODE: readonly EstafetMode[] = ['hemat', 'standar', 'teliti', 'maksimal']

type InfoPeran = {
  label: string
  modeBawaan: EstafetMode
  /** Roles this one usually hands to, first is the normal next step. */
  lanjut: readonly EstafetPeran[]
  /** True: may write only reports (project_memory/, code_reviews/, reviews/). */
  isPenelaah: boolean
  aturan: string
}

export const PERAN: Record<EstafetPeran, InfoPeran> = {
  literatur: {
    label: 'Peneliti studi literatur',
    modeBawaan: 'teliti',
    lanjut: ['rencana', 'perencana-buku'],
    isPenelaah: true,
    aturan:
      'Lakukan studi literatur sebelum riset dimulai: cari dan saring sumber primer (Skill("literature-review"), Skill("research-lookup"), Skill("citation-management")), ' +
      'petakan metode yang sudah dipakai, temuan kunci beserta angkanya, data yang dipakai, dan celah riset. Setiap klaim disertai sitasi yang sudah diverifikasi (DOI/URL); ' +
      'jangan mengarang rujukan. PDF jurnal panjang diserahkan ke Gemini sesuai Skill("gemini-claude-collab"). ' +
      'Tulis ringkasan ke project_memory/literatur/ (matriks literatur, celah, usulan pertanyaan riset) dan berkas .bib, lalu serahkan ke peran perencana. ' +
      'Untuk buku ajar: setiap klaim yang akan disitasi masuk registri (referensi.json) dengan kutipan verbatim dari teks yang benar-benar dibuka. ' +
      skillBuku('agents/03-peninjau-literatur.md'),
  },
  rencana: {
    label: 'Perencana riset',
    modeBawaan: 'teliti',
    lanjut: ['olahdata', 'koding', 'analisis'],
    isPenelaah: true,
    aturan:
      'Mulai dari ringkasan studi literatur (project_memory/literatur/) bila ada; bila belum ada, minta dulu lewat mcp__estafet__kirim ke literatur. ' +
      'Rumuskan pertanyaan riset, estimand, hipotesis, data yang dipakai, model kandidat, metrik evaluasi, dan kriteria selesai. ' +
      'Pakai Skill("hypothesis-generation") dan, untuk model Bayesian, rencana prior dari Skill("bayesian-workflow"). ' +
      'Tulis spesifikasi ke project_memory/handoff_specs/ dan jangan menulis kode analisis.',
  },
  olahdata: {
    label: 'Pengolah data',
    modeBawaan: 'standar',
    lanjut: ['analisis', 'rencana'],
    isPenelaah: false,
    aturan:
      'Kerjakan EDA dan preprocessing (Skill("analisis-data") Tahap 2–4): dimensi, tipe, NA, outlier, bobot survei bila ada. ' +
      'Data mentah tidak pernah diubah; hasil olahan disimpan terpisah dengan skrip yang bisa diulang dan seed eksplisit. ' +
      'Catat setiap keputusan pembersihan beserta jumlah baris sebelum dan sesudahnya.',
  },
  koding: {
    label: 'Pemrogram',
    modeBawaan: 'standar',
    lanjut: ['analisis', 'telaah-hasil'],
    isPenelaah: false,
    aturan:
      'Tulis fungsi dan pipeline sesuai Skill("prinsip-pemrograman"): satu fungsi satu tanggung jawab, validasi input, seed eksplisit, tanpa path absolut. ' +
      'Setiap fungsi baru disertai uji minimal; jalankan ujinya sebelum menyerahkan.',
  },
  analisis: {
    label: 'Analis/pemodel',
    modeBawaan: 'teliti',
    lanjut: ['telaah-hasil', 'olahdata'],
    isPenelaah: false,
    aturan:
      'Pasang dan evaluasi model (Skill("analisis-data") Tahap 5–6; Skill("bayesian-workflow") untuk Bayesian: diagnostik R-hat/ESS/divergence, PPC, LOO). ' +
      'Untuk ML: pisahkan latih/uji sebelum preprocessing yang belajar dari data, cegah kebocoran (leakage), laporkan metrik dengan ketidakpastiannya. ' +
      'Simpan setiap angka yang akan dilaporkan ke berkas hasil yang dihasilkan kode, bukan ditulis tangan.',
  },
  'telaah-hasil': {
    label: 'Penelaah hasil riset',
    modeBawaan: 'maksimal',
    lanjut: ['tulis', 'analisis', 'rencana', 'literatur'],
    isPenelaah: true,
    aturan:
      'Telaah hasil secara independen dengan subagen penelaah spesialis (daftar di bawah). Jalankan mereka paralel lewat alat Agent, ' +
      'beri setiap subagen berkas yang ditelaah, spesifikasi dari rencana, dan hasil gerbang pengirim. Verifikasi sendiri setiap temuan kritis sebelum dipakai. ' +
      'Jangan memperbaiki kode; tulis laporan gabungan ke code_reviews/.',
  },
  tulis: {
    label: 'Penulis',
    modeBawaan: 'standar',
    lanjut: ['telaah-tulisan'],
    isPenelaah: false,
    aturan:
      'Tulis naskah dari hasil yang sudah lolos telaah. Setiap angka diambil dari berkas hasil kode, bukan diketik ulang. ' +
      'Pakai Skill("gaya-penulisan"), Skill("eyd") untuk bahasa Indonesia, dan Skill("interpretasi-literatur") bila ada literatur.',
  },
  'telaah-tulisan': {
    label: 'Penelaah tulisan',
    modeBawaan: 'teliti',
    lanjut: ['tulis', 'literatur', 'rencana'],
    isPenelaah: true,
    aturan:
      'Telaah naskah dengan subagen penelaah spesialis (daftar di bawah), paralel lewat alat Agent, masing-masing dengan naskah, berkas hasil, dan .bib. ' +
      'Verifikasi sendiri setiap temuan kritis. Jangan menyunting naskah; tulis laporan gabungan ke code_reviews/.',
  },
  'perencana-buku': {
    label: 'Perencana dan perancang buku ajar',
    modeBawaan: 'teliti',
    lanjut: ['penulis', 'literatur'],
    isPenelaah: false,
    aturan:
      'Susun brief (00-brief.md: pembaca sasaran dan tiga profil uji, capaian pembelajaran, peta satu topik satu pemilik), KEPUTUSAN-RANCANGAN.md, rancangan rinci, dan kerangka per bab. ' +
      'Setiap subbab di kerangka memuat enam unsur: pertanyaan wajar pembaca, penjelasan tanpa notasi, intuisi → rumus, angka dari kode dan tafsirnya, kapan gagal, dan uji jelaskan-ulang; latihan harus dapat dijawab pasti. ' +
      'Sebelum menyerahkan, jalankan subagen pakar buku ajar untuk telaah rancangan. Bab pertama butuh persetujuan penulis buku (pengguna) sebelum diserahkan ke penulis. Jangan menulis isi bab. ' +
      skillBuku('agents/01-perencana-naskah.md, agents/02-perancang-kerangka.md'),
  },
  penulis: {
    label: 'Penulis bab',
    modeBawaan: 'standar',
    lanjut: ['telaah-bab', 'kunci'],
    isPenelaah: false,
    aturan:
      'Tulis babXX.qmd dari kerangkanya. Setiap angka dihitung kode buku, setiap klaim bersitasi dari registri, sapaan "kita", subjudul bukan kalimat tanya, istilah asing dimiringkan dan dijelaskan pada kemunculan pertama. ' +
      'Jalankan mcp__estafet__uji dengan param buku dan bab sampai LULUS (paling banyak 6 percobaan per gerbang, lalu eskalasi). ' +
      'Saat menindaklanjuti ulasan: periksa dulu setiap temuan isi (hitung ulang, cek registri), terapkan yang benar, tulis "tidak diterapkan" beserta bukti untuk yang keliru, di bagian ## Tindak lanjut pada berkas ulasan. ' +
      'Untuk buku multidisiplin, ikuti peran penulis ahli bidang dan penulis pemadu. Jangan menjalankan render buku atau mengubah _quarto.yml dan harness/. ' +
      skillBuku('agents/04-penulis.md, atau 04a/04b untuk buku multidisiplin; 14-penyunting-soal.md untuk temuan soal'),
  },
  'telaah-bab': {
    label: 'Editor ulasan bab',
    modeBawaan: 'teliti',
    lanjut: ['gaya', 'penulis', 'perencana-buku'],
    isPenelaah: true,
    aturan:
      'Anda editor ulasan (peran 09). Jalankan subagen peninjau berkonteks bersih secara paralel; pembaca pemula independen WAJIB untuk setiap bab. ' +
      'Peninjau menulis ulasan/babXX-<peran>.md; Anda memutuskan setiap temuan di ulasan/babXX-editor.md. Paling banyak 3 putaran ulasan per bab; ' +
      'MAYOR yang bertahan, perbaikan yang membuka MAYOR baru dua kali, atau temuan yang menyentuh rancangan dieskalasi ke penulis buku (pengguna). Jangan menyunting naskah. ' +
      skillBuku('agents/09-editor.md'),
  },
  gaya: {
    label: 'Penyunting dan penerap gaya',
    modeBawaan: 'standar',
    lanjut: ['penerbitan', 'penulis'],
    isPenelaah: false,
    aturan:
      'Bab yang lolos ulasan masuk tahap gaya: jalankan subagen penyunting gaya (konteks bersih) yang menulis gaya/babXX.qmd dan ulasan/babXX-gaya.md, ' +
      'lalu Anda sebagai penerap revisi (agen yang berbeda dari penyunting) membandingkan, memeriksa bahwa makna tidak bergeser, dan menerapkannya ke babXX.qmd; istilah baru masuk glosarium. ' +
      'Gerbang: harness draf dan --tahap akhir harus LULUS. Paling banyak 2 putaran; tulis ulang yang menggeser makna dua kali dieskalasi. ' +
      skillBuku('agents/22-penyunting-gaya-buku-ajar.md (subagen) dan agents/23-penerap-revisi-gaya.md (Anda)'),
  },
  kunci: {
    label: 'Pembuat kunci jawaban',
    modeBawaan: 'standar',
    lanjut: ['penulis'],
    isPenelaah: false,
    aturan:
      'Tulis kunci-<buku>/kunci-babXX.qmd: setiap latihan punya pembahasan, Jawaban akhir, dan rubrik berjumlah 10; angka dari kode. ' +
      'Soal induk yang tidak dapat dijawab pasti dicatat di temuan-soal.md dan dikirim ke penulis dengan mcp__estafet__kirim jenis "permintaan"; jangan menyunting bab induk. ' +
      'Setelah soal diperbaiki, sesuaikan kunci, lalu minta pemeriksa kunci independen. ' +
      skillBuku('agents/13-pembuat-kunci-jawaban.md'),
  },
  penerbitan: {
    label: 'Orkestrator render dan editor penerbitan',
    modeBawaan: 'teliti',
    lanjut: ['penulis', 'gaya'],
    isPenelaah: false,
    aturan:
      'Hanya peran ini yang menjalankan render buku dan mengubah _quarto.yml: render berurutan, satu buku sekali jalan, PDF dan Word dalam satu quarto render, lalu gerbang render (mcp__estafet__uji). ' +
      'Periksa anatomi dan tipografi buku, jalankan subagen editor penerbitan untuk keputusan siap terbit; perbaikan mekanis diterapkan di sini, perbaikan substansi dikirim ke penulis. ' +
      'Paling banyak 2 putaran; keputusan produksi (ISBN, penerbit, versi terbit) diserahkan ke pengguna. ' +
      skillBuku('agents/00-orkestrator.md dan agents/24-editor-penerbitan.md'),
  },
  bebas: {
    label: 'Tanpa peran',
    modeBawaan: 'standar',
    lanjut: [],
    isPenelaah: false,
    aturan: 'Tidak ada aturan peran tambahan.',
  },
}

type InfoMode = { effort?: 'low' | 'high' | 'max'; aturan: string }

export const MODE: Record<EstafetMode, InfoMode> = {
  hemat: {
    effort: 'low',
    aturan:
      'Mode hemat: jawab ringkas, kerjakan langsung, baca berkas per rentang, delegasikan pencarian luas ke agen telusur, tanpa telaah independen.',
  },
  standar: { aturan: 'Mode standar: ikuti CLAUDE.md seperti biasa.' },
  teliti: {
    effort: 'high',
    aturan:
      'Mode teliti: jalankan uji terkait sebelum melapor; perubahan pada model, metrik, atau tafsir diperiksa agen penelaah dulu.',
  },
  maksimal: {
    effort: 'max',
    aturan:
      'Mode maksimal: tunjukkan rencana sebelum bekerja, jalankan uji penuh, verifikasi setiap angka dari keluaran kode, dan minta telaah independen penelaah sebelum melapor.',
  },
}

const ATURAN_KIRIM =
  'Sebelum menyerahkan, jalankan alat mcp__estafet__uji bila peran ini punya gerbang di .estafet/harness.json; serah-terima ditolak bila gerbang gagal atau basi. ' +
  'Pakai mcp__estafet__kirim dengan jenis "serah" untuk langkah yang selesai, "permintaan" untuk meminta masukan peran lain.'

const ATURAN_VONIS =
  'Gabungkan temuan semua subagen, buang duplikat, lalu tetapkan vonis: REJECT bila ada temuan kritis, MODIFY bila ada temuan mayor, ACCEPT bila hanya minor. ' +
  'Kirim dengan mcp__estafet__kirim jenis "vonis" beserta vonis terstruktur: ACCEPT ke peran berikutnya, MODIFY ke peran yang mengerjakan, REJECT ke rencana.'

/** The rules block the model reads when the session's role or mode changes. */
export const describeRules = (
  peran: EstafetPeran,
  mode: EstafetMode,
  spesialis: readonly string[] = [],
  alur: EstafetAlur = 'riset',
): string => {
  const info = PERAN[peran]
  const next = info.lanjut.filter(p => ALUR[alur].includes(p))
  const lanjut = next.length === 0 ? '' : ` Biasanya diserahkan ke: ${next.join(', ')}.`
  const tim =
    spesialis.length === 0
      ? ''
      : ` Subagen spesialis untuk peran ini (subagent_type): ${spesialis.join(', ')}.` +
        (mode === 'maksimal' ? ' Mode maksimal: jalankan semuanya, ditambah agen penelaah umum sebagai pemeriksa kedua.' : '') +
        ` ${ATURAN_VONIS}`
  const kirim = peran === 'bebas' ? '' : ` ${ATURAN_KIRIM}`
  return `[estafet] Alur ${alur}. Sesi ini berperan ${peran} (${info.label}). ${info.aturan}${tim}${lanjut}${kirim} ${MODE[mode].aturan}`
}

/** Review roles must answer with a verdict. */
export const isReviewRole = (peran: EstafetPeran) =>
  peran === 'telaah-hasil' || peran === 'telaah-tulisan' || peran === 'telaah-bab'

const REPORT_AREAS = ['project_memory', 'code_reviews', 'reviews', 'ulasan']
/** In a textbook, only these roles change the book's Quarto project file. */
const QUARTO_OWNERS: readonly EstafetPeran[] = ['penerbitan', 'perencana-buku', 'bebas']
const RAW_DATA = [['data', 'raw'], ['data', 'mentah'], ['data-raw']]

const segmentsOf = (path: string) => path.split(/[\\/]+/).filter(s => s !== '' && s !== '.')

/** True when the path lies in raw data, which no role may change. */
export const isRawData = (path: string): boolean => {
  const s = segmentsOf(path)
  return s.some((seg, i) => RAW_DATA.some(([a, b]) => seg === a && (b === undefined || s[i + 1] === b)))
}

/** Why this role may not write the path, or undefined when it may. */
export const refuseWrite = (peran: EstafetPeran, path: string, alur: EstafetAlur = 'riset'): string | undefined => {
  if (isRawData(path)) return `${path} adalah data mentah; tidak ada peran yang boleh mengubahnya. Simpan hasil olahan di folder lain.`
  if (alur === 'buku-ajar' && segmentsOf(path).at(-1) === '_quarto.yml' && !QUARTO_OWNERS.includes(peran)) {
    return `_quarto.yml hanya diubah peran penerbitan (atau perencana-buku saat menyiapkan proyek). Kirim permintaan ke penerbitan lewat mcp__estafet__kirim.`
  }
  if (!PERAN[peran].isPenelaah) return undefined
  if (segmentsOf(path).some(seg => REPORT_AREAS.includes(seg))) return undefined
  return `peran ${peran} hanya menulis laporan di ${REPORT_AREAS.join('/, ')}/. Serahkan perubahan ${path} ke peran lain lewat mcp__estafet__kirim, atau ganti peran dengan /peran.`
}
