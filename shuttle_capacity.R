# The monitor only reads completed shuttle traces. It has no control over movement.
library(zoo, lib.loc = ".venvs/Rlib")
source("upstream/trackeR/R/Wprime.R")
samples <- read.csv("data/reference/shuttle-speed.csv")
# Group estimates from the two tests in https://www.scielo.br/j/rbce/a/DW4wcxJjL3Yp8TD7r8fZ3gv/
profiles <- data.frame(cs = c(3.90, 3.89), capacity = c(176, 183))
results <- list()
for (rest in c(20, 1)) {
  trace <- samples[samples$rest == rest, ]
  # Wexp uses the next timestamp to close each interval. Append the terminal boundary.
  times <- as.POSIXct("2000-01-01", tz = "UTC") + (0:nrow(trace)) / 120
  speed <- zoo(c(trace$speed, 0), times)
  ends <- cumsum(rle(paste(trace$rep, trace$phase))$lengths)
  stopifnot(length(ends) == 12)
  for (i in seq_len(nrow(profiles))) {
    cs <- profiles$cs[i]
    capacity <- profiles$capacity[i]
    balance <- function(x) capacity - coredata(Wexp(x, capacity, cs, "2015", FALSE))[, "wprime"]
    left <- balance(speed)
    prefix <- seq_len(ends[4]+1)
    stopifnot(isTRUE(all.equal(left[ends[1:4]], balance(speed[prefix])[ends[1:4]])))
    results[[length(results)+1]] <- data.frame(
      rest, cs, capacity, rep = 1:6,
      afterSprint = left[ends[seq(1, 11, 2)]],
      afterRest = left[ends[seq(2, 12, 2)]])
  }
}
out <- do.call(rbind, results)
print(subset(out, rep %in% c(1,6)))
write.csv(out, "reports/shuttle-capacity.csv", row.names = FALSE)
