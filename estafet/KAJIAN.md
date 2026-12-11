# Kajian optimalisasi mod estafet: orkestrator, loop, dan harness

Tanggal: 11 Desember 2026. Dasar kajian: deklarasi API mod Claude Code 2.1.335 dan kode estafet v0.1.0.

## 1. Jawaban singkat

Ya, ketiganya bisa diterapkan di dalam mod. API mod menyediakan semua bahan yang dibutuhkan:

| Kebutuhan | API yang tersedia | Status di estafet v0.1.0 |
|---|---|---|
| Membangunkan sesi lain | `$.session.send({ to: { sessionId } })` mengirim pesan antarsesi dan memulai giliran di sesi penerima | Belum dipakai. Penerima baru membaca pesan saat pengguna mengetik |
| Agen per peran | `$.agent.register(spec)` mendefinisikan tipe agen `estafet:<nama>` (prompt, model, alat); `$.agent.spawn` menjalankannya di latar | Belum ada |
| Loop otomatis | `turn.complete` (giliran selesai) + `$.prompt.submit` (antre prompt baru) | Belum ada |
| Harness deterministik | `$.process.run(argv)` menjalankan `Rscript`, `pytest`, `quarto render`, dan sebagainya tanpa lewat model | Belum ada |
| Gerbang (gate) yang mengikat | Hook `tool.run` pada alat `kirim` bisa menolak serah-terima bila gerbang belum lolos | Serah-terima selalu diterima |
| Anggaran | `$.session.usage()` membaca pemakaian token | Belum ada |

## 2. Celah pada versi sekarang

1. **Penerima tidak bangun.** Pesan hanya disisipkan saat pengguna mengetik di sesi penerima, jadi alurnya macet bila tidak ada orang di depan layar.
2. **Serah-terima berupa teks bebas.** Tidak ada status gerbang, vonis telaah (ACCEPT/REJECT/MODIFY), atau daftar artefak yang bisa diperiksa mesin. Orkestrator tidak bisa mengambil keputusan dari teks bebas.
3. **Tidak ada gerbang mutu.** Sesi analisis bisa menyerahkan model dengan R-hat 1,2 ke telaah tanpa ditahan. Mutu sepenuhnya bergantung pada kepatuhan model terhadap aturan peran.
4. **Tidak ada batas iterasi.** Pantulan analisis ⇄ telaah-hasil bisa berulang tanpa akhir.
5. **Aturan hilang setelah kompaksi.** Aturan peran hanya dikirim saat berubah. Setelah `/compact`, model bisa lupa perannya.
6. **Mode hanya mengatur effort percakapan utama.** Subagen tidak ikut, dan pilihan model per peran belum ada.

## 3. Rancangan: tiga lapis

```
                    ┌──────────────── ORKESTRATOR (1 sesi) ────────────────┐
                    │ mesin status tahap · registri sesi · anggaran · eskalasi │
                    └───┬───────────┬───────────┬───────────┬──────────────┘
          session.send /│ agent.spawn
                        ▼           ▼           ▼           ▼
                  literatur → rencana → olahdata/koding → analisis ⇄ telaah-hasil → tulis ⇄ telaah-tulisan
                        │           │           │           │                        │
                  [loop dalam: kerjakan → harness → perbaiki, maks N]   [loop luar: vonis telaah, maks R putaran]
```

### Lapis 1 — Harness (gerbang deterministik)

Gerbang ditulis per proyek di `.estafet/harness.json`, bukan di kode mod, karena perintahnya berbeda antarproyek R, Python, dan Quarto:

