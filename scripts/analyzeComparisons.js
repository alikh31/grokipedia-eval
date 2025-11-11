import fs from 'fs';
import path from 'path';
import { readJSON, saveJSON, ensureDirectory } from '../utils/index.js';
import { callOllama } from '../services/ollama/client.js';
import { createFactComparePrompt } from '../services/ollama/prompts/factCompare.js';
import { config } from '../config.js';

const DEFAULT_COMBINED_DIR = 'output/combined';
const DEFAULT_OUTPUT_DIR = 'output/analysis';

/**
 * Analyze a single combined file
 * @param {string} filePath - Path to combined file
 * @param {string} title - Article title
 * @param {string} query - Query directory
 * @param {Object} options - Options
 * @returns {Promise<Object>} Analysis result
 */
async function analyzeCombinedFile(filePath, title, query, timestamp, options = {}) {
  const { outputDir = DEFAULT_OUTPUT_DIR } = options;

  console.log(`\nAnalyzing: "${title}"`);

  // Read combined file
  const result = readJSON(filePath);
  if (!result.success) {
    console.log(`✗ Failed to read: ${filePath}`);
    return { success: false, title, error: 'Failed to read file' };
  }

  const combinedData = result.data;

  // Check if both Wikipedia and Grokipedia content exist
  if (!combinedData.wikipedia?.found || !combinedData.grokipedia?.found) {
    console.log(`⊘ Skipped: Missing content (wiki: ${combinedData.wikipedia?.found}, grok: ${combinedData.grokipedia?.found})`);
    return { success: false, title, error: 'Missing content' };
  }

  // Create prompt using template
  const prompt = createFactComparePrompt({
    wikipediaTitle: combinedData.wikipedia?.title || 'Unknown',
    wikipediaContent: combinedData.wikipedia?.content || '',
    grokTitle: combinedData.grokipedia?.title || 'Unknown',
    grokContent: combinedData.grokipedia?.content || ''
  });

  // Call Ollama
  let analysis;
  try {
    analysis = await callOllama(prompt, options);
  } catch (error) {
    console.log(`✗ Ollama error: ${error.message}`);
    return { success: false, title, error: error.message };
  }

  // Prepare output data with combined metadata and analysis
  const outputData = {
    combined: {
      wikipedia: combinedData.wikipedia,
      grokipedia: combinedData.grokipedia
    },
    analysis: analysis
  };

  // Save analysis with timestamp directory structure: output/analysis/{timestamp}/{query}/{file}.json
  const queryOutputDir = path.join(outputDir, timestamp, query.toLowerCase());
  ensureDirectory(queryOutputDir);

  const outputFile = path.join(queryOutputDir, `${path.basename(filePath)}`);
  const saveResult = saveJSON(outputFile, outputData);

  if (saveResult.success) {
    console.log(`✓ Saved analysis to: ${outputFile}`);
  } else {
    console.log(`✗ Failed to save: ${outputFile}`);
  }

  return {
    success: saveResult.success,
    title,
    outputFile,
    alignment_status: analysis.entity_alignment?.alignment_status,
    metrics: analysis.metrics_summary
  };
}

/**
 * Analyze comparisons from combined files
 * @param {Object} options - Options
 */
