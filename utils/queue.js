/**
 * Async Queue Manager for parallel task execution with concurrency control
 */
export class AsyncQueue {
  constructor(concurrency = 10) {
    this.concurrency = concurrency;
    this.running = 0;
    this.queue = [];
    this.results = [];
    this.errors = [];
  }

  /**
   * Add a task to the queue
   * @param {Function} task - Async function to execute
   * @returns {Promise} Promise that resolves when task completes
   */
  async add(task) {
    return new Promise((resolve, reject) => {
      this.queue.push({ task, resolve, reject });
      this.process();
    });
  }

  /**
   * Process the queue
   */
  async process() {
    if (this.running >= this.concurrency || this.queue.length === 0) {
      return;
    }

    this.running++;
    const { task, resolve, reject } = this.queue.shift();

    try {
      const result = await task();
      this.results.push(result);
      resolve(result);
    } catch (error) {
      this.errors.push(error);
      reject(error);
    } finally {
      this.running--;
      this.process();
    }
  }

  /**
   * Add multiple tasks and wait for all to complete
   * @param {Array<Function>} tasks - Array of async functions
   * @param {Function} onProgress - Optional progress callback
   * @returns {Promise<Array>} Results array
   */
  async addAll(tasks, onProgress = null) {
    const promises = tasks.map((task, index) => {
      return this.add(async () => {
        const result = await task();
        if (onProgress) {
          onProgress({
            completed: index + 1,
            total: tasks.length,
            percentage: ((index + 1) / tasks.length * 100).toFixed(1),
            result
          });
        }
        return result;
      });
    });

    return Promise.all(promises);
  }

  /**
   * Get current queue statistics
   */
  getStats() {
    return {
      running: this.running,
      queued: this.queue.length,
      completed: this.results.length,
      errors: this.errors.length
    };
  }

  /**
   * Clear the queue and reset
   */
  clear() {
    this.queue = [];
    this.results = [];
    this.errors = [];
    this.running = 0;
  }
}

/**
 * Execute tasks with controlled parallelism
 * @param {Array<Function>} tasks - Array of async functions
 * @param {number} concurrency - Number of parallel executions
 * @param {Function} onProgress - Optional progress callback
 * @returns {Promise<Array>} Results array
 */
export async function executeParallel(tasks, concurrency = 10, onProgress = null) {
  const queue = new AsyncQueue(concurrency);
  return queue.addAll(tasks, onProgress);
}
