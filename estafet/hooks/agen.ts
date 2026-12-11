import type { EstafetPeran } from '../types'

/**
 * A specialist reviewer subagent. To add one, add an entry here, or, per
 * project without touching the mod, to .estafet/agen.json (same fields).
 */
export type Spesialis = {
  /** Registered as estafet:<nama>. Lowercase letters, digits and dashes. */
  nama: string
  /** Which roles run it. */
  untuk: PeranPemanggil[]
  model: 'haiku' | 'sonnet' | 'opus'
  /** One line: what it judges. Shown to the model choosing whom to run. */
  fokus: string
  /** What it checks, step by step. */
  periksa: string
  /** What it leaves to the others, so findings do not overlap. */
  bukan: string
  /** Skills it should load first. */
  skill?: string[]
  /** Run it in every mode, even hemat. */
  isInti?: boolean
  /** Its role file in the buku-ajar skill, read when that skill is installed. */
  berkasSkill?: string
  /**
   * Where it writes its report (babXX stands for the chapter). Set: it may write
   * that report, within the calling role's write rules. Unset: it only reads.
   */
  keluaran?: string
}

/** Roles that run specialist subagents. */
export const PERAN_PEMANGGIL = ['telaah-hasil', 'telaah-tulisan', 'telaah-bab', 'perencana-buku', 'gaya', 'penerbitan'] as const
export type PeranPemanggil = (typeof PERAN_PEMANGGIL)[number]

