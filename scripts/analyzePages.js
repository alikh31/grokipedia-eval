import fs from 'fs';
import path from 'path';
import { readJSON, saveJSON, ensureDirectory } from '../utils/index.js';

const DEFAULT_INPUT_DIR = 'output/pages';
const DEFAULT_OUTPUT_FILE = 'output/pages/_analysis.json';

/**
 * Get all JSON files recursively from directory
 * @param {string} dir - Directory path
 * @param {Array} fileList - Accumulator for file paths
 * @returns {Array<string>} List of file paths
 */
function getAllJsonFiles(dir, fileList = []) {
  const files = fs.readdirSync(dir);

  for (const file of files) {
    const filePath = path.join(dir, file);
    const stat = fs.statSync(filePath);

    if (stat.isDirectory()) {
      getAllJsonFiles(filePath, fileList);
    } else if (file.endsWith('.json') && !file.startsWith('_')) {
      fileList.push(filePath);
    }
  }

  return fileList;
}

/**
 * Analyze page data to extract unique slugs and generate statistics
 * @param {Object} options - Options object
 * @returns {Promise<Object>} Analysis results
 */
export async function analyzePages(options = {}) {
  const {
    inputDir = DEFAULT_INPUT_DIR,
    outputFile = DEFAULT_OUTPUT_FILE
  } = options;

  console.log('Page Data Analysis');
  console.log('==================\n');
  console.log(`Analyzing data from: ${inputDir}\n`);

  // Check if input directory exists
  if (!fs.existsSync(inputDir)) {
    console.error('Error: Input directory does not exist');
    return { success: false, error: 'Input directory not found' };
  }

  // Get all JSON files recursively
  console.log('Scanning for page files...');
  const files = getAllJsonFiles(inputDir);

  if (files.length === 0) {
    console.error('Error: No page files found in directory');
    return { success: false, error: 'No files found' };
  }

  console.log(`Found ${files.length.toLocaleString()} page files to analyze\n`);

  // Data structures for analysis
  const uniqueSlugs = new Map(); // slug -> page data
  const queryStats = new Map(); // query -> stats
  let totalPages = 0;
  let filesProcessed = 0;
  let successfulFetches = 0;
  let failedFetches = 0;
  let notFoundPages = 0;
  let totalContentLength = 0;
  let totalCitations = 0;
  let totalViews = 0;
  let errors = [];

  console.log('Processing files...');

  // Process each file
  for (const file of files) {
    const result = readJSON(file);

    if (!result.success) {
      errors.push({ file, error: result.error });
      continue;
    }

    const pageData = result.data;
    filesProcessed++;
    totalPages++;

    // Extract query from file path
    const relativePath = path.relative(inputDir, file);
    const query = relativePath.split(path.sep)[0];

    // Update query stats
    if (!queryStats.has(query)) {
      queryStats.set(query, {
        query,
        totalPages: 0,
        successful: 0,
        failed: 0,
        notFound: 0,
        totalContentLength: 0,
        totalCitations: 0
      });
    }

    const qStats = queryStats.get(query);
    qStats.totalPages++;

    if (!pageData.success) {
      failedFetches++;
      qStats.failed++;
      continue;
    }

    if (!pageData.found) {
      notFoundPages++;
      qStats.notFound++;
      continue;
    }

    successfulFetches++;
    qStats.successful++;

    const slug = pageData.slug;
    const data = pageData.data;

    // Track content statistics
    const contentLength = data.content ? data.content.length : 0;
    const citationCount = data.citations ? data.citations.length : 0;
    const viewCount = data.stats ? parseInt(data.stats.totalViews) || 0 : 0;

    totalContentLength += contentLength;
    totalCitations += citationCount;
    totalViews += viewCount;

    qStats.totalContentLength += contentLength;
    qStats.totalCitations += citationCount;

    // Store unique slug data
    if (!uniqueSlugs.has(slug)) {
      uniqueSlugs.set(slug, {
        slug,
        title: data.title || slug,
        contentLength,
        citationCount,
        viewCount,
        qualityScore: data.stats ? data.stats.qualityScore : 0,
        hasFixedIssues: data.fixedIssues && data.fixedIssues.length > 0,
        fixedIssuesCount: data.fixedIssues ? data.fixedIssues.length : 0,
        queries: [query]
      });
    } else {
      // Slug appears in multiple queries (duplicate detection)
      uniqueSlugs.get(slug).queries.push(query);
    }

    // Progress indicator
    if (filesProcessed % 1000 === 0) {
      process.stdout.write(`\rProcessed: ${filesProcessed.toLocaleString()}/${files.length.toLocaleString()} files`);
    }
  }

  console.log(`\rProcessed: ${filesProcessed.toLocaleString()}/${files.length.toLocaleString()} files ✓\n`);

  // Calculate derived statistics
  const avgContentLength = successfulFetches > 0 ? Math.round(totalContentLength / successfulFetches) : 0;
  const avgCitations = successfulFetches > 0 ? (totalCitations / successfulFetches).toFixed(1) : 0;
  const avgViews = successfulFetches > 0 ? Math.round(totalViews / successfulFetches) : 0;

  // Find duplicates (slugs in multiple queries)
  const duplicateSlugs = Array.from(uniqueSlugs.values())
    .filter(s => s.queries.length > 1)
    .sort((a, b) => b.queries.length - a.queries.length);

  // Top articles by various metrics
  const topByContentLength = Array.from(uniqueSlugs.values())
    .sort((a, b) => b.contentLength - a.contentLength)
    .slice(0, 20);

  const topByCitations = Array.from(uniqueSlugs.values())
    .sort((a, b) => b.citationCount - a.citationCount)
    .slice(0, 20);

  const topByViews = Array.from(uniqueSlugs.values())
    .sort((a, b) => b.viewCount - a.viewCount)
    .slice(0, 20);

  const articlesWithFixedIssues = Array.from(uniqueSlugs.values())
    .filter(s => s.hasFixedIssues)
    .sort((a, b) => b.fixedIssuesCount - a.fixedIssuesCount)
    .slice(0, 20);

  // Query statistics
  const queryStatsArray = Array.from(queryStats.values())
    .sort((a, b) => a.query.localeCompare(b.query));

  // Generate statistics
  const stats = {
    analysisDate: new Date().toISOString(),
    inputDirectory: inputDir,
    filesProcessed,
    totalPageFiles: files.length,
    errors: errors.length,
    summary: {
      uniqueSlugs: uniqueSlugs.size,
      totalPages,
      successfulFetches,
      failedFetches,
      notFoundPages,
      successRate: `${((successfulFetches / totalPages) * 100).toFixed(2)}%`,
      duplicateSlugs: duplicateSlugs.length,
      duplicatePercentage: `${((duplicateSlugs.length / uniqueSlugs.size) * 100).toFixed(2)}%`,
      totalContentLength,
      averageContentLength: avgContentLength,
      totalCitations,
      averageCitations: parseFloat(avgCitations),
      totalViews,
      averageViews: avgViews,
      articlesWithFixedIssues: articlesWithFixedIssues.length,
      fixedIssuesPercentage: `${((articlesWithFixedIssues.length / uniqueSlugs.size) * 100).toFixed(2)}%`
    },
    contentDistribution: {
      under1KB: Array.from(uniqueSlugs.values()).filter(s => s.contentLength < 1024).length,
      '1KB-10KB': Array.from(uniqueSlugs.values()).filter(s => s.contentLength >= 1024 && s.contentLength < 10240).length,
      '10KB-50KB': Array.from(uniqueSlugs.values()).filter(s => s.contentLength >= 10240 && s.contentLength < 51200).length,
      '50KB-100KB': Array.from(uniqueSlugs.values()).filter(s => s.contentLength >= 51200 && s.contentLength < 102400).length,
      over100KB: Array.from(uniqueSlugs.values()).filter(s => s.contentLength >= 102400).length
    },
    citationDistribution: {
      noCitations: Array.from(uniqueSlugs.values()).filter(s => s.citationCount === 0).length,
      '1-10': Array.from(uniqueSlugs.values()).filter(s => s.citationCount >= 1 && s.citationCount <= 10).length,
      '11-50': Array.from(uniqueSlugs.values()).filter(s => s.citationCount >= 11 && s.citationCount <= 50).length,
      '51-100': Array.from(uniqueSlugs.values()).filter(s => s.citationCount >= 51 && s.citationCount <= 100).length,
      over100: Array.from(uniqueSlugs.values()).filter(s => s.citationCount > 100).length
    },
    topArticlesByContentLength: topByContentLength.map(s => ({
      slug: s.slug,
      title: s.title,
      contentLength: s.contentLength,
      citationCount: s.citationCount,
      queries: s.queries.slice(0, 5)
    })),
    topArticlesByCitations: topByCitations.map(s => ({
      slug: s.slug,
      title: s.title,
      citationCount: s.citationCount,
      contentLength: s.contentLength,
      queries: s.queries.slice(0, 5)
    })),
    topArticlesByViews: topByViews.map(s => ({
      slug: s.slug,
      title: s.title,
      viewCount: s.viewCount,
      contentLength: s.contentLength,
      citationCount: s.citationCount,
      queries: s.queries.slice(0, 5)
    })),
    topDuplicateSlugs: duplicateSlugs.slice(0, 20).map(s => ({
      slug: s.slug,
      title: s.title,
      appearanceCount: s.queries.length,
      contentLength: s.contentLength,
      citationCount: s.citationCount,
      queries: s.queries.slice(0, 10)
    })),
    articlesWithFixedIssues: articlesWithFixedIssues.map(s => ({
      slug: s.slug,
      title: s.title,
      fixedIssuesCount: s.fixedIssuesCount,
      contentLength: s.contentLength,
      queries: s.queries.slice(0, 5)
    })),
    queryStatistics: queryStatsArray,
    errors: errors.length > 0 ? errors : undefined
  };

  // Display summary
  console.log('Analysis Complete!\n');
  console.log('Summary Statistics:');
  console.log('-------------------');
  console.log(`Files processed: ${filesProcessed.toLocaleString()}`);
  console.log(`Total page files: ${totalPages.toLocaleString()}`);
  console.log(`Unique slugs: ${uniqueSlugs.size.toLocaleString()}`);
  console.log(`Successful fetches: ${successfulFetches.toLocaleString()} (${stats.summary.successRate})`);
  console.log(`Failed fetches: ${failedFetches.toLocaleString()}`);
  console.log(`Not found: ${notFoundPages.toLocaleString()}`);

  console.log(`\nContent Statistics:`);
  console.log(`Total content: ${(totalContentLength / 1024 / 1024).toFixed(2)} MB`);
  console.log(`Average content length: ${avgContentLength.toLocaleString()} characters`);
  console.log(`Total citations: ${totalCitations.toLocaleString()}`);
  console.log(`Average citations per article: ${avgCitations}`);
  console.log(`Total views: ${totalViews.toLocaleString()}`);
  console.log(`Average views per article: ${avgViews.toLocaleString()}`);

  console.log(`\nDuplicate Analysis:`);
  console.log(`Slugs in multiple queries: ${duplicateSlugs.length.toLocaleString()} (${stats.summary.duplicatePercentage})`);

  if (duplicateSlugs.length > 0) {
    console.log(`Most duplicated slug:`);
    console.log(`  ${duplicateSlugs[0].title} - appears in ${duplicateSlugs[0].queries.length} queries`);
  }

  console.log(`\nQuality Analysis:`);
  console.log(`Articles with fixed issues: ${articlesWithFixedIssues.length.toLocaleString()} (${stats.summary.fixedIssuesPercentage})`);

  if (topByContentLength.length > 0) {
    console.log(`\nLongest article:`);
    console.log(`  ${topByContentLength[0].title} - ${(topByContentLength[0].contentLength / 1024).toFixed(2)} KB`);
  }

  if (topByCitations.length > 0) {
    console.log(`\nMost cited article:`);
    console.log(`  ${topByCitations[0].title} - ${topByCitations[0].citationCount} citations`);
  }

  if (topByViews.length > 0) {
    console.log(`\nMost viewed article:`);
    console.log(`  ${topByViews[0].title} - ${topByViews[0].viewCount.toLocaleString()} views`);
  }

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
