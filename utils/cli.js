/**
 * Parse command line arguments
 * @returns {Object} Parsed arguments
 */
export function parseArgs() {
  const args = process.argv.slice(2);
  const parsed = {
    script: null, // will be set from first non-option arg or default
    params: {}
  };

  for (let i = 0; i < args.length; i++) {
    const arg = args[i];

    if (arg.startsWith('--')) {
      const [key, value] = arg.slice(2).split('=');

      // If no value provided with '=', check next arg
      if (value === undefined) {
        // Check if next arg exists and doesn't start with '--'
        const nextArg = args[i + 1];
        if (nextArg && !nextArg.startsWith('--')) {
          // Use next arg as value
          i++; // Skip next arg in iteration

          // Parse numbers
          if (!isNaN(nextArg) && nextArg !== '') {
            parsed.params[key] = parseInt(nextArg, 10);
          } else if (nextArg === 'true') {
            parsed.params[key] = true;
          } else if (nextArg === 'false') {
            parsed.params[key] = false;
          } else {
            parsed.params[key] = nextArg;
          }
        } else {
          // No value, treat as boolean flag
          parsed.params[key] = true;
        }
      }
      // Parse numbers
      else if (!isNaN(value) && value !== '') {
        parsed.params[key] = parseInt(value, 10);
      } else if (value === 'true') {
        parsed.params[key] = true;
      } else if (value === 'false') {
        parsed.params[key] = false;
      } else {
        parsed.params[key] = value;
      }
    } else if (!parsed.script) {
      // First non-option argument is the script name
      parsed.script = arg;
    }
  }

  // Default to fetchTypeahead if no script specified
  if (!parsed.script) {
    parsed.script = 'fetchTypeahead';
  }

  return parsed;
}

/**
 * Parse range string (e.g., 'aa-ac') into start and end
 * @param {string} rangeStr - Range string
 * @returns {Object} Object with start and end
 */
export function parseRange(rangeStr) {
  if (!rangeStr || typeof rangeStr !== 'string') {
    return null;
  }

  const [start, end] = rangeStr.split('-').map(s => s.trim().toLowerCase());

  if (!start || !end) {
    return null;
  }

  // Validate format (should be 2 lowercase letters)
  const isValid = /^[a-z]{2}$/.test(start) && /^[a-z]{2}$/.test(end);

  if (!isValid) {
    return null;
  }

  return { start, end };
}

/**
 * Display help message
 */
