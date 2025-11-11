const TYPEAHEAD_URL = 'https://grokipedia.com/api/typeahead';
const PAGE_URL = 'https://grokipedia.com/api/page';
const DEFAULT_LIMIT = 10000;

/**
 * Fetch articles for a specific query from grokipedia API
 * @param {string} query - The search query (e.g., 'aa', 'ab')
 * @param {number} limit - Maximum number of results to fetch
 * @returns {Promise<Object>} Response object with results
 */
export async function fetchTypeahead(query, limit = DEFAULT_LIMIT) {
  const url = `${TYPEAHEAD_URL}?query=${query}&limit=${limit}`;

  try {
    const response = await fetch(url);

    if (!response.ok) {
      throw new Error(`HTTP error! status: ${response.status}`);
    }

    const data = await response.json();

    return {
      query,
      results: data.results || [],
      searchTimeMs: data.searchTimeMs,
      timestamp: new Date().toISOString(),
      success: true
    };
  } catch (error) {
    console.error(`Error fetching query "${query}":`, error.message);
    return {
      query,
      results: [],
      error: error.message,
      timestamp: new Date().toISOString(),
      success: false
    };
  }
}

/**
 * Fetch full page content from grokipedia API
 * @param {string} slug - Article slug
 * @param {Object} options - Fetch options
 * @returns {Promise<Object>} API response with page data
 */
export async function fetchPage(slug, options = {}) {
  const {
    includeContent = true,
    validateLinks = false
  } = options;

  const params = new URLSearchParams({
    slug,
    includeContent: includeContent.toString(),
    validateLinks: validateLinks.toString()
  });

  const url = `${PAGE_URL}?${params.toString()}`;

  try {
    const response = await fetch(url);

    if (!response.ok) {
      throw new Error(`HTTP error! status: ${response.status}`);
    }

    const data = await response.json();

    return {
      slug,
      data: data.page || {},
      found: data.found !== false,
      timestamp: new Date().toISOString(),
      success: true
    };
  } catch (error) {
    console.error(`Error fetching page "${slug}":`, error.message);
    return {
      slug,
      data: {},
      found: false,
      error: error.message,
      timestamp: new Date().toISOString(),
      success: false
    };
  }
}
