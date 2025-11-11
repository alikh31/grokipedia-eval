import fs from 'fs';
import path from 'path';
import { readJSON, saveJSON, ensureDirectory } from '../utils/index.js';

const DEFAULT_WIKIPEDIA_DIR = 'output/wikipedia/fullEnglish';
const DEFAULT_GROKIPEDIA_DIR = 'output/pages';
const DEFAULT_OUTPUT_DIR = 'output/combined';
const DEFAULT_WIKIPEDIA_DICT_DIR = 'output/wikipedia-dict';

/**
 * Create a safe filename from title
 * @param {string} title - Article title
 * @returns {string} Safe filename
 */
function createSafeFilename(title) {
  return title
    .replace(/[^a-zA-Z0-9\s\-_]/g, '') // Remove special chars
    .replace(/\s+/g, '_') // Replace spaces with underscores
    .replace(/_+/g, '_') // Remove duplicate underscores
    .replace(/^_|_$/g, '') // Remove leading/trailing underscores
    .substring(0, 200); // Limit length
}

/**
 * Normalize title for matching
 * @param {string} title - Title to normalize
 * @returns {string} Normalized title
 */
function normalizeTitle(title) {
  return title
    .toLowerCase()
    .replace(/[_]/g, ' ')       // Replace underscores with spaces
    .replace(/\s+/g, ' ')       // Normalize multiple spaces
    .trim();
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
 * Search Wikipedia dictionary for an article
 * @param {string} title - Article title to search for
 * @param {string} dictDir - Wikipedia dictionary directory
 * @returns {Object|null} Dictionary entry or null
 */
function searchWikipediaDictionary(title, dictDir) {
  const prefix = getTwoLetterPrefix(title);
  if (!prefix) return null;

  const dictFile = path.join(dictDir, `${prefix}.ndjson`);
  if (!fs.existsSync(dictFile)) return null;

  const normalizedSearchTitle = normalizeTitle(title);

  try {
    const content = fs.readFileSync(dictFile, 'utf8');
    const lines = content.split('\n').filter(l => l.trim());

    for (const line of lines) {
      try {
        const entry = JSON.parse(line);

        // Try exact match
        if (entry.title === title) {
          return entry;
        }

        // Try case-insensitive match
        if (entry.title.toLowerCase() === title.toLowerCase()) {
          return entry;
        }

        // Try normalized match
        const normalizedEntryTitle = normalizeTitle(entry.title);
        if (normalizedEntryTitle === normalizedSearchTitle) {
          return entry;
        }
      } catch (e) {
        // Skip invalid JSON lines
        continue;
      }
    }

    // Try with parentheses removed (e.g., "AAA (band)" -> "AAA")
    const titleWithoutParens = title.replace(/\s*\([^)]*\)\s*/g, '').trim();
    if (titleWithoutParens !== title && titleWithoutParens.length > 2) {
      for (const line of lines) {
        try {
          const entry = JSON.parse(line);
          if (entry.title.toLowerCase() === titleWithoutParens.toLowerCase()) {
            return entry;
          }
        } catch (e) {
          continue;
        }
      }
    }
  } catch (error) {
    // File read error
    return null;
  }

  return null;
}

/**
 * Extract Wikipedia article content using line numbers
 * @param {string} wikipediaDir - Wikipedia dataset directory
 * @param {string} query - Query directory (e.g., 'AA')
 * @param {string} fileName - File name (e.g., 'wiki_01')
 * @param {number} lineStart - Start line number
 * @param {number} lineEnd - End line number
 * @returns {Object|null} Article data or null
 */
function extractWikipediaContent(wikipediaDir, query, fileName, lineStart, lineEnd) {
  const filePath = path.join(wikipediaDir, query, fileName);

  if (!fs.existsSync(filePath)) {
    return null;
  }

  try {
    const content = fs.readFileSync(filePath, 'utf8');
    const lines = content.split('\n');

    // Extract the relevant lines
    const articleLines = lines.slice(lineStart, lineEnd + 1);

    if (articleLines.length === 0) {
      return null;
    }

    // First line is the title
    const title = articleLines[0].trim();

    // Rest is the content
    const articleContent = articleLines.slice(1).join('\n').trim();

    return {
      title,
      content: articleContent
    };
  } catch (error) {
    return null;
  }
}

/**
 * Find article in Wikipedia dataset using dictionary lookup
 * @param {string} title - Article title to search for
 * @param {string} query - Query directory (e.g., 'aa')
 * @param {string} wikipediaDir - Wikipedia dataset directory
 * @param {string} dictDir - Wikipedia dictionary directory
 * @returns {Object|null} Article data or null
 */
