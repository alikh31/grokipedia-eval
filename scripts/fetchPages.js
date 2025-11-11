import path from 'path';
import { fetchPageContent } from '../services/grokipedia/page.js';
import { readJSON, saveJSON, ensureDirectory, executeParallel } from '../utils/index.js';

const DEFAULT_INPUT_FILE = 'output/typeahead/_analysis.json';
const DEFAULT_OUTPUT_DIR = 'output/pages';
const DEFAULT_CONCURRENCY = 5; // Lower concurrency for page fetching
const DEFAULT_LIMIT = null; // Fetch all by default

/**
 * Save page content to file
 * @param {string} slug - Article slug
 * @param {Object} data - Page data
 * @param {string} outputDir - Output directory
 * @returns {Object} Save result
 */
function savePageContent(slug, data, outputDir) {
  const fileName = `${slug}.json`;
  const filePath = path.join(outputDir, fileName);

  const result = saveJSON(filePath, data);

  if (result.success) {
    return { success: true, filePath };
  } else {
    return { success: false, error: result.error };
  }
}

/**
 * Fetch and save a single page
 * @param {string} slug - Article slug
 * @param {string} outputDir - Output directory
 * @returns {Promise<Object>} Result object
 */
async function fetchAndSavePage(slug, outputDir) {
  const data = await fetchPageContent(slug);
  const saveResult = savePageContent(slug, data, outputDir);

  return {
    slug,
    success: data.success && saveResult.success,
    hasContent: data.markdown && data.markdown.length > 0,
    contentLength: data.markdown ? data.markdown.length : 0,
    filePath: saveResult.filePath,
    error: data.error || saveResult.error
  };
}

/**
 * Fetch page content for unique articles from analysis
 * @param {Object} options - Options object
 * @returns {Promise<Object>} Results
 */
export async function fetchPages(options = {}) {
  const {
    inputFile = DEFAULT_INPUT_FILE,
    outputDir = DEFAULT_OUTPUT_DIR,
    concurrency = DEFAULT_CONCURRENCY,
    limit = DEFAULT_LIMIT
  } = options;

  console.log('Fetch Grokipedia Page Content');
  console.log('============================\n');

  // Read analysis file to get unique slugs
  console.log(`Reading analysis from: ${inputFile}`);
  const analysisResult = readJSON(inputFile);

  if (!analysisResult.success) {
    console.error('Error: Could not read analysis file');
    return { success: false, error: analysisResult.error };
  }

  const analysis = analysisResult.data;
  const uniqueArticles = analysis.summary.uniqueArticles;

  console.log(`Found ${uniqueArticles.toLocaleString()} unique articles\n`);

  // Extract slugs from topDuplicateArticles and topArticlesByViewCount
  // We'll need to read the actual typeahead files to get all unique slugs
  // For now, let's start with top articles
  const slugs = new Set();

  // Add top duplicate articles
  if (analysis.topDuplicateArticles) {
    analysis.topDuplicateArticles.forEach(article => {
      slugs.add(article.slug);
    });
  }

  // Add top articles by view count
  if (analysis.topArticlesByViewCount) {
    analysis.topArticlesByViewCount.forEach(article => {
      slugs.add(article.slug);
    });
  }

  const slugArray = Array.from(slugs);
  const totalToFetch = limit ? Math.min(limit, slugArray.length) : slugArray.length;
  const slugsToFetch = slugArray.slice(0, totalToFetch);

  console.log(`Fetching content for ${slugsToFetch.length} articles`);
  console.log(`Concurrency: ${concurrency}`);
  console.log(`Output directory: ${outputDir}\n`);

  // Ensure output directory exists
  ensureDirectory(outputDir);

  // Track progress
  const startTime = Date.now();
  let completed = 0;
  let successful = 0;
  let failed = 0;
  let totalContentLength = 0;

  const onProgress = (progress) => {
    completed = progress.completed;
    const result = progress.result;

    if (result.success) {
      successful++;
      if (result.hasContent) {
        totalContentLength += result.contentLength;
      }
    } else {
      failed++;
    }

    const elapsed = ((Date.now() - startTime) / 1000).toFixed(1);
    const rate = (completed / (Date.now() - startTime) * 1000).toFixed(2);

    process.stdout.write(
      `\rProgress: ${completed}/${slugsToFetch.length} ` +
      `(${progress.percentage}%) | ` +
      `Success: ${successful} | ` +
      `Failed: ${failed} | ` +
      `Rate: ${rate} pages/s | ` +
      `Elapsed: ${elapsed}s`
    );
  };

  // Create tasks
  const tasks = slugsToFetch.map(slug => {
    return () => fetchAndSavePage(slug, outputDir);
  });

  // Execute with concurrency control
  const results = await executeParallel(tasks, concurrency, onProgress);

  console.log('\n\nFetch Complete!\n');

  // Calculate statistics
  const endTime = Date.now();
  const duration = ((endTime - startTime) / 1000).toFixed(2);
  const avgContentLength = successful > 0 ? Math.round(totalContentLength / successful) : 0;

  const stats = {
    timestamp: new Date().toISOString(),
    inputFile,
    outputDir,
    concurrency,
    summary: {
      totalArticles: slugsToFetch.length,
      successful,
      failed,
      successRate: `${((successful / slugsToFetch.length) * 100).toFixed(2)}%`,
      totalContentLength,
      averageContentLength: avgContentLength,
      durationSeconds: parseFloat(duration),
      pagesPerSecond: (slugsToFetch.length / parseFloat(duration)).toFixed(2)
    },
    articles: results.map(r => ({
      slug: r.slug,
      success: r.success,
      hasContent: r.hasContent,
      contentLength: r.contentLength,
      error: r.error
    }))
  };

  // Save summary
  const summaryPath = path.join(outputDir, '_summary.json');
  saveJSON(summaryPath, stats);

  console.log('Summary Statistics:');
  console.log('-------------------');
  console.log(`Total articles: ${slugsToFetch.length}`);
  console.log(`Successful: ${successful}`);
  console.log(`Failed: ${failed}`);
  console.log(`Success rate: ${stats.summary.successRate}`);
  console.log(`Average content length: ${avgContentLength.toLocaleString()} characters`);
  console.log(`Duration: ${duration}s`);
  console.log(`Rate: ${stats.summary.pagesPerSecond} pages/s`);
  console.log(`\nSummary saved to: ${summaryPath}\n`);

  return {
    success: true,
    stats,
    summaryPath
  };
}