```json
{
  "olahdata":  [{ "nama": "data mentah utuh", "perintah": ["Rscript", "harness/cek_raw_hash.R"] },
                { "nama": "ringkasan data",   "perintah": ["Rscript", "harness/cek_data.R"] }],
  "koding":    [{ "nama": "uji unit",          "perintah": ["Rscript", "-e", "testthat::test_local()"] }],
  "analisis":  [{ "nama": "diagnostik MCMC",   "perintah": ["Rscript", "harness/cek_mcmc.R"],
                  "catatan": "gagal bila R-hat > 1.01, ESS bulk < 400, atau ada divergensi" },
                { "nama": "kebocoran data",    "perintah": ["Rscript", "harness/cek_leakage.R"] }],
  "tulis":     [{ "nama": "render",            "perintah": ["quarto", "render", "naskah.qmd"] },
                { "nama": "angka dari kode",   "perintah": ["Rscript", "harness/cek_angka.R"] }],
  "literatur": [{ "nama": "sitasi valid",      "perintah": ["Rscript", "harness/cek_bib.R"] }]
}
```

Cara kerja di mod:

- Alat baru `uji_gerbang` menjalankan semua gerbang peran lewat `$.process.run` dan menyimpan hasilnya (lolos/gagal, ringkasan keluaran, waktu, hash berkas) di papan.
- `kirim` ditolak bila gerbang peran pengirim belum lolos sejak berkas terakhir berubah. Gerbang ini mengikat, karena keputusannya diambil kode mod, bukan model.
- Gerbang "angka dari kode" mencocokkan setiap angka di `.qmd` dengan berkas hasil (`results/*.json`). Gerbang ini mencegah kesalahan paling mahal di naskah riset, yaitu angka yang diketik ulang dan meleset.

### Lapis 2 — Loop

**Loop dalam (per peran):** kerjakan → `uji_gerbang` → perbaiki. Saat sebuah giliran selesai (`turn.complete`) dan gerbang gagal, mod mengantre prompt "Gerbang X gagal: <keluaran>. Perbaiki." lewat `$.prompt.submit`. Loop berhenti bila:

- gerbang lolos, atau
- sudah N iterasi (bawaan: hemat 2, standar 3, teliti 5, maksimal 8), atau
- tidak ada kemajuan: jumlah gerbang gagal tidak turun dua iterasi berturut-turut, atau
- anggaran token tahap habis.

Bila berhenti tanpa lolos, mod mengeskalasi ke pengguna (toast + baris status), bukan terus mencoba.

**Loop luar (antarperan):** analisis ⇄ telaah-hasil dan tulis ⇄ telaah-tulisan. Vonis telaah wajib terstruktur:

```ts
type Vonis = { keputusan: 'ACCEPT' | 'MODIFY' | 'REJECT'; temuan: { tingkat: 'kritis' | 'mayor' | 'minor'; isi: string; berkas?: string }[] }
```

ACCEPT memajukan tahap. MODIFY mengembalikan pekerjaan ke pengirim dengan daftar temuan. REJECT mengembalikannya ke rencana. Setelah R putaran (bawaan 3), keputusan diserahkan ke pengguna.

### Lapis 3 — Orkestrator

Sesi dengan `/peran orkestrator` (satu per proyek) memegang mesin status:

| Tahap | Masuk bila | Keluar bila |
|---|---|---|
| literatur | proyek baru | gerbang sitasi lolos + ringkasan celah ada |
| rencana | literatur selesai | spesifikasi berisi estimand, data, model, metrik, kriteria selesai |
| olahdata / koding (paralel) | rencana disetujui pengguna | gerbang masing-masing lolos |
| analisis | data dan kode siap | gerbang diagnostik lolos |
| telaah-hasil | analisis kirim | vonis ACCEPT |
| tulis | ACCEPT | render + angka dari kode lolos |
| telaah-tulisan | tulis kirim | vonis ACCEPT → selesai |

Penugasan dipilih dengan urutan berikut:

1. Bila ada sesi aktif yang memegang peran itu (registri: setiap `/peran` mencatat `sessionId` dan waktu terakhir aktif), orkestrator mengirim tugas lewat `$.session.send` dan sesi itu langsung bangun.
2. Bila tidak ada, orkestrator menjalankan subagen tipe `estafet:<peran>` lewat `$.agent.spawn`, dengan prompt sistem dari aturan peran dan model yang sesuai.

Ada dua titik persetujuan manusia yang wajib dan tidak diotomatiskan: rencana riset sebelum pengolahan data, dan naskah akhir. Keduanya keputusan ilmiah yang menjadi hak peneliti.