export async function analyzeComparisons(options = {}) {
  const {
    query,
    page,
    range,
    combinedDir = DEFAULT_COMBINED_DIR,
    outputDir = DEFAULT_OUTPUT_DIR,
    concurrency = 3, // Process 3 at a time by default
    limit,
    limitPerQuery,
    sortByViews = false,
    minDailyViews,
    maxDailyViews
  } = options;

  console.log('Analyze Wikipedia vs Grokipedia Comparisons');
  console.log('==========================================\n');
  console.log(`Ollama: ${options.ollamaBaseUrl || config.ollama.baseUrl}`);
  console.log(`Model: ${options.ollamaModel || config.ollama.model}`);
  if (minDailyViews !== undefined || maxDailyViews !== undefined) {
    console.log(`Daily views filter: ${minDailyViews || 0} - ${maxDailyViews || '∞'}`);
  }
  console.log();

  // Generate timestamp for this analysis run
  const timestamp = new Date().toISOString().replace(/:/g, '-').replace(/\..+/, '');
  console.log(`Timestamp: ${timestamp}\n`);

  // If page is specified, query must also be specified
  if (page && !query) {
    console.error('Error: --page requires --query to be specified');
    return { success: false, error: 'Page specified without query' };
  }

  // Determine queries to process
  let queries = [];
  if (range) {
    const { start, end } = range;
    const startCode = (start.charCodeAt(0) - 97) * 26 + (start.charCodeAt(1) - 97);
    const endCode = (end.charCodeAt(0) - 97) * 26 + (end.charCodeAt(1) - 97);

    for (let code = startCode; code <= endCode; code++) {
      const first = String.fromCharCode(97 + Math.floor(code / 26));
      const second = String.fromCharCode(97 + (code % 26));
      queries.push(first + second);
    }
  } else if (query) {
    queries = [query.toLowerCase()];
  } else {
    console.error('Error: Must specify --query or --range');
    return { success: false, error: 'No query specified' };
  }

  console.log(`Processing ${queries.length} queries: ${queries.slice(0, 5).join(', ')}${queries.length > 5 ? '...' : ''}\n`);

  // Collect all files to process
  const filesToProcess = [];
  for (const q of queries) {
    const queryDir = path.join(combinedDir, q.toLowerCase());
    if (!fs.existsSync(queryDir)) {
      console.log(`⊘ Skipped query "${q}": directory not found`);
      continue;
    }

    // If a specific page is requested, only process that file
    if (page) {
      const pageFile = `${page}.json`;
      const pagePath = path.join(queryDir, pageFile);
      if (fs.existsSync(pagePath)) {
        filesToProcess.push({
          path: pagePath,
          title: page,
          query: q
        });
      } else {
        console.log(`⊘ Page "${page}" not found in query "${q}"`);
      }
    } else {
      // Process all files in the query directory
      let files = fs.readdirSync(queryDir)
        .filter(f => f.endsWith('.json'))
        .map(f => ({
          path: path.join(queryDir, f),
          title: f.replace('.json', ''),
          query: q
        }));

      // Read daily views for filtering and/or sorting
      if (sortByViews || minDailyViews !== undefined || maxDailyViews !== undefined) {
        for (const file of files) {
          const result = readJSON(file.path);
          if (result.success && result.data.grokipedia?.stats?.dailyAvgViews) {
            file.dailyAvgViews = result.data.grokipedia.stats.dailyAvgViews;
          } else {
            file.dailyAvgViews = 0;
          }
        }

        // Filter by daily views if bounds specified
        if (minDailyViews !== undefined || maxDailyViews !== undefined) {
          const min = minDailyViews || 0;
          const max = maxDailyViews || Infinity;
          files = files.filter(f => f.dailyAvgViews >= min && f.dailyAvgViews <= max);
        }

        // Sort by views if requested
        if (sortByViews) {
          files.sort((a, b) => b.dailyAvgViews - a.dailyAvgViews);
        }
      }

      // Apply limitPerQuery if specified (after filtering and sorting)
      if (limitPerQuery) {
        files = files.slice(0, limitPerQuery);
      }

      filesToProcess.push(...files);
    }
  }

  console.log(`Found ${filesToProcess.length} combined files to analyze\n`);

  if (filesToProcess.length === 0) {
    console.log('No files to process');
    return { success: true, results: [] };
  }

  // Apply global filters and sort if not already done per query
  const needsGlobalProcessing = !limitPerQuery && (sortByViews || minDailyViews !== undefined || maxDailyViews !== undefined);

  if (needsGlobalProcessing) {
    // Read daily views for all files if not already loaded
    for (const file of filesToProcess) {
      if (!file.dailyAvgViews && file.dailyAvgViews !== 0) {
        const result = readJSON(file.path);
        if (result.success && result.data.grokipedia?.stats?.dailyAvgViews) {
          file.dailyAvgViews = result.data.grokipedia.stats.dailyAvgViews;
        } else {
          file.dailyAvgViews = 0;
        }
      }
    }

    // Filter by daily views if bounds specified
    if (minDailyViews !== undefined || maxDailyViews !== undefined) {
      const min = minDailyViews || 0;
      const max = maxDailyViews || Infinity;
      const beforeCount = filesToProcess.length;
      filesToProcess = filesToProcess.filter(f => f.dailyAvgViews >= min && f.dailyAvgViews <= max);
      const filtered = beforeCount - filesToProcess.length;
      if (filtered > 0) {
        console.log(`Filtered out ${filtered} files based on daily views (${filesToProcess.length} remaining)\n`);
      }
    }
  }

  // Sort all files globally by daily average views if requested and not already sorted per query
  if (sortByViews && !limitPerQuery) {
    console.log('Sorting all files by Grokipedia daily average views...');
    for (const file of filesToProcess) {
      if (!file.dailyAvgViews) {
        const result = readJSON(file.path);
        if (result.success && result.data.grokipedia?.stats?.dailyAvgViews) {
          file.dailyAvgViews = result.data.grokipedia.stats.dailyAvgViews;
        } else {
          file.dailyAvgViews = 0;
        }
      }
    }
    filesToProcess.sort((a, b) => b.dailyAvgViews - a.dailyAvgViews);
    console.log(`Sorted ${filesToProcess.length} files by views\n`);
  } else if (sortByViews && limitPerQuery) {
    console.log(`Files already sorted by views within each query (limitPerQuery=${limitPerQuery})\n`);
  }

  // Apply global limit if specified
  const limitedFiles = limit ? filesToProcess.slice(0, limit) : filesToProcess;

  // Process files with async queue (concurrency control)
  const results = [];
  let processed = 0;
  let successful = 0;
  let failed = 0;

  // Process files in batches with concurrency limit
  for (let i = 0; i < limitedFiles.length; i += concurrency) {
    const batch = limitedFiles.slice(i, i + concurrency);

    const batchResults = await Promise.all(
      batch.map(async (file) => {
        const result = await analyzeCombinedFile(file.path, file.title, file.query, timestamp, options);

        processed++;
        if (result.success) {
          successful++;
        } else {
          failed++;
        }

        // Progress indicator
        if (processed % 10 === 0 || processed === limitedFiles.length) {
          console.log(`\nProgress: ${processed}/${limitedFiles.length} files processed (${successful} successful, ${failed} failed)`);
        }

        return result;
      })
    );

    results.push(...batchResults);
  }

  // Summary
  console.log('\n\nAnalysis Complete!');
  console.log('==================');
  console.log(`Total files processed: ${processed}`);
  console.log(`Successful: ${successful}`);
  console.log(`Failed: ${failed}`);
  console.log(`Output directory: ${outputDir}`);

  // Alignment status summary
  const alignmentCounts = {
    aligned: 0,
    entity_mismatch: 0,
    unknown: 0
  };

  for (const result of results) {
    if (result.alignment_status === 'aligned') {
      alignmentCounts.aligned++;
    } else if (result.alignment_status === 'entity_mismatch') {
      alignmentCounts.entity_mismatch++;
    } else {
      alignmentCounts.unknown++;
    }
  }

  console.log('\nEntity Alignment:');
  console.log(`  Aligned: ${alignmentCounts.aligned}`);
  console.log(`  Entity Mismatch: ${alignmentCounts.entity_mismatch}`);
  console.log(`  Unknown: ${alignmentCounts.unknown}`);

  return {
    success: true,
    results,
    summary: {
      total: processed,
      successful,
      failed,
      alignment: alignmentCounts
    }
  };
}
