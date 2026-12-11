# Gerbang estafet: data mentah tidak berubah.
# Jalankan pertama mencatat sidik MD5 ke .estafet/raw.md5; jalankan berikutnya membandingkan.
# Bila data mentah memang diganti dengan sengaja, hapus .estafet/raw.md5 (perlu /harness buka).
raw_dirs <- c("data/raw", "data/mentah", "data-raw")
raw_dirs <- raw_dirs[dir.exists(raw_dirs)]
if (length(raw_dirs) == 0) {
  cat("Tidak ada folder data mentah (data/raw, data/mentah, data-raw); gerbang dilewati.\n")
  quit(status = 0)
}
files <- sort(list.files(raw_dirs, recursive = TRUE, full.names = TRUE))
current <- unname(tools::md5sum(files))
names(current) <- files
ref_path <- ".estafet/raw.md5"
if (!file.exists(ref_path)) {
  writeLines(paste(current, names(current), sep = "  "), ref_path)
  cat("Sidik awal dicatat untuk", length(current), "berkas data mentah.\n")
  quit(status = 0)
}
ref_lines <- readLines(ref_path)
reference <- sub("  .*$", "", ref_lines)
names(reference) <- sub("^[^ ]+  ", "", ref_lines)
is_known <- names(current) %in% names(reference)
changed <- names(current)[is_known & current != reference[names(current)]]
missing <- setdiff(names(reference), names(current))
added <- names(current)[!is_known]
report <- function(label, x) if (length(x) > 0) cat(label, ":\n  ", paste(x, collapse = "\n   "), "\n", sep = "")
report("Berubah", changed)
report("Hilang", missing)
report("Baru (belum tercatat)", added)
if (length(changed) + length(missing) > 0) {
  cat("GAGAL: data mentah berubah atau hilang.\n")
  quit(status = 1)
}
cat("Data mentah utuh:", length(current), "berkas.\n")
