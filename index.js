import { fetchAllArticles } from './scripts/fetchTypeahead.js';
import { downloadWikipedia } from './scripts/downloadWikipedia.js';
import { analyzeTypeahead } from './scripts/analyzeTypeahead.js';
import { fetchPages } from './scripts/fetchPages.js';
import { fetchPageContent } from './scripts/fetchPageContent.js';
import { analyzePages } from './scripts/analyzePages.js';
import { combineContent } from './scripts/combineContent.js';
import { analyzeWikipedia } from './scripts/analyzeWikipedia.js';
import { analyzeComparisons } from './scripts/analyzeComparisons.js';
import { parseArgs, parseRange, showHelp } from './utils/index.js';

// Parse command line arguments
const { script, params } = parseArgs();

// Show help if requested
if (params.help) {
  showHelp();
  process.exit(0);
}

// Prepare options based on script type
const options = {
  concurrency: params.concurrency,
  outputDir: params.output,
  inputDir: params.input,
  inputFile: params.inputFile,
  outputFile: params.outputFile,
  url: params.url,
  cleanup: params.cleanup !== false, // default true
  limit: params.limit,
  limitPerQuery: params.limitPerQuery,
  minDailyViews: params.minDailyViews,
  maxDailyViews: params.maxDailyViews,
  title: params.title,
  query: params.query,
  page: params.page,
  wikipediaDir: params.wikipediaDir,
  wikipediaDictDir: params.wikipediaDictDir,
  grokipediaDir: params.grokipediaDir,
  combinedDir: params.combinedDir,
  useTypeahead: params.useTypeahead,
  useGrokipedia: params.useGrokipedia,
  format: params.format,
  sortByViews: params.sortByViews,
  // Ollama options
  ollamaBaseUrl: params.ollamaBaseUrl,
  ollamaApiKey: params.ollamaApiKey,
  ollamaModel: params.ollamaModel,
  ollamaTemperature: params.ollamaTemperature,
  ollamaMaxTokens: params.ollamaMaxTokens
};

// Parse titles if provided (comma-separated)
if (params.titles) {
  options.titles = params.titles.split(',').map(t => t.trim());
}

// Parse range if provided (for fetchTypeahead)
if (params.range) {
  const range = parseRange(params.range);
  if (!range) {
    console.error(`Error: Invalid range format "${params.range}"`);
    console.error('Range should be in format: aa-ac, ba-bz, etc.');
    process.exit(1);
  }
  options.range = range;
}

// Run the script based on the script parameter
async function main() {
  try {
    switch (script) {
      case 'fetchTypeahead':
        await fetchAllArticles(options);
        break;

      case 'downloadWikipedia':
        await downloadWikipedia(options);
        break;

      case 'analyzeTypeahead':
        await analyzeTypeahead(options);
        break;

      case 'fetchPages':
        await fetchPages(options);
        break;

      case 'fetchPageContent':
        await fetchPageContent(options);
        break;

      case 'analyzePages':
        await analyzePages(options);
        break;

      case 'combineContent':
        await combineContent(options);
        break;

      case 'analyzeWikipedia':
        await analyzeWikipedia(options);
        break;

      case 'analyzeComparisons':
        await analyzeComparisons(options);
        break;

      default:
        await fetchAllArticles(options);
        break;
    }
  } catch (error) {
    console.error('Error:', error.message);
    process.exit(1);
  }
}

main();