/** Reviewers of a textbook chapter: the buku-ajar skill's roles 05–25 as subagents. */
function SPESIALIS_BUKU(): Spesialis[] {
  const bab = (
    nama: string, nomor: string, model: Spesialis['model'], fokus: string, periksa: string, bukan: string,
    extra: Partial<Spesialis> = {},
  ): Spesialis => ({
    nama, untuk: ['telaah-bab'], model, fokus, periksa, bukan,
    berkasSkill: `agents/${nomor}.md`, keluaran: `ulasan/babXX-${nama.replace(/^buku-/, '')}.md`, ...extra,
  })
  return [
    bab('buku-reviewer-isi', '05-reviewer-isi', 'opus',
      'Klaim dan angka seluruh bab: setiap angka dihitung ulang dari kode buku, setiap klaim cocok dengan kutipan verbatim di registri.',
      'hitung ulang angka di subfolder scratchpad sendiri, cocokkan setiap sitasi dengan registri klaim, tafsir angka benar dengan satuan dan ketidakpastian, status data (riil/sintetis/simulasi) disebut.',
      'bahasa, gaya, penurunan rumus.', { isInti: true }),
    bab('buku-reviewer-rumus', '06-reviewer-rumus', 'opus',
      'Rumus dan statistika matematis: penurunan, asumsi, notasi, tipografi rumus.',
      'setiap langkah penurunan sah, asumsi teorema terpenuhi, simbol didefinisikan sebelum dipakai dan konsisten antarbab, rumus sebagai bagian kalimat, periksa numerik bila mungkin.',
      'bahasa prosa, kode, pedagogi.', { isInti: true }),
    bab('buku-reviewer-bahasa', '07-reviewer-bahasa', 'sonnet',
      'Bahasa: EYD V, kalimat efektif, istilah dan padanannya menurut konteks, pola tulisan mesin.',
      'ejaan, tanda baca, kata baku, kalimat efektif, satu istilah baru per kalimat, istilah asing dimiringkan dan dijelaskan pada kemunculan pertama, padanan sesuai makna kalimat, frasa klise.',
      'kebenaran isi, rumus, kode.', { isInti: true, skill: ['eyd', 'humanizer-id'] }),
    bab('buku-reviewer-kode', '08-reviewer-kode', 'opus',
      'Kode buku: berjalan, benar, keluarannya sama dengan yang ditafsirkan teks, terbaca mahasiswa.',
      'jalankan kode bab di scratchpad sendiri, cocokkan keluaran dengan angka di teks, seed eksplisit, lebar kode dan keluaran, lampiran kode mandiri, gaya pemrograman yang layak dicontoh.',
      'bahasa, pedagogi.', { isInti: true, skill: ['prinsip-pemrograman'] }),
    bab('buku-pembaca-pemula', '10-pembaca-pemula', 'sonnet',
      'Pembaca pemula independen (WAJIB per bab): di mana mahasiswa tersandung.',
      'baca sebagai mahasiswa sasaran tanpa pengetahuan lanjut; catat istilah yang belum dijelaskan, lompatan penalaran, rumus tanpa intuisi, contoh yang tidak jelas; coba jelaskan ulang setiap subbab dengan kalimat sederhana dan tandai yang gagal. Temuan MAYOR/MINOR.',
      'menilai kebenaran teknis secara mendalam.', { isInti: true }),
    bab('buku-pembaca-menengah', '11-pembaca-menengah', 'sonnet',
      'Pembaca menengah: alur, kedalaman, dan kesinambungan antarsubbab.',
      'baca sebagai mahasiswa yang sudah menguasai prasyarat; catat bagian yang bertele-tele atau terlalu dangkal, jembatan antarbab, latihan yang tidak menguji tujuan.',
      'ejaan, kode.'),
    bab('buku-pembaca-mahir', '12-pembaca-mahir', 'sonnet',
      'Pembaca mahir: ketelitian konsep dan penyederhanaan yang menyesatkan.',
      'baca sebagai dosen atau peneliti; catat penyederhanaan yang menjadi keliru, batas analogi yang tidak disebut, kasus kegagalan metode yang terlewat.',
      'ejaan, tata letak.'),
    bab('buku-reviewer-pemodelan', '16-reviewer-pemodelan-statistik', 'opus',
      'Pemodelan statistik: spesifikasi model, prior, diagnostik, pemeriksaan model, tafsir.',
      'model sesuai data dan tujuan, prior beralasan, diagnostik MCMC dilaporkan dan dibaca benar, pemeriksaan prediktif, perbandingan model adil, tafsir parameter tepat.',
      'bahasa, gaya.', { skill: ['bayesian-workflow'] }),
    bab('buku-reviewer-ml', '17-reviewer-machine-learning', 'opus',
      'Machine learning: pembagian data, kebocoran, metrik, validasi, tafsir model.',
      'pembagian latih/uji sebelum preprocessing yang belajar dari data, validasi silang benar, metrik sesuai tujuan dengan ketidakpastian, pembanding wajar, klaim tentang model tidak berlebihan.',
      'bahasa, gaya.'),
    bab('buku-reviewer-survei', '18-reviewer-statistika-resmi', 'opus',
      'Statistika resmi dan data survei: desain sampling, bobot, estimasi varians, konsep dan definisi resmi.',
      'bobot dan desain survei dipakai, varians memperhitungkan desain, definisi indikator sesuai sumber resmi, tingkat penyajian sesuai keterwakilan sampel.',
      'bahasa, gaya.', { skill: ['analisis-data'] }),
    bab('buku-reviewer-domain', '19-reviewer-domain-terapan', 'opus',
      'Ahli domain terapan (ekonomi, kesehatan, spasial, dan lainnya sesuai buku): kebenaran substansi bidang.',
      'istilah dan konsep bidang benar, contoh dan tafsir masuk akal bagi praktisi bidang, data bidang dipakai dengan benar. Sebutkan bidang yang Anda telaah di awal laporan.',
      'statistika matematis, bahasa.'),
    bab('buku-reviewer-pedagogi', '20-reviewer-pedagogi', 'sonnet',
      'Pedagogi dan keterbacaan: tujuan pembelajaran, urutan, beban kognitif, latihan.',
      'setiap subbab dibuka pertanyaan wajar pembaca, intuisi sebelum rumus, satu konsep baru per langkah, contoh konteks Indonesia, latihan selaras tujuan dan bertingkat, rangkuman menutup tujuan.',
      'kebenaran rumus, kode.'),
    {
      nama: 'buku-pakar-buku-ajar', untuk: ['telaah-bab', 'perencana-buku', 'penerbitan'], model: 'opus',
      fokus: 'Pakar pendidikan dan penulisan buku ajar: kelayakan rancangan (T1), bab (T2), dan buku utuh (T3).',
      periksa: 'kesesuaian dengan capaian pembelajaran dan pembaca sasaran, struktur bab (pengantar menarik, subbab ringkas, rangkuman), kesiapan latihan untuk kunci jawaban, keseimbangan teori-contoh-latihan, rekomendasi kelayakan.',
      bukan: 'ejaan per kata, penurunan rumus rinci.',
      berkasSkill: 'agents/21-penelaah-pakar-buku-ajar.md', keluaran: 'ulasan/babXX-telaah.md (rancangan: ulasan/telaah-rancangan.md; buku utuh: ulasan/telaah-buku.md)', isInti: true,
    },
    bab('buku-pemeriksa-seri', '25-pemeriksa-seri', 'opus',
      'Konsistensi seri: definisi, istilah, notasi, dan rujuk silang antarbab dan antarbuku.',
      'definisi tidak bertentangan dengan bab atau buku lain, istilah dan notasi sama dengan registri seri, rujuk silang menunjuk ke tempat yang benar, jembatan istilah antarbab ada.',
      'gaya kalimat, kode.'),
    {
      nama: 'buku-penyunting-gaya', untuk: ['gaya'], model: 'sonnet',
      fokus: 'Penyunting gaya buku ajar (konteks bersih): telaah dan tulis ulang komunikatif, semi-formal, sapaan "kita".',
      periksa: 'tulis ulang bab ke gaya/babXX.qmd tanpa mengubah makna, angka, rumus, dan kode: kalimat pendek, istilah dijelaskan langsung, sitasi seperlunya, pengantar menarik, subbab ringkas, rangkuman; catat setiap perubahan bermakna di ulasan/babXX-gaya.md.',
      bukan: 'mengubah substansi, angka, atau rumus; menyunting babXX.qmd langsung.',
      berkasSkill: 'agents/22-penyunting-gaya-buku-ajar.md', keluaran: 'gaya/babXX.qmd dan ulasan/babXX-gaya.md', skill: ['eyd', 'humanizer-id'], isInti: true,
    },
    {
      nama: 'buku-editor-penerbitan', untuk: ['penerbitan'], model: 'sonnet',
      fokus: 'Editor penerbitan buku utuh: keputusan siap terbit.',
      periksa: 'anatomi buku (prakata, hak cipta, daftar isi, glosarium, indeks, daftar pustaka, riwayat hidup), tipografi dan tata letak PDF dan Word, konsistensi lintas bab, lembar gaya, daftar periksa produksi; pisahkan perbaikan mekanis dari substansi.',
      bukan: 'menilai ulang substansi bab yang sudah lolos ulasan.',
      berkasSkill: 'agents/24-editor-penerbitan.md', keluaran: 'ulasan/editor-penerbitan.md', isInti: true,
    },
  ]
}

