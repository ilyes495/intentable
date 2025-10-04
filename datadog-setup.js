import { StatsD } from 'hot-shots';
import winston from 'winston';
import dotenv from 'dotenv';

dotenv.config();

// Datadog StatsD client for metrics
export const dogstatsd = new StatsD({
  host: process.env.DD_AGENT_HOST || 'localhost',
  port: 8125,
  prefix: 'volunteer_matcher.',
  globalTags: {
    env: process.env.NODE_ENV || 'development',
    service: 'volunteer-matcher',
    version: '1.0.0'
  }
});

// Winston logger with Datadog integration
export const logger = winston.createLogger({
  level: process.env.LOG_LEVEL || 'info',
  format: winston.format.combine(
    winston.format.timestamp(),
    winston.format.errors({ stack: true }),
    winston.format.json()
  ),
  defaultMeta: {
    service: 'volunteer-matcher',
    env: process.env.NODE_ENV || 'development'
  },
  transports: [
    // Console output
    new winston.transports.Console({
      format: winston.format.combine(
        winston.format.colorize(),
        winston.format.printf(({ timestamp, level, message, ...meta }) => {
          const metaStr = Object.keys(meta).length ? JSON.stringify(meta, null, 2) : '';
          return `${timestamp} [${level}]: ${message} ${metaStr}`;
        })
      )
    }),
    // File output for errors
    new winston.transports.File({
      filename: 'logs/error.log',
      level: 'error',
      maxsize: 5242880, // 5MB
      maxFiles: 5
    }),
    // File output for all logs
    new winston.transports.File({
      filename: 'logs/combined.log',
      maxsize: 5242880, // 5MB
      maxFiles: 5
    })
  ]
});

// Custom metrics helpers
export const metrics = {
  // Increment a counter
  increment: (metric, value = 1, tags = {}) => {
    const tagArray = Object.entries(tags).map(([k, v]) => `${k}:${v}`);
    dogstatsd.increment(metric, value, tagArray);
  },

  // Record a gauge (snapshot value)
  gauge: (metric, value, tags = {}) => {
    const tagArray = Object.entries(tags).map(([k, v]) => `${k}:${v}`);
    dogstatsd.gauge(metric, value, tagArray);
  },

  // Record a histogram (distribution)
  histogram: (metric, value, tags = {}) => {
    const tagArray = Object.entries(tags).map(([k, v]) => `${k}:${v}`);
    dogstatsd.histogram(metric, value, tagArray);
  },

  // Time a function execution
  timing: (metric, duration, tags = {}) => {
    const tagArray = Object.entries(tags).map(([k, v]) => `${k}:${v}`);
    dogstatsd.timing(metric, duration, tagArray);
  },

  // Track function execution time
  async trackExecutionTime(metric, fn, tags = {}) {
    const start = Date.now();
    try {
      const result = await fn();
      const duration = Date.now() - start;
      this.timing(metric, duration, tags);
      return result;
    } catch (error) {
      const duration = Date.now() - start;
      this.timing(metric, duration, { ...tags, status: 'error' });
      throw error;
    }
  }
};

// Health check helper
export const healthCheck = {
  status: 'healthy',
  lastCheck: new Date(),
  checks: {
    vectorDB: true,
    openai: true,
    jetstream: true
  },

  update(component, isHealthy) {
    this.checks[component] = isHealthy;
    this.lastCheck = new Date();
    this.status = Object.values(this.checks).every(v => v) ? 'healthy' : 'unhealthy';

    // Send metric
    metrics.gauge('health.status', this.status === 'healthy' ? 1 : 0, {
      component
    });

    logger.info('Health check updated', {
      component,
      isHealthy,
      overallStatus: this.status
    });
  },

  getStatus() {
    return {
      status: this.status,
      timestamp: this.lastCheck,
      checks: this.checks
    };
  }
};

// Initialize logging directory
import fs from 'fs';
if (!fs.existsSync('logs')) {
  fs.mkdirSync('logs');
}

logger.info('Datadog monitoring initialized', {
  host: process.env.DD_AGENT_HOST || 'localhost',
  environment: process.env.NODE_ENV || 'development'
});