function findWikipediaArticle(title, query, wikipediaDir, dictDir) {
  // Search in dictionary
  const dictEntry = searchWikipediaDictionary(title, dictDir);

  if (!dictEntry) {
    return null;
  }

  // Extract content using line numbers from dictionary
  const article = extractWikipediaContent(
    wikipediaDir,
    dictEntry.query,
    dictEntry.file,
    dictEntry.lineStart,
    dictEntry.lineEnd
  );

  if (!article) {
    return null;
  }

  return {
    title: article.title,
    content: article.content,
    file: dictEntry.file,
    query: dictEntry.query
  };
}

/**
 * Find Grokipedia article
 * @param {string} title - Article title
 * @param {string} query - Query directory
 * @param {string} grokipediaDir - Grokipedia dataset directory
 * @returns {Object|null} Article data or null
 */
function findGrokipediaArticle(title, query, grokipediaDir) {
  const queryDir = path.join(grokipediaDir, query.toLowerCase());

  if (!fs.existsSync(queryDir)) {
    return null;
  }

  // Get all JSON files
  const files = fs.readdirSync(queryDir)
    .filter(f => f.endsWith('.json') && !f.startsWith('_'));

  // Search through files
  for (const file of files) {
    const filePath = path.join(queryDir, file);
    const result = readJSON(filePath);

    if (!result.success || !result.data) continue;

    const pageData = result.data;
    const pageTitle = pageData.data?.title || pageData.slug || '';

    // Try exact match or case-insensitive match
    if (pageTitle.toLowerCase() === title.toLowerCase() ||
        pageData.slug?.toLowerCase() === title.toLowerCase()) {
      return {
        ...pageData,
        file
      };
    }
  }

  return null;
}

/**
 * Combine Wikipedia content with pre-fetched Grokipedia data
 * @param {string} title - Article title
 * @param {string} query - Query
 * @param {Object} grokData - Pre-fetched Grokipedia data
 * @param {Object} options - Options
 * @returns {Object} Combined result
 */
function combineArticleWithGrokData(title, query, grokData, options = {}) {
  const {
    wikipediaDir = DEFAULT_WIKIPEDIA_DIR,
    wikipediaDictDir = DEFAULT_WIKIPEDIA_DICT_DIR,
    outputDir = DEFAULT_OUTPUT_DIR
  } = options;

  console.log(`\nProcessing: "${title}" in query "${query}"`);

  // Find Wikipedia article using dictionary lookup
  const wikiArticle = findWikipediaArticle(title, query, wikipediaDir, wikipediaDictDir);

  // Use pre-fetched Grokipedia data
  const grokArticle = grokData;

  // Prepare combined data
  const combined = {
    title,
    query: query.toLowerCase(),
    timestamp: new Date().toISOString(),
    wikipedia: wikiArticle ? {
      found: true,
      title: wikiArticle.title,
      content: wikiArticle.content,
      contentLength: wikiArticle.content.length,
      file: wikiArticle.file,
      sourceQuery: wikiArticle.query
    } : {
      found: false
    },
    grokipedia: {
      found: true,
      slug: grokArticle.slug,
      title: grokArticle.data?.title || grokArticle.slug,
      content: grokArticle.data?.content || '',
      contentLength: grokArticle.data?.content?.length || 0,
      citations: grokArticle.data?.citations || [],
      citationCount: grokArticle.data?.citations?.length || 0,
      metadata: grokArticle.data?.metadata || {},
      stats: grokArticle.data?.stats || {},
      fixedIssues: grokArticle.data?.fixedIssues || [],
      file: grokArticle.file
    }
  };

  // Only save if BOTH Wikipedia and Grokipedia are found
  if (!combined.wikipedia.found) {
    console.log(`⊘ Skipped: Wikipedia not found`);
    return {
      title,
      query,
      success: false,
      outputFile: null,
      wikipediaFound: false,
      grokipediaFound: true
    };
  }

  // Save combined data
  const safeTitle = createSafeFilename(title);
  const queryOutputDir = path.join(outputDir, query.toLowerCase());
  ensureDirectory(queryOutputDir);

  const outputFile = path.join(queryOutputDir, `${safeTitle}.json`);
  const saveResult = saveJSON(outputFile, combined);

  if (saveResult.success) {
    console.log(`✓ Saved to: ${outputFile}`);
    console.log(`  Both Wikipedia and Grokipedia found`);
  } else {
    console.log(`✗ Failed to save: ${outputFile}`);
  }

  return {
    title,
    query,
    success: saveResult.success,
    outputFile,
    wikipediaFound: combined.wikipedia.found,
    grokipediaFound: true
  };
}