export const SPESIALIS_BAWAAN: Spesialis[] = [
  {
    nama: 'telaah-bahasa',
    untuk: ['telaah-tulisan'],
    model: 'sonnet',
    fokus: 'Bahasa Indonesia baku: EYD V, kalimat efektif, paragraf padu, pola tulisan AI.',
    periksa: 'ejaan, tanda baca, huruf kapital, penulisan angka dan singkatan, kata baku (KBBI), kalimat efektif (hemat, cermat, logis), kepaduan paragraf, frasa klise dan pola khas tulisan AI.',
    bukan: 'struktur artikel, kebenaran isi, rumus, sitasi.',
    skill: ['eyd', 'humanizer-id'],
    isInti: true,
  },
  {
    nama: 'telaah-bahasa-akademis',
    untuk: ['telaah-tulisan'],
    model: 'sonnet',
    fokus: 'Register akademis: ketepatan istilah, hedging, nada ilmiah, bahasa Inggris akademis bila naskah berbahasa Inggris.',
    periksa: 'istilah teknis konsisten dan dengan padanan baku, klaim diberi takaran keyakinan yang sesuai bukti (hedging), tidak ada bahasa promosi atau berlebihan, konsistensi notasi dan istilah antarbagian, untuk naskah Inggris: kosakata akademis (AWL), tata bahasa, gaya jurnal.',
    bukan: 'ejaan Indonesia (telaah-bahasa), struktur (telaah-kaidah-ilmiah), kebenaran isi.',
    skill: ['academic-english', 'stop-slop'],
  },
  {
    nama: 'telaah-kaidah-ilmiah',
    untuk: ['telaah-tulisan'],
    model: 'sonnet',
    fokus: 'Kaidah penulisan ilmiah: struktur IMRaD, alur argumen, kelengkapan metode, tabel dan gambar.',
    periksa: 'setiap bagian menjalankan fungsinya (pendahuluan berujung pada celah dan tujuan, metode cukup untuk diulang, hasil tanpa tafsir berlebihan, pembahasan menjawab tujuan), keterbatasan disebut, tabel dan gambar berjudul, dirujuk di teks, dan bisa dibaca sendiri, abstrak sesuai isi.',
    bukan: 'bahasa kalimat per kalimat, kebenaran rumus, isi bidang.',
    skill: ['peer-review', 'scientific-writing'],
    isInti: true,
  },
  {
    nama: 'telaah-sitasi',
    untuk: ['telaah-tulisan'],
    model: 'sonnet',
    fokus: 'Rujukan: setiap sitasi ada, benar metadatanya, dan benar-benar mendukung klaim yang dikutip.',
    periksa: 'kunci sitasi ada di .bib, DOI atau URL bisa diverifikasi, klaim yang diatribusikan ke sumber memang ada di sumber itu, gaya sitasi konsisten, klaim penting tanpa sitasi.',
    bukan: 'bahasa, struktur, kebenaran analisis.',
    skill: ['citation-management'],
  },
  {
    nama: 'telaah-isi-bidang',
    untuk: ['telaah-tulisan', 'telaah-hasil'],
    model: 'opus',
    fokus: 'Substansi sesuai bidang ilmu: kebaruan, posisi terhadap literatur, tafsir yang masuk akal secara substantif.',
    periksa: 'pertanyaan riset relevan dengan bidangnya, klaim kebaruan sesuai literatur di project_memory/literatur/, tafsir hasil masuk akal secara substantif (bukan hanya statistik), implikasi tidak melampaui bukti, istilah bidang dipakai dengan benar.',
    bukan: 'bahasa, kode, penurunan rumus.',
    skill: ['scientific-critical-thinking', 'interpretasi-literatur'],
    isInti: true,
  },
  {
    nama: 'telaah-rumus-teori',
    untuk: ['telaah-hasil', 'telaah-tulisan'],
    model: 'opus',
    fokus: 'Kebenaran rumus dan teori: penurunan, notasi, asumsi teorema, sifat distribusi.',
    periksa: 'setiap langkah penurunan sah, asumsi yang dipakai teorema terpenuhi oleh model, notasi konsisten dan terdefinisi sebelum dipakai, rumus sesuai sumber rujukannya, bila mungkin periksa numerik (misalnya integral densitas = 1, momen sesuai rumus) dengan Rscript kecil yang tidak mengubah berkas.',
    bukan: 'bahasa, struktur naskah, gaya kode.',
    skill: ['math-article'],
    isInti: true,
  },
  {
    nama: 'telaah-kode-teori',
    untuk: ['telaah-hasil'],
    model: 'opus',
    fokus: 'Kode benar dan sesuai teori: implementasi sama dengan model dan rumus yang dirancang.',
    periksa: 'kode mengimplementasikan model persis seperti spesifikasi dan rumusnya (likelihood, prior, parameterisasi, transformasi, indeks), kasus tepi, perhitungan dalam skala log, uji yang menguji hal yang benar, prinsip pemrograman (nama, satu tanggung jawab, validasi input, tanpa path absolut).',
    bukan: 'penurunan rumus itu sendiri (telaah-rumus-teori), tafsir hasil.',
    skill: ['prinsip-pemrograman', 'bayesian-workflow'],
    isInti: true,
  },
  {
    nama: 'telaah-statistik',
    untuk: ['telaah-hasil'],
    model: 'opus',
    fokus: 'Validitas inferensi: estimand, desain, kebocoran data, diagnostik, metrik, ketidakpastian.',
    periksa: 'estimand sama dengan rencana, pembagian latih/uji dan validasi silang tanpa kebocoran, asumsi model dicek, diagnostik MCMC (R-hat, ESS, divergensi) atau konvergensi optimisasi, posterior/prediktif dicek, metrik sesuai tujuan dan dilaporkan dengan ketidakpastian, perbandingan model adil, bobot survei dipakai bila perlu.',
    bukan: 'gaya kode, bahasa.',
    skill: ['analisis-data', 'bayesian-workflow'],
    isInti: true,
  },
  {
    nama: 'telaah-reprodusibilitas',
    untuk: ['telaah-hasil'],
    model: 'sonnet',
    fokus: 'Hasil bisa diulang: seed, versi paket, path, urutan skrip, angka hasil sama saat dijalankan ulang.',
    periksa: 'seed eksplisit, tidak ada path absolut, urutan menjalankan skrip jelas, versi paket tercatat (renv.lock, sessionInfo, requirements), jalankan ulang skrip utama bila murah dan bandingkan angka dengan berkas hasil.',
    bukan: 'kebenaran model, bahasa.',
    skill: ['prinsip-pemrograman'],
  },
  ...SPESIALIS_BUKU(),
]

