const BASE_URL = 'https://grokipedia.com/page';

/**
 * Fetch page content from grokipedia using RSC endpoint
 * @param {string} slug - Article slug
 * @returns {Promise<Object>} Page data with markdown content
 */
export async function fetchPageContent(slug) {
  const url = `${BASE_URL}/${slug}?_rsc=1`;

  try {
    const response = await fetch(url, {
      headers: {
        'rsc': '1',
        'accept': '*/*',
        'user-agent': 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36'
      }
    });

    if (!response.ok) {
      throw new Error(`HTTP error! status: ${response.status}`);
    }

    const text = await response.text();

    // Extract markdown from RSC response
    // RSC format: lines starting with numbers followed by colon contain data
    // Markdown content is typically in lines starting with numbers like "18:Tec3e,"
    const markdown = extractMarkdownFromRSC(text);

    return {
      slug,
      markdown,
      rawResponse: text,
      timestamp: new Date().toISOString(),
      success: true
    };
  } catch (error) {
    console.error(`Error fetching page "${slug}":`, error.message);
    return {
      slug,
      markdown: null,
      error: error.message,
      timestamp: new Date().toISOString(),
      success: false
    };
  }
}

/**
 * Extract markdown content from RSC response
 * @param {string} rscText - Raw RSC response text
 * @returns {string} Extracted markdown content
 */
function extractMarkdownFromRSC(rscText) {
  // RSC responses have content in format like:
  // 1b:T16aa,# Heading\n\nContent...
  // The markdown content is prefixed with :T followed by hex characters
  // We need to find the line that starts with a number followed by :T

  const lines = rscText.split('\n');

  for (const line of lines) {
    // Look for lines that contain markdown content
    // Pattern: number:T[hex],markdown content
    const match = line.match(/^\w+:T[\w]+,(.*)$/);
    if (match) {
      // Found the markdown content
      // The markdown might have escaped newlines as \n
      return match[1].replace(/\\n/g, '\n').trim();
    }
  }

  return '';
}

/**
 * Fetch multiple pages in batch
 * @param {Array<string>} slugs - Array of slugs to fetch
 * @returns {Promise<Array>} Array of page results
 */
export async function fetchPagesBatch(slugs) {
  const promises = slugs.map(slug => fetchPageContent(slug));
  return Promise.all(promises);
}
