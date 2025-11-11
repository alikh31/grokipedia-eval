import path from 'path';
import { generateQueryCombinations, generateCustomCombinations, executeParallel, saveJSON } from '../utils/index.js';
import { fetchTypeahead } from '../services/grokipedia/api.js';

const CONCURRENCY = 10; // Number of parallel requests
const OUTPUT_DIR = 'output/typeahead';
const DEFAULT_LIMIT = 10000;

/**
 * Save query results to file
 * @param {string} query - The query string
 * @param {Object} data - The data to save
 * @param {string} outputDir - Output directory path
 */
async function saveQueryResult(query, data, outputDir) {
  const filePath = path.join(outputDir, `${query}.json`);
  return saveJSON(filePath, data);
}

/**
 * Fetch and save typeahead results for a query
 * @param {string} query - The search query
 * @param {Object} options - Options object
 * @returns {Promise<Object>} Result object
 */
async function fetchAndSave(query, options = {}) {
  const { limit = DEFAULT_LIMIT, outputDir = OUTPUT_DIR } = options;

  const data = await fetchTypeahead(query, limit);
  const saveResult = await saveQueryResult(query, data, outputDir);

  return {
    query,
    success: data.success && saveResult.success,
    resultCount: data.results.length,
    filePath: saveResult.filePath,
    error: data.error || saveResult.error
  };
}

/**
 * Main function to fetch all articles with parallel execution
 */
export async function fetchAllArticles(options = {}) {
  const {
    concurrency = CONCURRENCY,
    outputDir = OUTPUT_DIR,
    range = null
  } = options;

  // Generate combinations based on range or use full set
  let combinations;
  if (range && range.start && range.end) {
    combinations = generateCustomCombinations(range.start, range.end);
    console.log(`Using custom range: ${range.start} to ${range.end}`);
  } else {
    combinations = generateQueryCombinations();
    console.log('Using full range: aa to zz');
  }

  const stats = {
    totalQueries: combinations.length,
    successfulQueries: 0,
    failedQueries: 0,
    totalArticles: 0,
    startTime: new Date().toISOString(),
    concurrency,
    range: range ? `${range.start}-${range.end}` : 'aa-zz'
  };

  console.log(`Starting to fetch articles for ${combinations.length} query combinations...`);
  console.log(`Using ${concurrency} parallel requests`);
  console.log(`Results will be saved to: ${outputDir}/\n`);

  // Create tasks array
  const tasks = combinations.map(query => {
    return () => fetchAndSave(query, { outputDir });
  });

  // Progress tracking
  const onProgress = (progress) => {
    const { completed, total, percentage, result } = progress;

    if (result.success) {
      stats.successfulQueries++;
      stats.totalArticles += result.resultCount;
    } else {
      stats.failedQueries++;
    }

    process.stdout.write(
      `\rProgress: ${completed}/${total} (${percentage}%) - ` +
      `Query: ${result.query} (${result.resultCount} articles) - ` +
      `Success: ${stats.successfulQueries} | Failed: ${stats.failedQueries}    `
    );
  };

  try {
    // Execute all tasks with parallel queue
    await executeParallel(tasks, concurrency, onProgress);

    stats.endTime = new Date().toISOString();

    console.log('\n\nFetch complete!');
    console.log('Statistics:');
    console.log(`  Total queries: ${stats.totalQueries}`);
    console.log(`  Successful: ${stats.successfulQueries}`);
    console.log(`  Failed: ${stats.failedQueries}`);
    console.log(`  Total articles found: ${stats.totalArticles}`);
    console.log(`  Concurrency: ${stats.concurrency}`);

    // Save summary stats
    const summaryPath = path.join(outputDir, '_summary.json');
    saveJSON(summaryPath, stats);
    console.log(`\nSummary saved to: ${summaryPath}`);
    console.log(`Individual query results saved to: ${outputDir}/`);

    return stats;
  } catch (error) {
    console.error('\n\nError during fetch:', error);
    throw error;
  }
}