const NAMA_SAH = /^[a-z0-9]+(-[a-z0-9]+)*$/

/** Why a specialist entry is malformed, or undefined when it is sound. */
export const checkSpesialis = (s: Partial<Spesialis>): string | undefined => {
  if (typeof s.nama !== 'string' || !NAMA_SAH.test(s.nama)) return `nama "${String(s.nama)}" harus huruf kecil, angka, dan tanda hubung.`
  if (!Array.isArray(s.untuk) || s.untuk.length === 0 || s.untuk.some(u => !(PERAN_PEMANGGIL as readonly string[]).includes(u))) {
    return `${s.nama}: untuk harus berisi satu atau lebih dari ${PERAN_PEMANGGIL.join(', ')}.`
  }
  if (!['haiku', 'sonnet', 'opus'].includes(String(s.model))) return `${s.nama}: model harus haiku, sonnet, atau opus.`
  for (const f of ['fokus', 'periksa', 'bukan'] as const) if (typeof s[f] !== 'string' || s[f] === '') return `${s.nama}: ${f} wajib diisi.`
  return undefined
}

/** Project entries replace built-ins of the same name and add the rest. */
export const mergeSpesialis = (bawaan: Spesialis[], proyek: Spesialis[]): Spesialis[] => {
  const names = new Set(proyek.map(s => s.nama))
  return [...bawaan.filter(s => !names.has(s.nama)), ...proyek]
}

