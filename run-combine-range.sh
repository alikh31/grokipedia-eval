#!/bin/bash

# Script to run combineContent for a range of queries sequentially
# Usage: ./run-combine-range.sh [start] [end]
# Example: ./run-combine-range.sh aa az
# Default: aa-zz if no arguments provided

# Configuration
SCRIPT="node index.js combineContent --useGrokipedia"

# Colors for output
GREEN='\033[0;32m'
RED='\033[0;31m'
YELLOW='\033[1;33m'
BLUE='\033[0;34m'
NC='\033[0m' # No Color

# Parse arguments
START_QUERY="${1:-aa}"
END_QUERY="${2:-zz}"

# Validate query format (must be 2 lowercase letters)
if ! [[ "$START_QUERY" =~ ^[a-z]{2}$ ]] || ! [[ "$END_QUERY" =~ ^[a-z]{2}$ ]]; then
  echo -e "${RED}Error: Invalid query format${NC}"
  echo "Usage: $0 [start] [end]"
  echo "Example: $0 aa az"
  echo "Queries must be 2 lowercase letters (aa-zz)"
  exit 1
fi

# Convert queries to numeric codes
start_code=$(($(printf '%d' "'${START_QUERY:0:1}") - 97))
start_code=$((start_code * 26 + $(printf '%d' "'${START_QUERY:1:1}") - 97))

end_code=$(($(printf '%d' "'${END_QUERY:0:1}") - 97))
end_code=$((end_code * 26 + $(printf '%d' "'${END_QUERY:1:1}") - 97))

if [ $start_code -gt $end_code ]; then
  echo -e "${RED}Error: Start query must be before or equal to end query${NC}"
  exit 1
fi

# Create output directory
mkdir -p output

# Generate log file names with range
LOG_FILE="output/combine-${START_QUERY}-${END_QUERY}.log"
ERROR_LOG="output/combine-${START_QUERY}-${END_QUERY}-errors.log"

# Clear previous logs
> "$LOG_FILE"
> "$ERROR_LOG"

echo "========================================"
echo "Running combineContent for range"
echo "========================================"
echo ""
echo -e "Range: ${BLUE}${START_QUERY} to ${END_QUERY}${NC}"
echo "Log file: $LOG_FILE"
echo "Error log: $ERROR_LOG"
echo ""

# Generate queries for the range
queries=()
for ((code=start_code; code<=end_code; code++)); do
  first=$(printf \\$(printf '%03o' $((97 + code / 26))))
  second=$(printf \\$(printf '%03o' $((97 + code % 26))))
  queries+=("$first$second")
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

  # Show progress every 10 queries (or every query if total < 50)
  progress_interval=10
  if [ $total -lt 50 ]; then
    progress_interval=5
  fi

  if [ $((current % progress_interval)) -eq 0 ] || [ $current -eq $total ]; then
    elapsed=$(($(date +%s) - start_time))

    if [ $current -gt 0 ]; then
      avg_time=$((elapsed / current))
      remaining=$((total - current))
      eta=$((avg_time * remaining))

      echo ""
      echo "Progress: $current/$total ($(((current * 100) / total))%)"
      echo "Success: $success | Failed: $failed"
      echo "Elapsed: $(($elapsed / 60))m $(($elapsed % 60))s | ETA: $(($eta / 60))m $(($eta % 60))s"
      echo ""
    fi
  fi
done

# Final summary
end_time=$(date +%s)
total_time=$((end_time - start_time))

echo ""
echo "========================================"
echo "COMPLETE!"
echo "========================================"
echo "Range: $START_QUERY to $END_QUERY"
echo "Total queries: $total"
echo "Successful: $success"
echo "Failed: $failed"
echo "Total time: $(($total_time / 60))m $(($total_time % 60))s"
echo ""
echo "Full log: $LOG_FILE"
if [ $failed -gt 0 ]; then
  echo -e "${RED}Error log: $ERROR_LOG${NC}"
fi
