import path from 'path';
import { listFiles, readJSON, saveJSON } from '../utils/index.js';

const DEFAULT_INPUT_DIR = 'output/typeahead';
const DEFAULT_OUTPUT_FILE = 'output/typeahead/_analysis.json';

/**
 * Analyze typeahead data to extract unique slugs and generate statistics
 * @param {Object} options - Options object
 * @returns {Promise<Object>} Analysis results
 */
export async function analyzeTypeahead(options = {}) {
  const {
    inputDir = DEFAULT_INPUT_DIR,
    outputFile = DEFAULT_OUTPUT_FILE
  } = options;

  console.log('Typeahead Data Analysis');
  console.log('======================\n');
  console.log(`Analyzing data from: ${inputDir}\n`);

  // Get all JSON files except summary and analysis files
  const files = listFiles(inputDir, '.json')
    .filter(f => !f.startsWith('_'));

  if (files.length === 0) {
    console.error('Error: No query files found in directory');
    return { success: false, error: 'No files found' };
  }

  console.log(`Found ${files.length} query files to analyze\n`);

  // Data structures for analysis
  const uniqueSlugs = new Map(); // slug -> {title, viewCount, queries: []}
  const queryStats = [];
  let totalArticles = 0;
  let filesProcessed = 0;
  let errors = [];

  console.log('Processing files...');

  // Process each file
  for (const file of files) {
    const filePath = path.join(inputDir, file);
    const result = readJSON(filePath);

    if (!result.success) {
      errors.push({ file, error: result.error });
      continue;
    }

    const data = result.data;

    if (!data.success || !data.results) {
      errors.push({ file, error: 'Invalid data structure' });
      continue;
    }

    const query = data.query;
    const results = data.results;
    const resultCount = results.length;

    totalArticles += resultCount;
    filesProcessed++;

    // Track query stats
    queryStats.push({
      query,
      resultCount,
      searchTimeMs: data.searchTimeMs
    });

    // Process each article
    for (const article of results) {
      const slug = article.slug;

      if (!uniqueSlugs.has(slug)) {
        uniqueSlugs.set(slug, {
          slug,
          title: article.title,
          viewCount: parseInt(article.viewCount) || 0,
          queries: [query]
        });
      } else {
        // Article appears in multiple queries
        uniqueSlugs.get(slug).queries.push(query);
      }
    }

    // Progress indicator
    if (filesProcessed % 100 === 0) {
      process.stdout.write(`\rProcessed: ${filesProcessed}/${files.length} files`);
    }
  }

  console.log(`\rProcessed: ${filesProcessed}/${files.length} files ✓\n`);

  // Sort queries by result count
  queryStats.sort((a, b) => b.resultCount - a.resultCount);

  // Find articles that appear in multiple queries
  const duplicateArticles = Array.from(uniqueSlugs.values())
    .filter(a => a.queries.length > 1)
    .sort((a, b) => b.queries.length - a.queries.length);

  // Get top articles by view count
  const topArticles = Array.from(uniqueSlugs.values())
    .sort((a, b) => b.viewCount - a.viewCount)
    .slice(0, 20);

  // Calculate daily average views distribution
  // Assuming viewCount is for 30 days (typical analytics window)
  const viewBuckets = [
    { label: '0-10 views/day', min: 0, max: 10, count: 0 },
    { label: '10-50 views/day', min: 10, max: 50, count: 0 },
    { label: '50-100 views/day', min: 50, max: 100, count: 0 },
    { label: '100-500 views/day', min: 100, max: 500, count: 0 },
    { label: '500-1K views/day', min: 500, max: 1000, count: 0 },
    { label: '1K-5K views/day', min: 1000, max: 5000, count: 0 },
    { label: '5K-10K views/day', min: 5000, max: 10000, count: 0 },
    { label: '10K-50K views/day', min: 10000, max: 50000, count: 0 },
    { label: '50K-100K views/day', min: 50000, max: 100000, count: 0 },
    { label: '100K+ views/day', min: 100000, max: Infinity, count: 0 }
  ];

  // Calculate daily average views for each article (viewCount / 30 days)
  const articlesWithDailyViews = Array.from(uniqueSlugs.values()).map(article => ({
    ...article,
    dailyAvgViews: article.viewCount / 30
  }));

  // Count articles in each bucket
  for (const article of articlesWithDailyViews) {
    for (const bucket of viewBuckets) {
      if (article.dailyAvgViews >= bucket.min && article.dailyAvgViews < bucket.max) {
        bucket.count++;
        break;
      }
    }
  }

  // Calculate percentages
  const viewDistribution = viewBuckets.map(bucket => ({
    range: bucket.label,
    count: bucket.count,
    percentage: ((bucket.count / uniqueSlugs.size) * 100).toFixed(2) + '%'
  }));

  // Generate statistics
  const stats = {
    analysisDate: new Date().toISOString(),
    inputDirectory: inputDir,
    filesProcessed,
    totalQueryFiles: files.length,
    errors: errors.length,
    summary: {
      uniqueArticles: uniqueSlugs.size,
      totalArticleResults: totalArticles,
      averageResultsPerQuery: (totalArticles / filesProcessed).toFixed(2),
      duplicateArticles: duplicateArticles.length,
      duplicatePercentage: ((duplicateArticles.length / uniqueSlugs.size) * 100).toFixed(2) + '%'
    },
    queriesWithMostResults: queryStats.slice(0, 10).map(q => ({
      query: q.query,
      resultCount: q.resultCount
    })),
    queriesWithLeastResults: queryStats.slice(-10).reverse().map(q => ({
      query: q.query,
      resultCount: q.resultCount
    })),
    topDuplicateArticles: duplicateArticles.slice(0, 20).map(a => ({
      slug: a.slug,
      title: a.title,
      appearanceCount: a.queries.length,
      queries: a.queries.slice(0, 10) // Limit to first 10 queries
    })),
    topArticlesByViewCount: topArticles.map(a => ({
      slug: a.slug,
      title: a.title,
      viewCount: a.viewCount,
      dailyAvgViews: (a.viewCount / 30).toFixed(2),
      appearanceCount: a.queries.length
    })),
    dailyViewsDistribution: viewDistribution,
    errors: errors.length > 0 ? errors : undefined
  };

  // Display summary
  console.log('Analysis Complete!\n');
  console.log('Summary Statistics:');
  console.log('-------------------');
  console.log(`Files processed: ${filesProcessed}`);
  console.log(`Total article results: ${totalArticles.toLocaleString()}`);
  console.log(`Unique articles (slugs): ${uniqueSlugs.size.toLocaleString()}`);
  console.log(`Average results per query: ${stats.summary.averageResultsPerQuery}`);
  console.log(`\nDuplicate Analysis:`);
  console.log(`Articles in multiple queries: ${duplicateArticles.length.toLocaleString()} (${stats.summary.duplicatePercentage})`);

  if (duplicateArticles.length > 0) {
    console.log(`\nMost duplicated article:`);
    console.log(`  ${duplicateArticles[0].title} - appears in ${duplicateArticles[0].queries.length} queries`);
  }

  console.log(`\nQueries with most results:`);
  queryStats.slice(0, 5).forEach((q, i) => {
    console.log(`  ${i + 1}. ${q.query}: ${q.resultCount.toLocaleString()} articles`);
  });

  console.log(`\nTop article by views:`);
  if (topArticles.length > 0) {
    const dailyAvg = (topArticles[0].viewCount / 30).toFixed(0);
    console.log(`  ${topArticles[0].title} - ${topArticles[0].viewCount.toLocaleString()} views (${dailyAvg}/day avg)`);
  }

  console.log(`\nDaily Views Distribution:`);
  console.log('------------------------');
  viewDistribution.forEach(bucket => {
    const barLength = Math.ceil((parseFloat(bucket.percentage) / 100) * 40);
    const bar = '█'.repeat(barLength);
    console.log(`  ${bucket.range.padEnd(20)} ${bucket.count.toLocaleString().padStart(8)} (${bucket.percentage.padStart(6)}) ${bar}`);
  });

  if (errors.length > 0) {
    console.log(`\n⚠ Errors: ${errors.length} files had errors`);
  }

  // Save analysis report
  console.log(`\nSaving analysis report to: ${outputFile}`);
  const saveResult = saveJSON(outputFile, stats);

  if (saveResult.success) {
    console.log('✓ Analysis report saved successfully\n');
  } else {
    console.error('✗ Failed to save analysis report\n');
  }

  return {
    success: true,
    stats,
    outputFile
  };
}
