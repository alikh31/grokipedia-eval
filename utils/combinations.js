/**
 * Generate all two-letter combinations from aa to zz
 * @returns {Array<string>} Array of query combinations
 */
export function generateQueryCombinations() {
  const combinations = [];
  for (let i = 0; i < 26; i++) {
    for (let j = 0; j < 26; j++) {
      const query = String.fromCharCode(97 + i) + String.fromCharCode(97 + j);
      combinations.push(query);
    }
  }
  return combinations;
}

/**
 * Generate custom letter combinations
 * @param {string} start - Start combination (e.g., 'aa')
 * @param {string} end - End combination (e.g., 'zz')
 * @returns {Array<string>} Array of query combinations
 */
export function generateCustomCombinations(start, end) {
  const combinations = [];

  // Calculate start and end as offsets from 'aa' (0-675)
  const startCode = (start.charCodeAt(0) - 97) * 26 + (start.charCodeAt(1) - 97);
  const endCode = (end.charCodeAt(0) - 97) * 26 + (end.charCodeAt(1) - 97);

  for (let code = startCode; code <= endCode; code++) {
    const firstChar = String.fromCharCode(97 + Math.floor(code / 26));
    const secondChar = String.fromCharCode(97 + (code % 26));
    combinations.push(firstChar + secondChar);
  }

  return combinations;
}
