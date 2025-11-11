#!/bin/bash

# Script to run combineContent for all queries (aa-zz) sequentially
# This prevents memory overload by running one query at a time

# Configuration
SCRIPT="node index.js combineContent --useGrokipedia"
LOG_FILE="output/combine-all.log"
ERROR_LOG="output/combine-errors.log"

# Colors for output
GREEN='\033[0;32m'
RED='\033[0;31m'
YELLOW='\033[1;33m'
NC='\033[0m' # No Color

# Create output directory if it doesn't exist
mkdir -p output

# Clear previous logs
> "$LOG_FILE"
> "$ERROR_LOG"

echo "========================================"
echo "Running combineContent for all queries"
echo "========================================"
echo ""
echo "Log file: $LOG_FILE"
echo "Error log: $ERROR_LOG"
echo ""

# Generate all two-letter combinations from aa to zz
queries=()
for i in {0..25}; do
  for j in {0..25}; do
    first=$(printf \\$(printf '%03o' $((97 + i))))
    second=$(printf \\$(printf '%03o' $((97 + j))))
    queries+=("$first$second")
  done
done

total=${#queries[@]}
current=0
success=0
failed=0
start_time=$(date +%s)

echo "Total queries to process: $total"
echo ""

# Process each query
for query in "${queries[@]}"; do
  current=$((current + 1))

  echo -e "${YELLOW}[$current/$total]${NC} Processing query: ${GREEN}$query${NC}"

  # Run the command
  if $SCRIPT --query="$query" >> "$LOG_FILE" 2>&1; then
    success=$((success + 1))
    echo -e "  ${GREEN}✓${NC} Success"
  else
    failed=$((failed + 1))
    echo -e "  ${RED}✗${NC} Failed"
    echo "[$query] Failed at $(date)" >> "$ERROR_LOG"
  fi

  # Show progress every 50 queries
  if [ $((current % 50)) -eq 0 ]; then
    elapsed=$(($(date +%s) - start_time))
    avg_time=$((elapsed / current))
    remaining=$((total - current))
    eta=$((avg_time * remaining))

    echo ""
    echo "Progress: $current/$total ($(((current * 100) / total))%)"
    echo "Success: $success | Failed: $failed"
    echo "Elapsed: $(($elapsed / 60))m $(($elapsed % 60))s | ETA: $(($eta / 60))m $(($eta % 60))s"
    echo ""
  fi
done

# Final summary
end_time=$(date +%s)
total_time=$((end_time - start_time))

echo ""
echo "========================================"
echo "COMPLETE!"
echo "========================================"
echo "Total queries: $total"
echo "Successful: $success"
echo "Failed: $failed"
echo "Total time: $(($total_time / 60))m $(($total_time % 60))s"
echo ""
echo "Full log: $LOG_FILE"
if [ $failed -gt 0 ]; then
  echo "Error log: $ERROR_LOG"
fi