/**
 * Combine Wikipedia and Grokipedia content for a single title
 * @param {string} title - Article title
 * @param {string} query - Query (e.g., 'aa')
 * @param {Object} options - Options
 * @returns {Object} Combined result
 */
function combineArticle(title, query, options = {}) {
  const {
    wikipediaDir = DEFAULT_WIKIPEDIA_DIR,
    wikipediaDictDir = DEFAULT_WIKIPEDIA_DICT_DIR,
    grokipediaDir = DEFAULT_GROKIPEDIA_DIR,
    outputDir = DEFAULT_OUTPUT_DIR
  } = options;

  console.log(`\nProcessing: "${title}" in query "${query}"`);

  // Find Wikipedia article using dictionary lookup
  const wikiArticle = findWikipediaArticle(title, query, wikipediaDir, wikipediaDictDir);

  // Find Grokipedia article
  const grokArticle = findGrokipediaArticle(title, query, grokipediaDir);

  // Prepare combined data
  const combined = {
    title,
    query: query.toLowerCase(),
    timestamp: new Date().toISOString(),
    wikipedia: wikiArticle ? {
      found: true,
      title: wikiArticle.title,
      content: wikiArticle.content,
      contentLength: wikiArticle.content.length,
      file: wikiArticle.file,
      sourceQuery: wikiArticle.query
    } : {
      found: false
    },
    grokipedia: grokArticle ? {
      found: true,
      slug: grokArticle.slug,
      title: grokArticle.data?.title || grokArticle.slug,
      content: grokArticle.data?.content || '',
      contentLength: grokArticle.data?.content?.length || 0,
      citations: grokArticle.data?.citations || [],
      citationCount: grokArticle.data?.citations?.length || 0,
      metadata: grokArticle.data?.metadata || {},
      stats: grokArticle.data?.stats || {},
      fixedIssues: grokArticle.data?.fixedIssues || [],
      file: grokArticle.file
    } : {
      found: false
    }
  };

  // Save combined data
  const safeTitle = createSafeFilename(title);
  const queryOutputDir = path.join(outputDir, query.toLowerCase());
  ensureDirectory(queryOutputDir);

  const outputFile = path.join(queryOutputDir, `${safeTitle}.json`);
  const saveResult = saveJSON(outputFile, combined);

  if (saveResult.success) {
    console.log(`✓ Saved to: ${outputFile}`);
    console.log(`  Wikipedia: ${combined.wikipedia.found ? 'Found' : 'Not found'}`);
    console.log(`  Grokipedia: ${combined.grokipedia.found ? 'Found' : 'Not found'}`);
  } else {
    console.log(`✗ Failed to save: ${outputFile}`);
  }

  return {
    title,
    query,
    success: saveResult.success,
    outputFile,
    wikipediaFound: combined.wikipedia.found,
    grokipediaFound: combined.grokipedia.found
  };
}

/**
 * Get all article titles from typeahead data for queries
 * @param {Array<string>} queries - List of queries
 * @param {string} typeaheadDir - Typeahead directory
 * @returns {Map<string, Set<string>>} Map of query -> set of titles
 */
function getTitlesFromTypeahead(queries, typeaheadDir = 'output/typeahead') {
  const queryTitles = new Map();

  for (const query of queries) {
    const filePath = path.join(typeaheadDir, `${query}.json`);
    const result = readJSON(filePath);

    if (!result.success || !result.data?.results) continue;

    const titles = new Set();
    for (const article of result.data.results) {
      if (article.title) {
        titles.add(article.title);
      }
    }

    queryTitles.set(query, titles);
  }

  return queryTitles;
}

/**
 * Get all articles from Grokipedia pages
 * @param {Array<string>} queries - List of queries
 * @param {string} grokipediaDir - Grokipedia directory
 * @returns {Array<Object>} Array of { title, query, slug, grokData }
 */
function getArticlesFromGrokipedia(queries, grokipediaDir) {
  const articles = [];

  for (const query of queries) {
    const queryDir = path.join(grokipediaDir, query.toLowerCase());

    if (!fs.existsSync(queryDir)) {
      continue;
    }

    // Get all JSON files
    const files = fs.readdirSync(queryDir)
      .filter(f => f.endsWith('.json') && !f.startsWith('_'));

    for (const file of files) {
      const filePath = path.join(queryDir, file);
      const result = readJSON(filePath);

      if (!result.success || !result.data) continue;

      const pageData = result.data;
      const title = pageData.data?.title || pageData.slug || '';

      if (title) {
        articles.push({
          title,
          query: query.toLowerCase(),
          slug: pageData.slug,
          grokData: { ...pageData, file }
        });
      }
    }
  }

  return articles;
}

