# Gerbang estafet: diagnostik MCMC.
# Membaca JSON yang ditulis skrip analisis, misalnya:
#   s <- posterior::summarise_draws(fit$draws())
#   jsonlite::write_json(list(rhat_max = max(s$rhat, na.rm = TRUE),
#     ess_bulk_min = min(s$ess_bulk, na.rm = TRUE), ess_tail_min = min(s$ess_tail, na.rm = TRUE),
#     n_divergent = sum(fit$diagnostic_summary()$num_divergent)),
#     "results/diagnostik.json", auto_unbox = TRUE)
# Pemakaian: Rscript harness/cek_mcmc.R results/diagnostik.json [rhat_maks] [ess_min]
args <- commandArgs(trailingOnly = TRUE)
path <- if (length(args) >= 1) args[[1]] else "results/diagnostik.json"
rhat_limit <- if (length(args) >= 2) as.numeric(args[[2]]) else 1.01
ess_limit <- if (length(args) >= 3) as.numeric(args[[3]]) else 400
if (!file.exists(path)) {
  cat("GAGAL:", path, "tidak ada. Skrip analisis harus menulis rhat_max, ess_bulk_min, ess_tail_min, n_divergent ke berkas ini.\n")
  quit(status = 1)
}
d <- jsonlite::read_json(path)
checks <- list(
  list(name = "R-hat maksimum", value = d$rhat_max, ok = function(v) v <= rhat_limit, limit = paste("<=", rhat_limit)),
  list(name = "ESS bulk minimum", value = d$ess_bulk_min, ok = function(v) v >= ess_limit, limit = paste(">=", ess_limit)),
  list(name = "ESS tail minimum", value = d$ess_tail_min, ok = function(v) v >= ess_limit, limit = paste(">=", ess_limit)),
  list(name = "Jumlah divergensi", value = d$n_divergent, ok = function(v) v == 0, limit = "= 0")
)
is_failed <- FALSE
for (ch in checks) {
  if (is.null(ch$value)) {
    cat(sprintf("%-20s tidak ada di %s\n", ch$name, path))
    is_failed <- TRUE
    next
  }
  is_ok <- ch$ok(as.numeric(ch$value))
  cat(sprintf("%-20s %10.4g  (syarat %s)  %s\n", ch$name, as.numeric(ch$value), ch$limit, if (is_ok) "ok" else "GAGAL"))
  if (!is_ok) is_failed <- TRUE
}
quit(status = if (is_failed) 1 else 0)
