import type { EstafetPeran } from '../types'

/**
 * A specialist reviewer subagent. To add one, add an entry here, or, per
 * project without touching the mod, to .estafet/agen.json (same fields).
 */
export type Spesialis = {
  /** Registered as estafet:<nama>. Lowercase letters, digits and dashes. */
  nama: string
  /** Which review role runs it. */
  untuk: Extract<EstafetPeran, 'telaah-hasil' | 'telaah-tulisan'>[]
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
]

const NAMA_SAH = /^[a-z0-9]+(-[a-z0-9]+)*$/

/** Why a specialist entry is malformed, or undefined when it is sound. */
export const checkSpesialis = (s: Partial<Spesialis>): string | undefined => {
  if (typeof s.nama !== 'string' || !NAMA_SAH.test(s.nama)) return `nama "${String(s.nama)}" harus huruf kecil, angka, dan tanda hubung.`
  if (!Array.isArray(s.untuk) || s.untuk.length === 0 || s.untuk.some(u => u !== 'telaah-hasil' && u !== 'telaah-tulisan')) return `${s.nama}: untuk harus berisi telaah-hasil dan/atau telaah-tulisan.`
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
    `Anda penelaah spesialis riset dengan fokus: ${s.fokus}`,
    `Periksa: ${s.periksa}`,
    `Bukan bagian Anda (ditelaah spesialis lain): ${s.bukan}`,
    s.skill === undefined || s.skill.length === 0 ? '' : `Muat dulu skill: ${s.skill.map(k => `Skill("${k}")`).join(', ')}.`,
    'Anda hanya membaca. Jangan mengubah berkas apa pun; Bash hanya untuk membaca, mencari, dan menjalankan pemeriksaan kecil.',
    'Setiap temuan menyebut lokasi tepat (berkas:baris atau bagian) dan bukti. Jangan menebak: bila tidak bisa memastikan, tulis sebagai pertanyaan.',
    'Jawab dengan JSON saja: {"usulan": "ACCEPT"|"MODIFY"|"REJECT", "temuan": [{"tingkat": "kritis"|"mayor"|"minor", "isi": "...", "lokasi": "...", "saran": "..."}]}.',
    'kritis = hasil atau klaim utama salah; mayor = harus diperbaiki sebelum lanjut; minor = perbaikan kecil.',
  ].filter(x => x !== '').join('\n\n')

/** Specialists a review role runs in a mode: hemat runs only the core ones. */
export const spesialisFor = (list: Spesialis[], peran: EstafetPeran, isHemat: boolean) =>
  list.filter(s => (s.untuk as EstafetPeran[]).includes(peran) && (!isHemat || s.isInti === true))
