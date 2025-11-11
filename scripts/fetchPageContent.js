import path from 'path';
import { fetchPage } from '../services/grokipedia/api.js';
import { readJSON, saveJSON, ensureDirectory, executeParallel, listFiles } from '../utils/index.js';

const DEFAULT_INPUT_DIR = 'output/typeahead';
const DEFAULT_OUTPUT_DIR = 'output/pages';
const DEFAULT_CONCURRENCY = 100;

/**
 * Save page content to file
 * @param {string} query - Query that found this article
 * @param {string} slug - Article slug
 * @param {Object} data - Page data
 * @param {string} outputDir - Output directory
 * @returns {Object} Save result
 */
function savePageData(query, slug, data, outputDir) {
  const queryDir = path.join(outputDir, query);
  ensureDirectory(queryDir);

  const fileName = `${slug}.json`;
  const filePath = path.join(queryDir, fileName);

  const result = saveJSON(filePath, data);

  if (result.success) {
    return { success: true, filePath };
  } else {
    return { success: false, error: result.error };
  }
}

/**
 * Fetch and save a single page
 * @param {string} query - Query that found this article
 * @param {string} slug - Article slug
 * @param {string} outputDir - Output directory
 * @returns {Promise<Object>} Result object
 */
async function fetchAndSavePage(query, slug, outputDir) {
  const data = await fetchPage(slug, {
    includeContent: true,
    validateLinks: false
  });

  const saveResult = savePageData(query, slug, data, outputDir);

  return {
    query,
    slug,
    success: data.success && saveResult.success,
    found: data.found,
    hasContent: data.data.content && data.data.content.length > 0,
    contentLength: data.data.content ? data.data.content.length : 0,
    citationCount: data.data.citations ? data.data.citations.length : 0,
    filePath: saveResult.filePath,
    error: data.error || saveResult.error
  };
}

/**
 * Extract unique slugs from typeahead results
 * @param {string} inputDir - Input directory
 * @param {Array<string>} queries - Queries to process
 * @returns {Map} Map of slug -> queries that found it
 */
function extractUniqueSlugs(inputDir, queries) {
  const slugToQueries = new Map(); // slug -> [query1, query2, ...]
  let totalArticles = 0;
  let filesWithErrors = 0;

  console.log('Extracting unique slugs from typeahead results...\n');

  for (const query of queries) {
    const filePath = path.join(inputDir, `${query}.json`);
    const result = readJSON(filePath);

    if (!result.success) {
      filesWithErrors++;
      console.error(`Error reading ${query}.json:`, result.error);
      continue;
    }

    const data = result.data;
    if (!data.success || !data.results) {
      filesWithErrors++;
      continue;
    }

    const results = data.results;
    totalArticles += results.length;

    for (const article of results) {
      const slug = article.slug;

      if (!slugToQueries.has(slug)) {
        slugToQueries.set(slug, [query]);
      } else {
        slugToQueries.get(slug).push(query);
      }
    }

    if ((queries.indexOf(query) + 1) % 100 === 0) {
      process.stdout.write(`\rScanned: ${queries.indexOf(query) + 1}/${queries.length} queries`);
    }
  }

  console.log(`\rScanned: ${queries.length}/${queries.length} queries ✓`);
  console.log(`\nFound ${slugToQueries.size.toLocaleString()} unique slugs from ${totalArticles.toLocaleString()} total articles`);

  if (filesWithErrors > 0) {
    console.log(`⚠ ${filesWithErrors} files had errors\n`);
  }

  return slugToQueries;
}

/**
 * Fetch page content for articles from typeahead results
 * @param {Object} options - Options object
 * @returns {Promise<Object>} Results
 */
