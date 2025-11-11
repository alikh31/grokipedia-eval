# Grokipedia Article Fetcher

A Node.js application to fetch and analyze all articles from Grokipedia (a Wikipedia replica) using their typeahead API with parallel execution and async queue management.

## Overview

This application systematically queries the Grokipedia API with all two-letter combinations (aa to zz) to collect a comprehensive list of available articles. It uses an async queue manager to execute multiple requests in parallel for faster data collection, with proper error handling and progress tracking.

## Architecture

```
grokipedia-eval/
├── index.js                    # Main entry point
├── services/
│   └── grokipedia/
│       ├── api.js              # API client for grokipedia
│       ├── queue.js            # Async queue manager
│       └── index.js            # Service exports
└── output/
    └── typeahead/              # Individual query results
        ├── aa.json
        ├── ab.json
        ├── ...
        └── _summary.json       # Aggregated statistics
```

## Requirements

- Node.js 18+ (uses native fetch API and ES modules)
- No external dependencies required

## Installation

No installation needed! The application uses only Node.js built-in modules.

```bash
git clone <your-repo-url>
cd grokipedia-eval
```

## Usage

Run the application with:

```bash
node index.js
```

Or using npm:

```bash
npm start
```

## How It Works

1. **Query Generation**: Generates all 676 two-letter combinations (aa, ab, ac, ... zz)
2. **Parallel Execution**: Uses async queue to execute 10 requests in parallel (configurable)
3. **API Requests**: Makes requests to `https://grokipedia.com/api/typeahead?query={query}&limit=10000`
4. **Error Handling**: Each request has proper error handling with retry logic
5. **Progress Tracking**: Real-time progress display in terminal
6. **Individual Storage**: Each query result saved to `output/typeahead/{query}.json`
7. **Summary Statistics**: Aggregated stats saved to `output/typeahead/_summary.json`

## Output Format

### Individual Query Files (`output/typeahead/aa.json`)

```json
{
  "query": "aa",
  "results": [
    {
      "titleHighlights": [],
      "snippetHighlights": [],
      "slug": "AA",
      "title": "AA",
      "snippet": "AA\n\nAlcoholics Anonymous...",
      "relevanceScore": 100000,
      "viewCount": "44757"
    }
  ],
  "searchTimeMs": 11.907,
  "timestamp": "2025-11-05T10:00:00.000Z",
  "success": true
}
```

### Summary File (`output/typeahead/_summary.json`)

```json
{
  "totalQueries": 676,
  "successfulQueries": 676,
  "failedQueries": 0,
  "totalArticles": 12345,
  "startTime": "2025-11-05T10:00:00.000Z",
  "endTime": "2025-11-05T10:01:08.000Z",
  "concurrency": 10
}
```

## Configuration

You can modify the following constants in `index.js`:

- `CONCURRENCY`: Number of parallel requests (default: 10)
- `OUTPUT_DIR`: Output directory path (default: 'output/typeahead')

## Features

- **Parallel Execution**: Async queue with configurable concurrency for faster data collection
- **Individual File Storage**: Each query result stored separately for easy access
- **Progress Tracking**: Real-time progress with success/failure counts
- **Error Handling**: Robust error handling for each request
- **Statistics Summary**: Comprehensive stats saved to summary file
- **No External Dependencies**: Uses only Node.js built-in modules
- **Modular Architecture**: Separated concerns with service layer

## Script Execution Order

The repository contains multiple scripts that should be run in a specific order. Below is the recommended workflow:

### 1. Fetch Article List from Grokipedia
**Required for next steps**

```bash
# Fetch all articles using typeahead API (aa-zz)
node index.js fetchTypeahead

# Or with custom range
node index.js fetchTypeahead --range=aa-ac

# Or simply
npm start
```

**Output**: `output/typeahead/*.json` - Individual query results

### 2. Analyze Typeahead Results
**Optional - useful for understanding the data**

```bash
node index.js analyzeTypeahead
```

**Output**: `output/typeahead/_analysis.json` - Statistics and analysis

### 3. Fetch Full Page Content
**Required for content analysis**

```bash
# Fetch all pages from the typeahead results
node index.js fetchPages --inputFile=output/typeahead/_analysis.json

# Or fetch specific pages
node index.js fetchPageContent --page=Wikipedia
```

**Output**: `output/pages/*.json` - Full article content

### 4. Analyze Pages
**Optional - useful for understanding page content**

```bash
node index.js analyzePages
```

**Output**: `output/pages/_analysis.json` - Content statistics

### 5. Download Wikipedia Reference Data
**Optional - only needed for comparison with Wikipedia**

```bash
node index.js downloadWikipedia
```

**Output**: `output/wikipedia/` - Wikipedia dump files

### 6. Analyze Wikipedia Data
**Optional - only needed if you downloaded Wikipedia**

```bash
node index.js analyzeWikipedia
```

**Output**: `output/wikipedia/_analysis.json` - Wikipedia statistics

### 7. Combine Grokipedia and Wikipedia Content
**Optional - only for comparison analysis**

```bash
# For a specific query
node index.js combineContent --query=aa --useGrokipedia

# For all queries using the shell script (recommended)
./run-combine-all.sh

# For a specific range
./run-combine-range.sh aa az
```

**Output**: `output/combined/*.json` - Combined content files

### 8. Analyze Comparisons
**Optional - final analysis of combined data**

```bash
node index.js analyzeComparisons
```

**Output**: `output/comparisons/_analysis.json` - Comparison statistics

### Quick Start Workflows

**Basic workflow (Grokipedia only):**
```bash
# 1. Fetch articles
npm start

# 2. Analyze (optional)
node index.js analyzeTypeahead

# 3. Fetch full content
node index.js fetchPages

# 4. Analyze pages (optional)
node index.js analyzePages
```

**Full comparison workflow (Grokipedia vs Wikipedia):**
```bash
# 1-4. Same as basic workflow above

# 5. Download Wikipedia
node index.js downloadWikipedia

# 6. Combine and compare
./run-combine-all.sh

# 7. Analyze comparisons
node index.js analyzeComparisons
```

### Script Dependencies Summary

| Script | Required For | Optional |
|--------|-------------|----------|
| fetchTypeahead | fetchPages | No |
| analyzeTypeahead | Understanding data | Yes |
| fetchPages | analyzePages, combineContent | No |
| analyzePages | Understanding content | Yes |
| downloadWikipedia | combineContent, analyzeWikipedia | Yes (only for comparison) |
| analyzeWikipedia | Understanding Wikipedia data | Yes |
| combineContent | analyzeComparisons | Yes (only for comparison) |
| analyzeComparisons | Final analysis | Yes |

## License

MIT License - Copyright (c) 2025 Ali Khoramshahi

See [LICENSE](LICENSE) file for details.