/**
 * Main function to combine content
 * @param {Object} options - Options object
 */
export async function combineContent(options = {}) {
  const {
    title,
    titles = [],
    query,
    range,
    wikipediaDir = DEFAULT_WIKIPEDIA_DIR,
    wikipediaDictDir = DEFAULT_WIKIPEDIA_DICT_DIR,
    grokipediaDir = DEFAULT_GROKIPEDIA_DIR,
    outputDir = DEFAULT_OUTPUT_DIR,
    useTypeahead = false,
    useGrokipedia = false
  } = options;

  console.log('Combine Wikipedia & Grokipedia Content');
  console.log('======================================\n');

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
  }

  if (queries.length === 0) {
    console.error('Error: Must specify --query or --range');
    return { success: false, error: 'No query specified' };
  }

  console.log(`Processing ${queries.length} queries: ${queries.slice(0, 5).join(', ')}${queries.length > 5 ? '...' : ''}\n`);

  // Determine titles to process
  let titlesToProcess = [];

  if (useGrokipedia) {
    // Get all articles from Grokipedia and match to Wikipedia
    console.log('Extracting articles from Grokipedia...');
    const articles = getArticlesFromGrokipedia(queries, grokipediaDir);

    for (const article of articles) {
      titlesToProcess.push({
        title: article.title,
        query: article.query,
        grokData: article.grokData
      });
    }

    console.log(`Found ${titlesToProcess.length} articles from Grokipedia\n`);
  } else if (useTypeahead) {
    // Get all titles from typeahead data
    console.log('Extracting titles from typeahead data...');
    const queryTitles = getTitlesFromTypeahead(queries);

    for (const [q, titleSet] of queryTitles.entries()) {
      for (const t of titleSet) {
        titlesToProcess.push({ title: t, query: q });
      }
    }

    console.log(`Found ${titlesToProcess.length} titles from typeahead data\n`);
  } else if (title) {
    // Single title for all queries
    for (const q of queries) {
      titlesToProcess.push({ title, query: q });
    }
  } else if (titles.length > 0) {
    // Multiple titles for all queries
    for (const q of queries) {
      for (const t of titles) {
        titlesToProcess.push({ title: t, query: q });
      }
    }
  } else {
    console.error('Error: Must specify --title, --titles, --useTypeahead, or --useGrokipedia');
    return { success: false, error: 'No titles specified' };
  }

  if (titlesToProcess.length === 0) {
    console.error('Error: No titles to process');
    return { success: false, error: 'No titles' };
  }

  // Process each title
  const results = [];
  let processed = 0;
  let wikipediaFound = 0;
  let grokipediaFound = 0;
  let bothFound = 0;

  for (const item of titlesToProcess) {
    const { title: t, query: q, grokData } = item;

    // If we have pre-fetched grokData, use specialized combine function
    let result;
    if (grokData) {
      result = combineArticleWithGrokData(t, q, grokData, { wikipediaDir, wikipediaDictDir, outputDir });
    } else {
      result = combineArticle(t, q, { wikipediaDir, wikipediaDictDir, grokipediaDir, outputDir });
    }

    results.push(result);

    processed++;
    if (result.wikipediaFound) wikipediaFound++;
    if (result.grokipediaFound) grokipediaFound++;
    if (result.wikipediaFound && result.grokipediaFound) bothFound++;

    // Progress indicator
    if (processed % 100 === 0) {
      console.log(`\nProgress: ${processed}/${titlesToProcess.length} articles processed`);
    }
  }

  // Summary
  console.log('\n\nCombine Complete!');
  console.log('=================');
  console.log(`Total articles processed: ${processed}`);
  console.log(`Wikipedia found: ${wikipediaFound} (${((wikipediaFound / processed) * 100).toFixed(2)}%)`);
  console.log(`Grokipedia found: ${grokipediaFound} (${((grokipediaFound / processed) * 100).toFixed(2)}%)`);
  console.log(`Both found: ${bothFound} (${((bothFound / processed) * 100).toFixed(2)}%)`);
  console.log(`Output directory: ${outputDir}`);

  return {
    success: true,
    processed,
    wikipediaFound,
    grokipediaFound,
    bothFound,
    results
  };
}
