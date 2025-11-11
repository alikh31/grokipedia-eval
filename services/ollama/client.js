import { config } from '../../config.js';

/**
 * Call Ollama API to generate a response
 * @param {string} prompt - The prompt to send
 * @param {Object} options - Ollama options
 * @returns {Promise<Object>} Response from Ollama
 */
export async function callOllama(prompt, options = {}) {
  const {
    baseUrl = config.ollama.baseUrl,
    apiKey = config.ollama.apiKey,
    model = config.ollama.model,
    temperature = config.ollama.temperature,
    maxTokens = config.ollama.maxTokens
  } = options;

  const url = `${baseUrl}/api/generate`;

  const requestBody = {
    model,
    prompt,
    stream: false,
    options: {
      temperature,
      num_predict: maxTokens
    },
    format: 'json'
  };

  const headers = {
    'Content-Type': 'application/json'
  };

  if (apiKey) {
    headers['Authorization'] = `Bearer ${apiKey}`;
  }

  try {
    const response = await fetch(url, {
      method: 'POST',
      headers,
      body: JSON.stringify(requestBody)
    });

    if (!response.ok) {
      const errorText = await response.text();
      throw new Error(`Ollama API error (${response.status}): ${errorText}`);
    }

    const data = await response.json();

    // Get the actual response content - custom Ollama server may use 'thinking' field
    const content = data.response || data.thinking || '';

    if (!content) {
      console.error('Ollama API response:', JSON.stringify(data, null, 2));
      throw new Error('No response content from Ollama');
    }

    // Try to parse the JSON response
    try {
      return JSON.parse(content);
    } catch (e) {
      // If direct parsing fails, try to extract JSON object from text
      const jsonMatch = content.match(/\{[\s\S]*\}/);
      if (jsonMatch) {
        try {
          return JSON.parse(jsonMatch[0]);
        } catch (e2) {
          console.error('Failed to parse extracted JSON:', jsonMatch[0].substring(0, 500));
          throw new Error(`Ollama returned invalid JSON: ${e2.message}`);
        }
      }
      console.error('Failed to parse Ollama response as JSON:', content.substring(0, 500));
      throw new Error(`Ollama returned invalid JSON: ${e.message}`);
    }
  } catch (error) {
    throw new Error(`Failed to call Ollama: ${error.message}`);
  }
}
