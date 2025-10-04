import WebSocket from 'ws';
import fs from 'fs/promises';
import LocalVectorDB from './vector-db.js';
import OpenAI from 'openai';
import dotenv from 'dotenv';
import { logger, metrics, healthCheck } from './datadog-setup.js';

dotenv.config();

const JETSTREAM = 'wss://jetstream2.us-east.bsky.network/subscribe?wantedCollections=app.bsky.feed.post';
const BATCH_INTERVAL = 30000;
const WEB_SERVER_URL = 'http://localhost:3000';

class VolunteerMatcherMonitored {
  constructor() {
    this.lastCursor = null;
    this.matches = [];
    this.vectorDB = new LocalVectorDB();
    this.postCount = 0;
    this.matchCount = 0;
    this.batchCount = 0;

    this.postBatch = [];
    this.batchTimer = null;

    this.openai = new OpenAI({
      apiKey: process.env.OPENAI_API_KEY
    });

    // Monitoring
    this.startTime = Date.now();
    this.lastMetricsReport = Date.now();
  }

  async updateStats() {
    try {
      await fetch(`${WEB_SERVER_URL}/api/stats`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          totalPosts: this.postCount,
          matchCount: this.matchCount,
          batchCount: this.batchCount
        })
      });
    } catch (error) {
      // Web server might not be running
    }
  }

  async sendMatch(matchData) {
    try {
      await fetch(`${WEB_SERVER_URL}/api/matches`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(matchData)
      });
    } catch (error) {
      // Web server might not be running
    }
  }

  // Report metrics periodically
  reportMetrics() {
    const now = Date.now();
    const uptime = (now - this.startTime) / 1000; // seconds

    // Gauge metrics (current values)
    metrics.gauge('posts.total', this.postCount);
    metrics.gauge('matches.total', this.matchCount);
    metrics.gauge('batches.total', this.batchCount);
    metrics.gauge('batch.current_size', this.postBatch.length);
    metrics.gauge('uptime.seconds', uptime);

    // Match rate
    if (this.postCount > 0) {
      const matchRate = (this.matchCount / this.postCount) * 100;
      metrics.gauge('matches.rate_percentage', matchRate);
    }

    logger.info('Metrics reported', {
      posts: this.postCount,
      matches: this.matchCount,
      batches: this.batchCount,
      uptime: Math.floor(uptime)
    });
  }

  async initialize() {
    logger.info('Starting Volunteer Matcher with Datadog monitoring', {
      openai_configured: !!process.env.OPENAI_API_KEY,
      batch_interval: BATCH_INTERVAL
    });

    if (!process.env.OPENAI_API_KEY) {
      logger.error('OPENAI_API_KEY not found in environment');
      throw new Error('OPENAI_API_KEY not found in environment variables');
    }

    console.log('🤖 Volunteer Matching Agent Starting (Monitored with Datadog)...\n');
    console.log('='.repeat(80) + '\n');
    console.log('📊 Monitoring: Datadog metrics and logging enabled\n');
    console.log('💡 Web Interface: http://localhost:3000\n');

    // Initialize vector database
    try {
      await this.vectorDB.initialize();
      const loaded = await this.vectorDB.loadFromDisk();
      if (!loaded) {
        await this.vectorDB.indexOpportunities();
      }
      healthCheck.update('vectorDB', true);
      metrics.increment('startup.vectordb.success');
      logger.info('Vector database initialized successfully');
    } catch (error) {
      healthCheck.update('vectorDB', false);
      metrics.increment('startup.vectordb.error');
      logger.error('Failed to initialize vector database', { error: error.message });
      throw error;
    }

    // Start metrics reporting interval (every 60 seconds)
    setInterval(() => this.reportMetrics(), 60000);
  }

  async analyzePostBatch(posts) {
    if (posts.length === 0) return [];

    logger.info('Starting OpenAI batch analysis', { batch_size: posts.length });
    this.batchCount++;

    const start = Date.now();

    try {
      const prompt = `You are an AI assistant that detects volunteering intent in social media posts.

Analyze each post below and determine:
1. Does it express interest in volunteering? (yes/no)
2. If yes, extract a semantic search query that would help match them with volunteering opportunities.

The search query should be concise and focused on:
- Type of volunteering (e.g., "food distribution", "animal care", "tutoring kids")
- Location preferences (e.g., "Brooklyn", "Manhattan", "NYC")
- Skills or interests (e.g., "teaching", "outdoor work", "technology")
- Time preferences (e.g., "weekends", "evenings")

Respond in JSON format:
{
  "results": [
    {
      "post_index": 0,
      "has_volunteering_intent": true/false,
      "search_query": "semantic search query here" or null,
      "confidence": 0.0-1.0
    },
    ...
  ]
}

Posts to analyze:
${posts.map((p, i) => `[${i}] "${p.post.text}"`).join('\n')}`;

      const completion = await this.openai.chat.completions.create({
        model: "gpt-4o-mini",
        messages: [
          {
            role: "system",
            content: "You are a volunteering intent detection expert. Respond only with valid JSON."
          },
          {
            role: "user",
            content: prompt
          }
        ],
        response_format: { type: "json_object" },
        temperature: 0.3
      });

      const duration = Date.now() - start;
      const analysis = JSON.parse(completion.choices[0].message.content);
      const intentCount = analysis.results.filter(r => r.has_volunteering_intent).length;

      // Metrics
      metrics.timing('openai.analysis.duration', duration);
      metrics.histogram('batch.size', posts.length);
      metrics.increment('openai.requests.success');
      metrics.gauge('openai.intent_detected', intentCount);
      metrics.gauge('openai.intent_rate', (intentCount / posts.length) * 100);

      logger.info('OpenAI analysis complete', {
        batch_size: posts.length,
        intent_detected: intentCount,
        duration_ms: duration,
        tokens_used: completion.usage?.total_tokens
      });

      healthCheck.update('openai', true);
      console.log(`✅ OpenAI analysis complete: ${intentCount} posts with volunteering intent`);

      return analysis.results;

    } catch (error) {
      const duration = Date.now() - start;
      metrics.timing('openai.analysis.duration', duration, { status: 'error' });
      metrics.increment('openai.requests.error');
      healthCheck.update('openai', false);

      logger.error('OpenAI analysis failed', {
        error: error.message,
        batch_size: posts.length,
        duration_ms: duration
      });

      console.error('❌ OpenAI analysis failed:', error.message);
      return [];
    }
  }

  async processBatch() {
    if (this.postBatch.length === 0) return;

    const batch = [...this.postBatch];
    this.postBatch = [];

    logger.info('Processing batch', {
      batch_number: this.batchCount + 1,
      batch_size: batch.length
    });

    console.log('\n' + '='.repeat(80));
    console.log(`📦 Processing batch ${this.batchCount + 1} with ${batch.length} posts`);
    console.log('='.repeat(80));

    const batchStart = Date.now();
    const analyses = await this.analyzePostBatch(batch);

    for (let i = 0; i < analyses.length; i++) {
      const analysis = analyses[i];

      if (analysis.has_volunteering_intent && analysis.search_query) {
        this.matchCount++;
        const postData = batch[analysis.post_index];

        // Metrics
        metrics.increment('matches.found');
        metrics.histogram('match.confidence', analysis.confidence * 100);

        logger.info('Volunteering intent detected', {
          author: postData.did,
          confidence: analysis.confidence,
          search_query: analysis.search_query,
          post_preview: postData.post.text.substring(0, 100)
        });

        console.log('\n' + '-'.repeat(80));
        console.log('🎯 VOLUNTEERING INTENT DETECTED!');
        console.log('-'.repeat(80));
        console.log(`👤 Author: ${postData.did}`);
        console.log(`📝 Post: ${postData.post.text}`);
        console.log(`🎯 Confidence: ${(analysis.confidence * 100).toFixed(1)}%`);
        console.log(`🔍 Search Query: "${analysis.search_query}"\n`);

        const matchStart = Date.now();
        const matchData = await this.findMatchingOpportunities(analysis.search_query, postData);
        const matchDuration = Date.now() - matchStart;

        metrics.timing('vector_search.duration', matchDuration);

        if (matchData && matchData.results?.length > 0) {
          const savedMatch = await this.saveMatch(postData, matchData, analysis);

          // Track match quality
          const topScore = matchData.results[0].score;
          metrics.histogram('match.top_score', topScore * 100);

          logger.info('Match completed', {
            num_opportunities: matchData.results.length,
            top_score: topScore,
            top_match: matchData.results[0].opportunity.title,
            search_duration_ms: matchDuration
          });

          console.log('💡 AI Summary:');
          console.log(`   ${matchData.summary}\n`);

          console.log('📋 Top Matches:');
          savedMatch.matches.forEach((m, idx) => {
            console.log(`\n  ${idx + 1}. ${m.title}`);
            console.log(`     🏢 ${m.organization}`);
            console.log(`     📍 ${m.borough} | ${m.category}`);
            console.log(`     🎯 Relevance: ${(m.relevance_score * 100).toFixed(1)}%`);
          });

          await this.sendMatch(savedMatch);
        }
        console.log('-'.repeat(80));
      }
    }

    const batchDuration = Date.now() - batchStart;
    metrics.timing('batch.processing.duration', batchDuration);

    logger.info('Batch processing complete', {
      batch_number: this.batchCount,
      duration_ms: batchDuration,
      matches_in_batch: analyses.filter(a => a.has_volunteering_intent).length
    });

    console.log('\n' + '='.repeat(80));
    console.log(`✅ Batch ${this.batchCount} complete (${batchDuration}ms)`);
    console.log('='.repeat(80) + '\n');

    await this.updateStats();
  }

  async findMatchingOpportunities(searchQuery, postData) {
    try {
      const matches = await this.vectorDB.search(searchQuery, 3);
      const summary = this.vectorDB.generateSummary(searchQuery, matches);
      return { results: matches, summary: summary };
    } catch (error) {
      logger.error('Vector search failed', { error: error.message });
      metrics.increment('vector_search.error');
      return null;
    }
  }

  async saveMatch(postData, matchData, analysis) {
    const match = {
      timestamp: new Date().toISOString(),
      post: {
        text: postData.post.text,
        created_at: postData.post.createdAt,
        author_did: postData.did,
        post_uri: postData.uri,
        post_url: postData.url
      },
      analysis: {
        search_query: analysis.search_query,
        confidence: analysis.confidence
      },
      matches: matchData.results.map(r => ({
        id: r.opportunity.id,
        title: r.opportunity.title,
        organization: r.opportunity.organization,
        category: r.opportunity.category,
        borough: r.opportunity.location.borough,
        relevance_score: r.score,
        description: r.opportunity.description,
        contact: r.opportunity.contact,
        schedule: r.opportunity.schedule,
        time_commitment: r.opportunity.time_commitment
      })),
      ai_summary: matchData.summary
    };

    this.matches.push(match);

    try {
      await fs.writeFile(
        './matches.json',
        JSON.stringify({
          matches: this.matches,
          total: this.matches.length,
          last_updated: new Date().toISOString()
        }, null, 2)
      );
      metrics.increment('matches.saved');
    } catch (error) {
      logger.error('Failed to save match', { error: error.message });
      metrics.increment('matches.save_error');
    }

    return match;
  }

  addToBatch(postData) {
    this.postBatch.push(postData);

    if (this.batchTimer) {
      clearTimeout(this.batchTimer);
    }

    this.batchTimer = setTimeout(() => {
      this.processBatch();
    }, BATCH_INTERVAL);
  }

  startStreaming() {
    logger.info('Connecting to Bluesky Jetstream');

    console.log('🌊 Connecting to Bluesky Jetstream...\n');
    console.log(`📦 Batching posts every ${BATCH_INTERVAL / 1000} seconds\n`);
    console.log('='.repeat(80) + '\n');

    const ws = new WebSocket(
      this.lastCursor ? `${JETSTREAM}&cursor=${this.lastCursor}` : JETSTREAM
    );

    ws.on('open', () => {
      healthCheck.update('jetstream', true);
      metrics.increment('jetstream.connection.open');
      logger.info('Jetstream connection established');
    });

    ws.on('message', async (buf) => {
      try {
        const evt = JSON.parse(buf.toString());

        if (evt.time_us) this.lastCursor = evt.time_us;

        if (evt.kind === 'commit' &&
            evt.commit?.operation === 'create' &&
            evt.commit.collection === 'app.bsky.feed.post') {

          const post = evt.commit.record;
          const did = evt.did;
          const uri = `at://${did}/app.bsky.feed.post/${evt.commit.rkey}`;
          const url = `https://bsky.app/profile/${did}/post/${uri.split('/').pop()}`;

          this.postCount++;
          metrics.increment('posts.received');

          if (this.postCount % 100 === 0) {
            console.log(`📈 Processed ${this.postCount} posts | Batch size: ${this.postBatch.length} | Matches: ${this.matchCount}`);
            this.reportMetrics();
            await this.updateStats();
          }

          this.addToBatch({ post, did, uri, url });
        }
      } catch (e) {
        logger.error('Post parsing error', { error: e.message });
        metrics.increment('posts.parse_error');
      }
    });

    ws.on('close', () => {
      healthCheck.update('jetstream', false);
      metrics.increment('jetstream.connection.close');
      logger.warn('Jetstream connection closed, reconnecting in 5s');

      console.log('\n⚠️  Connection closed. Reconnecting in 5 seconds...');

      if (this.postBatch.length > 0) {
        this.processBatch();
      }

      setTimeout(() => this.startStreaming(), 5000);
    });

    ws.on('error', (err) => {
      healthCheck.update('jetstream', false);
      metrics.increment('jetstream.connection.error');
      logger.error('Jetstream error', { error: err.message });
      console.error('WebSocket error:', err);
      ws.close();
    });
  }

  async run() {
    try {
      metrics.increment('app.start');
      await this.initialize();
      this.startStreaming();
    } catch (error) {
      metrics.increment('app.fatal_error');
      logger.error('Fatal error', { error: error.message, stack: error.stack });
      console.error('Fatal error:', error);
      process.exit(1);
    }
  }
}

process.on('SIGINT', async () => {
  logger.info('Shutting down gracefully');
  metrics.increment('app.shutdown');
  console.log('\n\n🛑 Shutting down gracefully...');
  process.exit(0);
});

const agent = new VolunteerMatcherMonitored();
agent.run().catch(console.error);