### Agen yang ditambahkan (`$.agent.register`)

| Agen | Model | Alasan |
|---|---|---|
| `estafet:literatur` | Opus | Sintesis lintas sumber dan penilaian celah butuh penalaran kuat; salah di sini menyesatkan seluruh riset |
| `estafet:pencari` | Haiku | Pencarian dan penyaringan sumber yang mekanis, banyak, dan murah |
| `estafet:olahdata`, `estafet:koding` | Sonnet | Pekerjaan yang rancangannya sudah jelas; harness menangkap kesalahannya |
| `estafet:analisis` | Opus | Pemilihan model dan tafsir diagnostik |
| `estafet:penelaah-hasil` | Opus, hanya baca | Telaah independen. Konteksnya segar dan tidak mewarisi kesimpulan analis |
| `estafet:penulis` | Sonnet/Opus menurut mode | |
| `estafet:penelaah-tulisan` | Opus, hanya baca | |

Mode juga mengatur agen. Mode hemat menurunkan model agen satu tingkat (Opus → Sonnet, kecuali penelaah). Mode maksimal menjalankan dua penelaah independen dan meminta keduanya ACCEPT.

## 4. Perbaikan kecil yang tetap perlu

- Kirim ulang aturan peran setelah kompaksi lewat hook `session.compact` atau bagian `prompt.compose`.
- Panel papan di samping chat: tahap, gerbang, dan iterasi, sebagai pengganti `/estafet`.
- Catat pemakaian token per tahap (`$.session.usage`) di papan, untuk melihat tahap mana yang paling mahal.
- Setiap vonis dan hasil gerbang disalin ke `project_memory/estafet/` sebagai jejak audit riset.

## 5. Risiko dan pengendaliannya

| Risiko | Pengendalian |
|---|---|
| Loop tak berujung dan biaya membengkak | Batas iterasi, deteksi tanpa-kemajuan, anggaran token per tahap, eskalasi ke pengguna |
| Sesi yang dibangunkan bekerja tanpa diawasi | Sesi penerima tetap memakai mode izinnya sendiri; penjaga-token dan aturan peran tetap berlaku; dua titik persetujuan manusia |
| Model "mengakali" gerbang (mengubah skrip harness) | Folder `harness/` dan `.estafet/` dikunci dari Edit/Write semua peran kecuali saat pengguna membukanya |
| Dua sesi menulis papan bersamaan | Sudah ditangani dengan `ifVersion` dan coba ulang |
| `$.session.send` atau `$.store` berperilaku lain di sesi nyata | Diuji di dua sesi nyata pada fase 1 sebelum fase lain dibangun |

## 6. Rencana bertahap

| Fase | Isi | Hasil yang bisa dicek |
|---|---|---|
| 1 | Registri sesi + bangunkan penerima (`session.send`) + serah-terima terstruktur (artefak, vonis) + aturan ulang setelah kompaksi | Dua sesi nyata saling menyerahkan tanpa pengguna mengetik |
| 2 | Harness: `.estafet/harness.json`, alat `uji_gerbang`, `kirim` ditolak bila gerbang gagal, `harness/` dikunci; templat skrip harness R | Serah-terima analisis ditolak saat R-hat buruk |
| 3 | Loop dalam dan loop luar dengan batas dan deteksi tanpa-kemajuan | Gerbang gagal → perbaikan otomatis → lolos atau eskalasi |
| 4 | Peran orkestrator + agen `estafet:*` + dua titik persetujuan | Satu pertanyaan riset berjalan dari literatur sampai naskah |
| 5 | Panel papan, pemakaian token per tahap, jejak audit | Panel menampilkan tahap, gerbang, iterasi, dan biaya |

Fase 1 dan 2 memberi manfaat terbesar dengan risiko terkecil. Fase 4 baru layak dibangun setelah gerbang dan loop terbukti andal, karena orkestrator yang bekerja di atas gerbang lemah hanya mempercepat kesalahan.
