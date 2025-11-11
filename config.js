export const config = {
  ollama: {
    baseUrl: process.env.OLLAMA_BASE_URL || 'http://localhost:11434',
    apiKey: process.env.OLLAMA_API_KEY || '',
    model: process.env.OLLAMA_MODEL || 'gpt-oss:120b',
    temperature: parseFloat(process.env.OLLAMA_TEMPERATURE || '1'),
    maxTokens: parseInt(process.env.OLLAMA_MAX_TOKENS || '128000', 10)
  }
};