export async function fetchPageContent(options = {}) {
  const {
    inputDir = DEFAULT_INPUT_DIR,
    outputDir = DEFAULT_OUTPUT_DIR,
    concurrency = DEFAULT_CONCURRENCY,
    range = null
  } = options;

  console.log('Fetch Grokipedia Page Content');
  console.log('=============================\n');
  console.log(`Input directory: ${inputDir}`);
  console.log(`Output directory: ${outputDir}`);
  console.log(`Concurrency: ${concurrency}\n`);

  // Get all query files
  const queryFiles = listFiles(inputDir, '.json')
    .filter(f => !f.startsWith('_'))
    .map(f => f.replace('.json', ''));

  if (queryFiles.length === 0) {
    console.error('Error: No query files found in input directory');
    return { success: false, error: 'No files found' };
  }

  // Filter by range if provided
  let queries = queryFiles;
  if (range && range.start && range.end) {
    const startIndex = queryFiles.indexOf(range.start);
    const endIndex = queryFiles.indexOf(range.end);

    if (startIndex === -1 || endIndex === -1) {
      console.error(`Error: Range ${range.start}-${range.end} not found in query files`);
      return { success: false, error: 'Invalid range' };
    }

    queries = queryFiles.slice(startIndex, endIndex + 1);
    console.log(`Processing range: ${range.start}-${range.end} (${queries.length} queries)\n`);
  } else {
    console.log(`Processing all queries: ${queries.length} total\n`);
  }

  // Extract unique slugs and track which queries found them
  const slugToQueries = extractUniqueSlugs(inputDir, queries);

  // Create tasks for each unique slug
  // We'll fetch each slug once and save it to the directory of the first query that found it
  const slugs = Array.from(slugToQueries.keys());
  console.log(`\nFetching content for ${slugs.length.toLocaleString()} unique articles...\n`);

  // Track progress
  const startTime = Date.now();
  let completed = 0;
  let successful = 0;
  let failed = 0;
  let notFound = 0;
  let totalContentLength = 0;
  let totalCitations = 0;

  const onProgress = (progress) => {
    completed = progress.completed;
    const result = progress.result;

    if (result.success) {
      successful++;
      if (result.hasContent) {
        totalContentLength += result.contentLength;
        totalCitations += result.citationCount;
      }
      if (!result.found) {
        notFound++;
      }
    } else {
      failed++;
    }

    const elapsed = ((Date.now() - startTime) / 1000).toFixed(1);
    const rate = (completed / (Date.now() - startTime) * 1000).toFixed(2);

    process.stdout.write(
      `\rProgress: ${completed}/${slugs.length} ` +
      `(${progress.percentage}%) | ` +
      `Success: ${successful} | ` +
      `Failed: ${failed} | ` +
      `Not Found: ${notFound} | ` +
      `Rate: ${rate} pages/s | ` +
      `Elapsed: ${elapsed}s`
    );
  };

  // Create tasks - use the first query that found each slug for directory organization
  const tasks = slugs.map(slug => {
    const firstQuery = slugToQueries.get(slug)[0];
    return () => fetchAndSavePage(firstQuery, slug, outputDir);
  });

  // Execute with concurrency control
  const results = await executeParallel(tasks, concurrency, onProgress);

  console.log('\n\nFetch Complete!\n');

  // Calculate statistics
  const endTime = Date.now();
  const duration = ((endTime - startTime) / 1000).toFixed(2);
  const avgContentLength = successful > 0 ? Math.round(totalContentLength / successful) : 0;
  const avgCitations = successful > 0 ? (totalCitations / successful).toFixed(1) : 0;

  // Group results by query for summary
  const resultsByQuery = new Map();
  for (const result of results) {
    if (!resultsByQuery.has(result.query)) {
      resultsByQuery.set(result.query, []);
    }
    resultsByQuery.get(result.query).push(result);
  }

  const querySummary = Array.from(resultsByQuery.entries()).map(([query, queryResults]) => ({
    query,
    total: queryResults.length,
    successful: queryResults.filter(r => r.success).length,
    failed: queryResults.filter(r => !r.success).length,
    notFound: queryResults.filter(r => !r.found).length
  }));

  const stats = {
    timestamp: new Date().toISOString(),
    inputDir,
    outputDir,
    concurrency,
    range: range ? `${range.start}-${range.end}` : 'all',
    summary: {
      uniqueSlugs: slugs.length,
      successful,
      failed,
      notFound,
      successRate: `${((successful / slugs.length) * 100).toFixed(2)}%`,
      totalContentLength,
      averageContentLength: avgContentLength,
      totalCitations,
      averageCitations: parseFloat(avgCitations),
      durationSeconds: parseFloat(duration),
      pagesPerSecond: (slugs.length / parseFloat(duration)).toFixed(2)
    },
    querySummary: querySummary.sort((a, b) => a.query.localeCompare(b.query)),
    failedArticles: results.filter(r => !r.success).map(r => ({
      slug: r.slug,
      query: r.query,
      error: r.error
    })),
    notFoundArticles: results.filter(r => !r.found).map(r => ({
      slug: r.slug,
      query: r.query
    }))
  };

  // Save summary
  const summaryPath = path.join(outputDir, '_summary.json');
  saveJSON(summaryPath, stats);

  console.log('Summary Statistics:');
  console.log('-------------------');
  console.log(`Unique slugs processed: ${slugs.length.toLocaleString()}`);
  console.log(`Successful: ${successful.toLocaleString()}`);
  console.log(`Failed: ${failed.toLocaleString()}`);
  console.log(`Not found: ${notFound.toLocaleString()}`);
  console.log(`Success rate: ${stats.summary.successRate}`);
  console.log(`Average content length: ${avgContentLength.toLocaleString()} characters`);
  console.log(`Average citations: ${avgCitations}`);
  console.log(`Duration: ${duration}s`);
  console.log(`Rate: ${stats.summary.pagesPerSecond} pages/s`);
  console.log(`\nSummary saved to: ${summaryPath}\n`);

  return {
    success: true,
    stats,
    summaryPath
  };
}
