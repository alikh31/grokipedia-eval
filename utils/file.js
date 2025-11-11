import fs from 'fs';
import path from 'path';

/**
 * Ensure directory exists, create if it doesn't
 * @param {string} dirPath - Directory path
 */
export function ensureDirectory(dirPath) {
  if (!fs.existsSync(dirPath)) {
    fs.mkdirSync(dirPath, { recursive: true });
  }
}

/**
 * Save JSON data to file
 * @param {string} filePath - Full file path
 * @param {Object} data - Data to save
 * @param {boolean} prettify - Pretty print JSON (default: true)
 * @returns {Object} Result object with success status
 */
export function saveJSON(filePath, data, prettify = true) {
  try {
    const dirPath = path.dirname(filePath);
    ensureDirectory(dirPath);

    const content = prettify ? JSON.stringify(data, null, 2) : JSON.stringify(data);
    fs.writeFileSync(filePath, content);

    return { success: true, filePath };
  } catch (error) {
    console.error(`Error saving file "${filePath}":`, error.message);
    return { success: false, error: error.message };
  }
}

/**
 * Read JSON file
 * @param {string} filePath - Full file path
 * @returns {Object} Parsed JSON data or error
 */
export function readJSON(filePath) {
  try {
    const content = fs.readFileSync(filePath, 'utf8');
    return { success: true, data: JSON.parse(content) };
  } catch (error) {
    console.error(`Error reading file "${filePath}":`, error.message);
    return { success: false, error: error.message };
  }
}

/**
 * Check if file exists
 * @param {string} filePath - Full file path
 * @returns {boolean} True if file exists
 */
export function fileExists(filePath) {
  return fs.existsSync(filePath);
}

/**
 * List files in directory
 * @param {string} dirPath - Directory path
 * @param {string} extension - Optional file extension filter (e.g., '.json')
 * @returns {Array<string>} Array of file names
 */
export function listFiles(dirPath, extension = null) {
  try {
    if (!fs.existsSync(dirPath)) {
      return [];
    }

    const files = fs.readdirSync(dirPath);

    if (extension) {
      return files.filter(file => file.endsWith(extension));
    }

    return files;
  } catch (error) {
    console.error(`Error listing files in "${dirPath}":`, error.message);
    return [];
  }
}

/**
 * Delete file
 * @param {string} filePath - Full file path
 * @returns {Object} Result object with success status
 */
export function deleteFile(filePath) {
  try {
    if (fs.existsSync(filePath)) {
      fs.unlinkSync(filePath);
      return { success: true, filePath };
    }
    return { success: false, error: 'File does not exist' };
  } catch (error) {
    console.error(`Error deleting file "${filePath}":`, error.message);
    return { success: false, error: error.message };
  }
}