export function showHelp() {
  console.log(`
Grokipedia Eval - CLI Tool

Usage:
  node index.js [script] [options]

Scripts:
  fetchTypeahead         Fetch articles from grokipedia API (default)
  downloadWikipedia      Download Wikipedia plaintext dataset from Kaggle
  analyzeTypeahead       Analyze typeahead data and generate report
  fetchPages             Fetch page content (markdown) for articles
  fetchPageContent       Fetch full page content for all articles from typeahead
  analyzePages           Analyze page content data and count unique slugs
  combineContent         Combine Wikipedia and Grokipedia content for comparison
  analyzeWikipedia       Analyze Wikipedia dataset and create dictionary files
  analyzeComparisons     Analyze combined files using Ollama LLM for fact comparison

Common Options:
  --output=<path>        Output directory
  --help                 Show this help message

fetchTypeahead Options:
  --range=<start-end>    Custom range (e.g., aa-ac, ba-bz)
  --concurrency=<num>    Number of parallel requests (default: 10)

downloadWikipedia Options:
  --url=<url>            Custom download URL
  --cleanup=<bool>       Remove zip after extraction (default: true)

analyzeTypeahead Options:
  --input=<path>         Input directory (default: output/typeahead)
  --outputFile=<path>    Output file for analysis report (default: output/typeahead/_analysis.json)

fetchPages Options:
  --inputFile=<path>     Input analysis file (default: output/typeahead/_analysis.json)
  --output=<path>        Output directory (default: output/pages)
  --concurrency=<num>    Number of parallel requests (default: 5)
  --limit=<num>          Limit number of pages to fetch (default: all)

fetchPageContent Options:
  --input=<path>         Input directory (default: output/typeahead)
  --output=<path>        Output directory (default: output/pages)
  --concurrency=<num>    Number of parallel requests (default: 100)
  --range=<start-end>    Custom range (e.g., aa-ac, ba-bz)

combineContent Options:
  --title=<title>        Single article title to search for
  --titles=<t1,t2,...>   Multiple titles (comma-separated)
  --query=<query>        Query directory to search in (e.g., aa)
  --range=<start-end>    Query range (e.g., aa-ac)
  --useTypeahead         Extract all titles from typeahead data
  --useGrokipedia        Extract all articles from Grokipedia and match to Wikipedia (recommended)
  --wikipediaDir=<path>  Wikipedia dataset directory (default: output/wikipedia/fullEnglish)
  --wikipediaDictDir=<path> Wikipedia dictionary directory (default: output/wikipedia-dict)
  --grokipediaDir=<path> Grokipedia dataset directory (default: output/pages)
  --output=<path>        Output directory (default: output/combined)

analyzeWikipedia Options:
  --wikipediaDir=<path>  Wikipedia dataset directory (default: output/wikipedia/fullEnglish)
  --output=<path>        Output directory (default: output/wikipedia-dict)
  --format=<format>      Output format: ndjson (default), json, or csv

analyzeComparisons Options:
  --query=<query>        Query directory to analyze (e.g., aa)
  --page=<page>          Specific page to analyze within query (e.g., AAA)
  --range=<start-end>    Query range (e.g., aa-ac)
  --combinedDir=<path>   Combined content directory (default: output/combined)
  --output=<path>        Output directory (default: output/analysis)
  --limit=<num>          Limit total number of files to analyze (default: all)
  --limitPerQuery=<num>  Limit number of files per query directory (default: all)
  --minDailyViews=<num>  Minimum daily average views to include (default: 0)
  --maxDailyViews=<num>  Maximum daily average views to include (default: unlimited)
  --concurrency=<num>    Number of parallel LLM requests (default: 3)
  --sortByViews          Sort pages by Grokipedia daily avg views before limiting
  --ollamaBaseUrl=<url>  Ollama server URL (default: http://localhost:11434)
  --ollamaApiKey=<key>   Ollama API key (optional)
  --ollamaModel=<model>  Ollama model name (default: llama3.2)
  --ollamaTemperature=<num> Temperature for LLM (default: 0.1)
  --ollamaMaxTokens=<num> Max tokens for LLM response (default: 32000)

Examples:

  Fetch Typeahead Data:
  # Fetch all queries (aa-zz)
  node index.js

  # Fetch custom range
  node index.js fetchTypeahead --range=aa-ac

  # Fetch with custom concurrency
  node index.js --range=aa-az --concurrency=5

  # Fetch to custom output directory
  node index.js --range=aa-ac --output=output/test

  Download Wikipedia Dataset:
  # Download and extract Wikipedia dataset
  node index.js downloadWikipedia

  # Download to custom directory
  node index.js downloadWikipedia --output=output/wikipedia

  # Download without cleanup
  node index.js downloadWikipedia --cleanup=false

  Analyze Typeahead Data:
  # Analyze all typeahead data
  node index.js analyzeTypeahead

  # Analyze from custom directory
  node index.js analyzeTypeahead --input=output/typeahead

  # Save analysis to custom file
  node index.js analyzeTypeahead --outputFile=output/my-analysis.json

  Fetch Page Content:
  # Fetch page content for top articles
  node index.js fetchPages

  # Fetch with custom concurrency
  node index.js fetchPages --concurrency=10

  # Fetch only first 50 pages
  node index.js fetchPages --limit=50

  # Fetch from custom analysis file
  node index.js fetchPages --inputFile=output/my-analysis.json

  Fetch Page Content:
  # Fetch full content for all articles from typeahead
  node index.js fetchPageContent

  # Fetch with custom concurrency (higher for faster processing)
  node index.js fetchPageContent --concurrency=200

  # Fetch only articles from specific query range
  node index.js fetchPageContent --range=aa-ac

  # Fetch to custom output directory
  node index.js fetchPageContent --output=output/full-pages

  Combine Content:
  # Combine single article
  node index.js combineContent --title="AARON" --query=aa

  # Combine multiple articles
  node index.js combineContent --titles="AARON,A" --query=aa

  # Combine across query range
  node index.js combineContent --title="AARON" --range=aa-ac

  # Combine all Grokipedia articles with Wikipedia (recommended)
  node index.js combineContent --query=aa --useGrokipedia

  # Combine all Grokipedia articles across a range
  node index.js combineContent --range=aa-ab --useGrokipedia

  # Combine all articles from typeahead in a query
  node index.js combineContent --query=aa --useTypeahead

  Analyze Wikipedia Dataset:
  # Analyze Wikipedia dataset and create dictionary files
  node index.js analyzeWikipedia

  # Analyze from custom directory
  node index.js analyzeWikipedia --wikipediaDir=output/wikipedia/fullEnglish

  # Save to custom output directory
  node index.js analyzeWikipedia --output=output/wiki-dict

  Analyze Comparisons (Using Ollama LLM):
  # Analyze combined files for a query
  node index.js analyzeComparisons --query=aa

  # Analyze a specific page within a query
  node index.js analyzeComparisons --query=ja --page=AAA

  # Analyze with custom Ollama server
  node index.js analyzeComparisons --query=aa --ollamaBaseUrl=http://localhost:11434

  # Analyze with specific model
  node index.js analyzeComparisons --query=aa --ollamaModel=llama3.2:70b

  # Analyze only first 10 files (for testing)
  node index.js analyzeComparisons --query=aa --limit=10

  # Analyze range of queries
  node index.js analyzeComparisons --range=aa-ac

  # Analyze top 10 most-viewed pages from each query in range
  node index.js analyzeComparisons --range=aa-az --sortByViews --limitPerQuery=10

  # Analyze top 100 pages per query, then limit to overall top 500
  node index.js analyzeComparisons --range=aa-zz --sortByViews --limitPerQuery=100 --limit=500

  # Analyze only articles with 1K-10K daily views
  node index.js analyzeComparisons --query=aa --minDailyViews=1000 --maxDailyViews=10000

  # Analyze high-traffic articles (50K+ views/day) across all queries
  node index.js analyzeComparisons --range=aa-zz --minDailyViews=50000 --sortByViews
  `);
}
