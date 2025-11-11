import { exec } from 'child_process';
import { promisify } from 'util';
import path from 'path';
import { ensureDirectory, fileExists } from '../utils/index.js';

const execAsync = promisify(exec);

const KAGGLE_URL = 'https://www.kaggle.com/api/v1/datasets/download/ffatty/plaintext-wikipedia-full-english';
const DEFAULT_OUTPUT_DIR = 'output/wikipedia';
const ZIP_FILENAME = 'plaintext-wikipedia-full-english.zip';

/**
 * Download Wikipedia dataset from Kaggle
 * @param {Object} options - Options object
 * @returns {Promise<Object>} Result object
 */
export async function downloadWikipedia(options = {}) {
  const {
    outputDir = DEFAULT_OUTPUT_DIR,
    url = KAGGLE_URL,
    cleanup = true
  } = options;

  console.log('Wikipedia Dataset Download');
  console.log('==========================\n');

  // Ensure output directory exists
  ensureDirectory(outputDir);

  const zipPath = path.join(outputDir, ZIP_FILENAME);
  const extractPath = outputDir;

  try {
    // Step 1: Download the file
    console.log(`Step 1: Downloading dataset...`);
    console.log(`  URL: ${url}`);
    console.log(`  Output: ${zipPath}\n`);

    const downloadCmd = `curl -L -o "${zipPath}" "${url}"`;
    console.log('Downloading... (this may take a while)');

    const { stdout: downloadStdout, stderr: downloadStderr } = await execAsync(downloadCmd);

    if (downloadStderr && !downloadStderr.includes('%')) {
      console.log('Download stderr:', downloadStderr);
    }

    // Check if file was downloaded
    if (!fileExists(zipPath)) {
      throw new Error('Download failed: File not found after download');
    }

    console.log('✓ Download complete!\n');

    // Step 2: Unzip the file
    console.log(`Step 2: Extracting files...`);
    console.log(`  Extract to: ${extractPath}\n`);

    const unzipCmd = `unzip -o "${zipPath}" -d "${extractPath}"`;
    console.log('Extracting... (this may take a while)');

    const { stdout: unzipStdout } = await execAsync(unzipCmd);

    // Show extraction summary (last few lines)
    const lines = unzipStdout.trim().split('\n');
    if (lines.length > 5) {
      console.log('...');
      console.log(lines.slice(-5).join('\n'));
    } else {
      console.log(unzipStdout);
    }

    console.log('\n✓ Extraction complete!\n');

    // Step 3: Cleanup zip file if requested
    if (cleanup) {
      console.log('Step 3: Cleaning up...');
      const rmCmd = `rm "${zipPath}"`;
      await execAsync(rmCmd);
      console.log('✓ Removed zip file\n');
    }

    // Step 4: Verify structure
    console.log('Step 4: Verifying structure...');
    const fullEnglishPath = path.join(extractPath, 'fullEnglish');

    if (!fileExists(fullEnglishPath)) {
      console.warn('⚠ Warning: fullEnglish directory not found');
    } else {
      // List some directories
      const lsCmd = `ls "${fullEnglishPath}" | head -10`;
      const { stdout: lsStdout } = await execAsync(lsCmd);
      console.log('Found directories:');
      console.log(lsStdout);
    }

    console.log('✓ Download and extraction complete!\n');
    console.log('Summary:');
    console.log(`  Location: ${extractPath}`);
    console.log(`  Content structure: ${path.join(extractPath, 'fullEnglish', '{AA, AB, AC, ...}')}`);

    return {
      success: true,
      outputDir: extractPath,
      fullEnglishPath: path.join(extractPath, 'fullEnglish')
    };

  } catch (error) {
    console.error('\n✗ Error:', error.message);

    if (error.message.includes('curl')) {
      console.error('\nTip: Make sure curl is installed and you have internet connection');
    }

    if (error.message.includes('unzip')) {
      console.error('\nTip: Make sure unzip is installed (try: brew install unzip on macOS)');
    }

    if (error.message.includes('401') || error.message.includes('403')) {
      console.error('\nTip: You may need to authenticate with Kaggle API');
      console.error('  1. Create Kaggle account and generate API token');
      console.error('  2. Place kaggle.json in ~/.kaggle/');
      console.error('  3. Run: chmod 600 ~/.kaggle/kaggle.json');
    }

    return {
      success: false,
      error: error.message
    };
  }
}
