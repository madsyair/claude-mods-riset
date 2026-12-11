# claude-mods-riset

Dua mod Claude Code untuk riset statistika, sains data, dan machine learning.

| Mod | Fungsi |
|---|---|
| [estafet](estafet/README.md) | Alur lintas sesi untuk riset (literatur sampai telaah tulisan) dan buku ajar (perencanaan, penulisan bab, ulasan, gaya, kunci jawaban, penerbitan). Peran per sesi, mode kerja (hemat sampai maksimal), serah-terima yang membangunkan sesi penerima, gerbang mutu (harness) yang dijalankan kode, dan 25 subagen penelaah spesialis. |
| [penjaga-token](penjaga-token/README.md) | Menolak pembacaan folder terlarang (`archive/`, `old/`, `backup/`, `draft-lama/`, `project_memory/references/`) dan pembacaan utuh berkas lebih dari 500 baris. |

## Pemasangan

Di prompt sesi Claude Code (terminal):

```
/plugin install estafet --marketplace madsyair/claude-mods-riset
/plugin install penjaga-token --marketplace madsyair/claude-mods-riset
```

Jawab `y` untuk menambahkan marketplace, lalu pilih cakupan pemasangan.

Dari shell:

```bash
claude plugin install estafet --marketplace madsyair/claude-mods-riset
```

```bash
claude plugin install penjaga-token --marketplace madsyair/claude-mods-riset
```

## Mulai memakai estafet

1. Buka beberapa sesi Claude Code di repositori riset yang sama.
2. Di setiap sesi jalankan `/peran <nama>`, misalnya `/peran literatur` dan `/peran rencana`.
3. Jalankan `/harness init` sekali untuk membuat templat gerbang (`.estafet/harness.json`, `harness/*.R`) dan subagen proyek (`.estafet/agen.json`), lalu sesuaikan dengan proyek Anda.

Skrip harness bawaan memakai R dengan paket `jsonlite`. Aturan peran merujuk ke beberapa skill (misalnya `eyd`, `bayesian-workflow`, `analisis-data`). Bila skill itu tidak terpasang, model tetap mengikuti aturan peran tanpa skill tersebut.

## Lisensi

MIT
