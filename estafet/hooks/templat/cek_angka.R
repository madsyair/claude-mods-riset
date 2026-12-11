# Gerbang estafet: setiap angka desimal di naskah berasal dari berkas hasil kode.
# Angka di dalam chunk kode dan kode inline (`r ...`) diabaikan karena memang dihitung kode.
# Angka bulat (tahun, n, nomor bab) tidak diperiksa. Desimal koma (0,85) dan titik (0.85) sama-sama dikenali.
# Pemakaian: Rscript harness/cek_angka.R naskah.qmd results [pengecualian.txt]
args <- commandArgs(trailingOnly = TRUE)
if (length(args) < 2) {
  cat("Pemakaian: Rscript harness/cek_angka.R <naskah.qmd> <folder-hasil> [pengecualian.txt]\n")
  quit(status = 2)
}
manuscript_path <- args[[1]]
results_dir <- args[[2]]
exceptions <- if (length(args) >= 3 && file.exists(args[[3]])) trimws(readLines(args[[3]])) else character()

strip_code <- function(lines) {
  is_fence <- grepl("^\\s*```", lines)
  in_chunk <- (cumsum(is_fence) %% 2 == 1) | is_fence
  text <- paste(lines[!in_chunk], collapse = "\n")
  text <- gsub("`r [^`]*`", " ", text)
  text <- gsub("`[^`]*`", " ", text)
  gsub("\\$\\$[^$]*\\$\\$|\\$[^$\n]*\\$", " ", text)
}

extract_decimals <- function(text) {
  hits <- regmatches(text, gregexpr("(?<![\\w.,])-?\\d+[.,]\\d+(?![\\w.,]?\\d)", text, perl = TRUE))[[1]]
  unique(hits)
}

collect_result_values <- function(dir) {
  files <- list.files(dir, pattern = "\\.(json|csv|tsv)$", recursive = TRUE, full.names = TRUE)
  values <- numeric()
  for (f in files) {
    if (grepl("\\.json$", f)) {
      values <- c(values, suppressWarnings(as.numeric(unlist(jsonlite::read_json(f)))))
    } else {
      tab <- utils::read.table(f, header = TRUE, sep = if (grepl("\\.tsv$", f)) "\t" else ",", stringsAsFactors = FALSE)
      values <- c(values, suppressWarnings(as.numeric(unlist(tab))))
    }
  }
  values[is.finite(values)]
}

if (!file.exists(manuscript_path)) {
  cat("GAGAL: naskah", manuscript_path, "tidak ada.\n")
  quit(status = 1)
}
if (!dir.exists(results_dir)) {
  cat("GAGAL: folder hasil", results_dir, "tidak ada.\n")
  quit(status = 1)
}
written <- extract_decimals(strip_code(readLines(manuscript_path, warn = FALSE)))
written <- setdiff(written, exceptions)
values <- collect_result_values(results_dir)

is_backed <- function(s) {
  x <- as.numeric(sub(",", ".", s, fixed = TRUE))
  digits <- nchar(sub("^-?\\d+[.,]", "", s))
  candidates <- c(values, 100 * values)
  any(abs(round(candidates, digits) - x) < 10^(-digits) / 2)
}
unbacked <- written[!vapply(written, is_backed, logical(1))]
cat(length(written), "angka desimal di naskah;", length(values), "nilai di", results_dir, "\n")
if (length(unbacked) > 0) {
  cat("GAGAL: angka tanpa sumber di berkas hasil:\n  ", paste(unbacked, collapse = ", "), "\n", sep = "")
  cat("Tulis angka itu lewat kode inline `r ...`, simpan ke berkas hasil, atau tambahkan ke berkas pengecualian bila bukan hasil.\n")
  quit(status = 1)
}
cat("Semua angka desimal punya sumber di berkas hasil.\n")
