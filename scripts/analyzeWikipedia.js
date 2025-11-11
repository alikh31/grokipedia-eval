import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

/**
 * Parse a Wikipedia file and extract articles with line numbers
 * @param {string} filePath - Path to Wikipedia file
 * @param {string} fileName - Name of the file (e.g., wiki_00)
 * @returns {Array} Array of articles with metadata
 */
function parseWikipediaFileWithLines(filePath, fileName) {
  const articles = [];
  const content = fs.readFileSync(filePath, 'utf8');
  const lines = content.split('\n');

  let currentArticle = null;
  let lineStart = 0;
  let emptyLineCount = 0;

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];

    // Check for empty lines (triple newline separator)
    if (line.trim() === '') {
      emptyLineCount++;

      // If we have 2 consecutive empty lines (which means triple newline with content line)
      // it marks the end of an article
      if (emptyLineCount >= 2 && currentArticle) {
        currentArticle.lineEnd = i - emptyLineCount;
        articles.push(currentArticle);
        currentArticle = null;
        emptyLineCount = 0;
      }
    } else {
      // Non-empty line
      if (currentArticle === null) {
        // This is a new article title
        const title = line.trim();
        if (title && !title.startsWith('formula_') && title.length < 200) {
          currentArticle = {
            title,
            file: fileName,
            lineStart: i,
            lineEnd: null
          };
        }
        emptyLineCount = 0;
      } else {
        // This is content of current article
        emptyLineCount = 0;
      }
    }
  }

  // Handle last article if file doesn't end with triple newline
  if (currentArticle) {
    currentArticle.lineEnd = lines.length - 1;
    articles.push(currentArticle);
  }

  return articles;
}

/**
 * Get first two letters of a title (lowercase)
 * @param {string} title - Article title
 * @returns {string|null} First two letters or null if invalid
 */
function getTwoLetterPrefix(title) {
  if (!title || title.length < 2) return null;

  // Remove leading non-alphabetic characters
  const cleaned = title.replace(/^[^a-zA-Z]+/, '');
  if (cleaned.length < 2) return null;

  const prefix = cleaned.substring(0, 2).toLowerCase();

  // Validate that both characters are alphabetic
  if (!/^[a-z]{2}$/.test(prefix)) return null;

  return prefix;
}

/**
 * Analyze Wikipedia dataset and create dictionary files
 * @param {Object} options - Configuration options
 */
export async function analyzeWikipedia(options = {}) {
  const wikipediaDir = options.wikipediaDir || path.join(process.cwd(), 'output/wikipedia/fullEnglish');
  const outputDir = options.outputDir || path.join(process.cwd(), 'output/wikipedia-dict');
  const format = options.format || 'ndjson'; // ndjson, json, or csv

  console.log('Analyzing Wikipedia dataset...');
  console.log(`Source: ${wikipediaDir}`);
  console.log(`Output: ${outputDir}`);
  console.log(`Format: ${format}`);

  // Ensure output directory exists
  if (!fs.existsSync(outputDir)) {
    fs.mkdirSync(outputDir, { recursive: true });
  }

  // Check if Wikipedia directory exists
  if (!fs.existsSync(wikipediaDir)) {
    throw new Error(`Wikipedia directory not found: ${wikipediaDir}`);
  }

  // Open file handles for streaming writes (NDJSON format)
  const fileHandles = {};
  const prefixCounts = {};
  let totalArticles = 0;
  let totalFiles = 0;

  // Get all query directories (AA, AB, AC, etc.)
  const queryDirs = fs.readdirSync(wikipediaDir)
    .filter(f => {
      const fullPath = path.join(wikipediaDir, f);
      return fs.statSync(fullPath).isDirectory();
    })
    .sort();

  console.log(`\nFound ${queryDirs.length} query directories`);

  // Helper function to get file handle for a prefix
  function getFileHandle(prefix) {
    if (!fileHandles[prefix]) {
      const ext = format === 'csv' ? 'csv' : 'ndjson';
      const outputFile = path.join(outputDir, `${prefix}.${ext}`);
      fileHandles[prefix] = fs.openSync(outputFile, 'w');
      prefixCounts[prefix] = 0;

      // Write CSV header if needed
      if (format === 'csv') {
        fs.writeSync(fileHandles[prefix], 'title,file,query,lineStart,lineEnd,lineCount\n');
      }
    }
    return fileHandles[prefix];
  }

  // Process each query directory
  for (const queryDir of queryDirs) {
    const queryPath = path.join(wikipediaDir, queryDir);
    console.log(`\nProcessing ${queryDir}...`);

    // Get all wiki_* files
    const files = fs.readdirSync(queryPath)
      .filter(f => f.startsWith('wiki_'))
      .sort();

    console.log(`  Found ${files.length} files`);

    // Process each file
    for (const file of files) {
      const filePath = path.join(queryPath, file);
      totalFiles++;

      // Parse articles from this file
      const articles = parseWikipediaFileWithLines(filePath, file);

      // Write articles immediately to appropriate files
      for (const article of articles) {
        const prefix = getTwoLetterPrefix(article.title);
        if (!prefix) continue;

        const articleData = {
          title: article.title,
          file: article.file,
          query: queryDir,
          lineStart: article.lineStart,
          lineEnd: article.lineEnd,
          lineCount: article.lineEnd - article.lineStart + 1
        };

        const handle = getFileHandle(prefix);

        if (format === 'csv') {
          // Write CSV line
          const csvLine = `"${articleData.title.replace(/"/g, '""')}",${articleData.file},${articleData.query},${articleData.lineStart},${articleData.lineEnd},${articleData.lineCount}\n`;
          fs.writeSync(handle, csvLine);
        } else {
          // Write NDJSON line
          fs.writeSync(handle, JSON.stringify(articleData) + '\n');
        }

        prefixCounts[prefix]++;
        totalArticles++;
      }

      if (totalFiles % 100 === 0) {
        process.stdout.write(`\r  Processed ${totalFiles} files, ${totalArticles} articles...`);
      }
    }

    console.log(`\r  Processed ${files.length} files from ${queryDir}`);
  }

  // Close all file handles
  console.log('\nClosing files...');
  for (const [prefix, handle] of Object.entries(fileHandles)) {
    fs.closeSync(handle);
  }

  console.log(`\nTotal articles found: ${totalArticles.toLocaleString()}`);
  console.log(`Total files processed: ${totalFiles.toLocaleString()}`);
  console.log(`Total prefixes: ${Object.keys(prefixCounts).length}`);

  // Create summary file
  const summary = {
    totalArticles,
    totalFiles,
    totalPrefixes: Object.keys(prefixCounts).length,
    format,
    prefixes: Object.keys(prefixCounts).sort().map(prefix => ({
      prefix,
      count: prefixCounts[prefix]
    })),
    timestamp: new Date().toISOString()
  };

  const summaryFile = path.join(outputDir, '_summary.json');
  fs.writeFileSync(summaryFile, JSON.stringify(summary, null, 2), 'utf8');
  console.log(`\nSummary saved to: ${summaryFile}`);

  // Display top 10 prefixes by article count
  const topPrefixes = summary.prefixes
    .sort((a, b) => b.count - a.count)
    .slice(0, 10);

  console.log('\nTop 10 prefixes by article count:');
  for (const { prefix, count } of topPrefixes) {
    console.log(`  ${prefix}: ${count.toLocaleString()} articles`);
  }

  console.log('\nDone!');
}
