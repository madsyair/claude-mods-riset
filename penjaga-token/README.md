# penjaga-token

Mod Claude Code yang menegakkan aturan hemat token dari CLAUDE.md di tingkat mesin, bukan sekadar teks yang diikuti model:

- Menolak Read, Edit, Write, dan perintah Bash yang menyentuh folder `archive/`, `old/`, `backup/`, `draft-lama/`, dan `project_memory/references/`.
- Menolak Read utuh (tanpa `offset`/`limit`) atas berkas teks lebih dari 500 baris.

Perintah `/penjaga buka` membuka folder terlarang untuk sesi ini, `/penjaga tutup` menguncinya lagi, dan `/penjaga status` menampilkan keadaannya. Pemeriksaan Bash bersifat upaya terbaik (best effort).
