# estafet

Mod Claude Code untuk pekerjaan panjang yang dikerjakan beberapa sesi sekaligus: riset pemodelan data, sains data, dan machine learning, atau penulisan buku ajar. Setiap sesi memegang satu peran dan menyerahkan hasilnya ke sesi berikutnya seperti tongkat estafet. Serah-terima ditahan oleh gerbang mutu (harness) yang dijalankan kode, bukan oleh kepatuhan model.

## Dua alur

Satu proyek menjalankan satu alur, dipilih dengan `/alur` dan berlaku untuk semua sesi proyek itu.

| Alur | Peran, menurut urutan biasa |
|---|---|
| `riset` (bawaan) | literatur → rencana → olahdata / koding → analisis → telaah-hasil → tulis → telaah-tulisan |
| `buku-ajar` | literatur → perencana-buku → penulis → telaah-bab → gaya → penerbitan; kunci berjalan di samping penulis |

Alur `buku-ajar` mengikuti skill `buku-ajar`. Bila skill itu terpasang, setiap peran dan subagen membaca berkas perannya (`agents/NN-*.md`) dan gerbangnya memanggil `harness/harness.py` milik skill. Bila tidak terpasang, aturan ringkas di mod ini tetap berlaku.

| Peran buku-ajar | Tugas | Gerbang bawaan |
|---|---|---|
| perencana-buku | brief, keputusan rancangan, kerangka bab dengan enam unsur per subbab; telaah rancangan oleh pakar buku ajar; bab pertama butuh persetujuan pengguna | — |
| penulis | `babXX.qmd` dari kerangka; menindaklanjuti ulasan | harness bab (draf) |
| telaah-bab | editor ulasan: menjalankan peninjau berkonteks bersih, pembaca pemula wajib per bab, maksimal 3 putaran, lalu vonis | — |
| gaya | penyunting gaya (subagen) menulis `gaya/babXX.qmd`; sesi ini menerapkannya | harness draf + `--tahap akhir` |
| kunci | `kunci-babXX.qmd`: pembahasan, Jawaban akhir, rubrik 10; temuan soal dikirim ke penulis | harness bab kunci |
| penerbitan | render berurutan, satu-satunya pengubah `_quarto.yml`, editor penerbitan | harness `--render` |

Gerbang buku memakai placeholder `{buku}` dan `{bab}`, yang diisi model saat memanggil `uji`, misalnya `{"param": {"buku": "buku1", "bab": "bab03"}}`.

## Perintah

| Perintah | Fungsi |
|---|---|
| `/alur riset\|buku-ajar` | Memilih alur proyek |
| `/peran <nama>` | Memberi peran pada sesi; `/peran` saja menampilkan peran alur ini |
| `/mode hemat\|standar\|teliti\|maksimal` | Mengatur effort model dan aturan kerja |
| `/estafet` | Papan serah-terima, sesi yang terbuka, hasil gerbang terakhir |
| `/estafet agen` | Memuat ulang dan menampilkan subagen penelaah |
| `/harness init` | Membuat templat gerbang dan subagen sesuai alur (tidak menimpa berkas yang ada) |
| `/harness buka\|tutup\|status` | Membuka atau mengunci `harness/` dan `.estafet/` dari perubahan oleh model |

## Alat untuk model

- `kirim`: serah-terima berjenis `serah`, `vonis` (wajib bagi peran telaah, dengan ACCEPT/MODIFY/REJECT dan temuan berperingkat), atau `permintaan`. Bila ada sesi terbuka dengan peran penerima, sesi itu langsung dibangunkan.
- `uji`: menjalankan gerbang peran dari `.estafet/harness.json`. `serah` ditolak bila gerbang belum lolos atau sudah basi karena ada perubahan sesudahnya.
- `baca`: membaca ulang serah-terima untuk peran ini.

## Subagen penelaah spesialis

Peran telaah menjalankan subagen ini secara paralel lalu menggabungkan temuannya menjadi satu vonis. Mode hemat hanya menjalankan subagen inti.

**Alur riset** (hanya membaca):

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

**Alur buku-ajar** (menulis laporannya ke `ulasan/`; nomor = peran di skill buku-ajar; model mengikuti tabel "Hemat token" skill itu):

| Subagen | Peran skill | Dipanggil oleh | Model |
|---|---|---|---|
| buku-reviewer-isi (inti) | 05 | telaah-bab | opus |
| buku-reviewer-rumus (inti) | 06 | telaah-bab | opus |
| buku-reviewer-bahasa (inti) | 07 | telaah-bab | sonnet |
| buku-reviewer-kode (inti) | 08 | telaah-bab | opus |
| buku-pembaca-pemula (inti, wajib) | 10 | telaah-bab | sonnet |
| buku-pembaca-menengah | 11 | telaah-bab | sonnet |
| buku-pembaca-mahir | 12 | telaah-bab | sonnet |
| buku-reviewer-pemodelan | 16 | telaah-bab | opus |
| buku-reviewer-ml | 17 | telaah-bab | opus |
| buku-reviewer-survei | 18 | telaah-bab | opus |
| buku-reviewer-domain | 19 | telaah-bab | opus |
| buku-reviewer-pedagogi | 20 | telaah-bab | sonnet |
| buku-pakar-buku-ajar (inti) | 21 | telaah-bab, perencana-buku, penerbitan | opus |
| buku-pemeriksa-seri | 25 | telaah-bab | opus |
| buku-penyunting-gaya (inti) | 22 | gaya | sonnet |
| buku-editor-penerbitan (inti) | 24 | penerbitan | sonnet |

Menambah subagen per proyek: isi `.estafet/agen.json` (lihat templat dari `/harness init`), lalu jalankan `/estafet agen`. Nama yang sama dengan subagen bawaan menggantikannya. Menambah subagen untuk semua proyek: tambahkan entri di `hooks/agen.ts`.

## Perlindungan

- Peran literatur, rencana, dan semua peran telaah hanya menulis laporan di `project_memory/`, `code_reviews/`, `reviews/`, atau `ulasan/`.
- Data mentah (`data/raw/`, `data/mentah/`, `data-raw/`) tidak boleh diubah oleh peran mana pun.
- Di alur buku-ajar, `_quarto.yml` hanya diubah peran penerbitan (atau perencana-buku saat menyiapkan proyek).
- `harness/` dan `.estafet/` dikunci dari Edit, Write, dan perintah shell yang menulis, supaya model tidak melonggarkan gerbangnya sendiri. Isi heredoc dianggap data, bukan perintah.
- Aturan peran dikirim ulang setelah kompaksi.

Sesi-sesi dalam satu repositori git, termasuk worktree-nya, berbagi satu papan dan satu alur. Bila proyek punya `project_memory/`, setiap serah-terima disalin ke `project_memory/estafet/`.
