# estafet

Mod Claude Code untuk riset pemodelan data, sains data, dan machine learning yang dikerjakan beberapa sesi sekaligus. Setiap sesi memegang satu peran dan menyerahkan hasilnya ke sesi berikutnya seperti tongkat estafet. Serah-terima ditahan oleh gerbang mutu (harness) yang dijalankan kode, bukan oleh kepatuhan model.

Alur: literatur → rencana → olahdata / koding → analisis → telaah-hasil → tulis → telaah-tulisan.

## Perintah

| Perintah | Fungsi |
|---|---|
| `/peran <nama>` | Memberi peran pada sesi; aturan peran dikirim ke model bersama prompt berikutnya |
| `/mode hemat\|standar\|teliti\|maksimal` | Mengatur effort model dan aturan kerja |
| `/estafet` | Papan serah-terima, sesi yang terbuka, hasil gerbang terakhir |
| `/estafet agen` | Memuat ulang dan menampilkan subagen penelaah |
| `/harness init` | Membuat templat `.estafet/harness.json`, `.estafet/agen.json`, dan `harness/*.R` (tidak menimpa) |
| `/harness buka\|tutup\|status` | Membuka atau mengunci `harness/` dan `.estafet/` dari perubahan oleh model |

## Alat untuk model

- `kirim`: serah-terima berjenis `serah`, `vonis` (wajib bagi peran telaah, dengan ACCEPT/MODIFY/REJECT dan temuan berperingkat), atau `permintaan`. Bila ada sesi terbuka dengan peran penerima, sesi itu langsung dibangunkan.
- `uji`: menjalankan gerbang peran dari `.estafet/harness.json`. `serah` ditolak bila gerbang belum lolos atau sudah basi karena ada perubahan sesudahnya.
- `baca`: membaca ulang serah-terima untuk peran ini.

## Subagen penelaah spesialis

Peran telaah menjalankan subagen ini secara paralel lalu menggabungkan temuannya menjadi satu vonis. Mode hemat hanya menjalankan subagen inti.

| Subagen | Untuk | Model |
|---|---|---|
| telaah-bahasa (inti) | tulisan | sonnet |
| telaah-bahasa-akademis | tulisan | sonnet |
| telaah-kaidah-ilmiah (inti) | tulisan | sonnet |
| telaah-sitasi | tulisan | sonnet |
| telaah-isi-bidang (inti) | tulisan, hasil | opus |
| telaah-rumus-teori (inti) | hasil, tulisan | opus |
| telaah-kode-teori (inti) | hasil | opus |
| telaah-statistik (inti) | hasil | opus |
| telaah-reprodusibilitas | hasil | sonnet |

Menambah subagen per proyek: isi `.estafet/agen.json` (lihat templat dari `/harness init`), lalu jalankan `/estafet agen`. Nama yang sama dengan subagen bawaan menggantikannya. Menambah subagen untuk semua proyek: tambahkan entri di `hooks/agen.ts`.

## Perlindungan

- Peran literatur, rencana, dan kedua peran telaah hanya menulis laporan di `project_memory/`, `code_reviews/`, atau `reviews/`.
- Data mentah (`data/raw/`, `data/mentah/`, `data-raw/`) tidak boleh diubah oleh peran mana pun.
- `harness/` dan `.estafet/` dikunci dari Edit, Write, dan perintah shell yang menulis, supaya model tidak melonggarkan gerbangnya sendiri.
- Aturan peran dikirim ulang setelah kompaksi.

Sesi-sesi dalam satu repositori git, termasuk worktree-nya, berbagi satu papan. Bila proyek punya `project_memory/`, setiap serah-terima disalin ke `project_memory/estafet/`.