export const agentPrompt = (s: Spesialis): string =>
  [
    `Anda penelaah spesialis dengan fokus: ${s.fokus}`,
    s.berkasSkill === undefined
      ? ''
      : `Bila skill buku-ajar terpasang, muat Skill("buku-ajar") dan ikuti berkas peran ${s.berkasSkill} di folder skill itu (langkah, daftar periksa, format laporan); instruksi di bawah adalah ringkasannya bila skill tidak ada.`,
    `Periksa: ${s.periksa}`,
    `Bukan bagian Anda (ditelaah spesialis lain): ${s.bukan}`,
    s.skill === undefined || s.skill.length === 0 ? '' : `Muat dulu skill: ${s.skill.map(k => `Skill("${k}")`).join(', ')}.`,
    s.keluaran === undefined
      ? 'Anda hanya membaca. Jangan mengubah berkas apa pun; Bash hanya untuk membaca, mencari, dan menjalankan pemeriksaan kecil.'
      : `Tulis hasil Anda ke ${s.keluaran} (ganti babXX dengan bab yang ditelaah) dan jangan mengubah berkas lain; Bash hanya untuk membaca, mencari, dan menjalankan pemeriksaan kecil di scratchpad.`,
    'Setiap temuan menyebut lokasi tepat (berkas:baris atau bagian) dan bukti. Jangan menebak: bila tidak bisa memastikan, tulis sebagai pertanyaan.',
    'Jawab dengan JSON saja: {"usulan": "ACCEPT"|"MODIFY"|"REJECT", "temuan": [{"tingkat": "kritis"|"mayor"|"minor", "isi": "...", "lokasi": "...", "saran": "..."}]}.',
    'kritis = hasil atau klaim utama salah; mayor = harus diperbaiki sebelum lanjut; minor = perbaikan kecil.',
  ].filter(x => x !== '').join('\n\n')

/** Specialists a review role runs in a mode: hemat runs only the core ones. */
export const spesialisFor = (list: Spesialis[], peran: EstafetPeran, isHemat: boolean) =>
  list.filter(s => (s.untuk as readonly EstafetPeran[]).includes(peran) && (!isHemat || s.isInti === true))

/** Tools a specialist may not use: every one keeps off kirim; a reader keeps off writes too. */
export const disallowedFor = (s: Spesialis): string[] =>
  s.keluaran === undefined ? ['Edit', 'Write', 'NotebookEdit', 'mcp__estafet__kirim'] : ['NotebookEdit', 'mcp__estafet__kirim']
