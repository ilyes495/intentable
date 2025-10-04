import WebSocket from 'ws';
import fs from 'fs/promises';
import LocalVectorDB from './vector-db.js';
import OpenAI from 'openai';
import dotenv from 'dotenv';

dotenv.config();

const JETSTREAM = 'wss://jetstream2.us-east.bsky.network/subscribe?wantedCollections=app.bsky.feed.post';
const BATCH_INTERVAL = 30000; // 30 seconds in milliseconds

class VolunteerMatcher {
  constructor() {
    this.lastCursor = null;
    this.matches = [];
    this.vectorDB = new LocalVectorDB();
    this.postCount = 0;
    this.matchCount = 0;

    // Batch processing
    this.postBatch = [];
    this.batchTimer = null;

    // OpenAI client
    this.openai = new OpenAI({
      apiKey: process.env.OPENAI_API_KEY
    });
  }

  // Initialize the vector database
  async initialize() {
    console.log('🤖 Volunteer Matching Agent Starting (OpenAI-Powered)...\n');
    console.log('='.repeat(80) + '\n');

    if (!process.env.OPENAI_API_KEY) {
      throw new Error('OPENAI_API_KEY not found in environment variables');
    }

    // Initialize embedding model
    await this.vectorDB.initialize();

    // Try to load existing database, otherwise create new one
    const loaded = await this.vectorDB.loadFromDisk();
    if (!loaded) {
      await this.vectorDB.indexOpportunities();
    }
  }

  // Use OpenAI to detect volunteering intent and extract semantic features
  async analyzePostBatch(posts) {
    if (posts.length === 0) return [];

    console.log(`\n🤖 Analyzing batch of ${posts.length} posts with OpenAI...`);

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

      const analysis = JSON.parse(completion.choices[0].message.content);
      console.log(`✅ OpenAI analysis complete: ${analysis.results.filter(r => r.has_volunteering_intent).length} posts with volunteering intent`);

      return analysis.results;

    } catch (error) {
      console.error('❌ OpenAI analysis failed:', error.message);
      return [];
    }
  }

  // Process a batch of posts
  async processBatch() {
    if (this.postBatch.length === 0) return;

    const batch = [...this.postBatch];
    this.postBatch = [];

    console.log('\n' + '='.repeat(80));
    console.log(`📦 Processing batch of ${batch.length} posts`);
    console.log('='.repeat(80));

    // Analyze with OpenAI
    const analyses = await this.analyzePostBatch(batch);

    // Process each post with volunteering intent
    for (let i = 0; i < analyses.length; i++) {
      const analysis = analyses[i];

      if (analysis.has_volunteering_intent && analysis.search_query) {
        this.matchCount++;
        const postData = batch[analysis.post_index];

        console.log('\n' + '-'.repeat(80));
        console.log('🎯 VOLUNTEERING INTENT DETECTED!');
        console.log('-'.repeat(80));
        console.log(`👤 Author: ${postData.did}`);
        console.log(`📝 Post: ${postData.post.text}`);
        console.log(`🔗 URL: ${postData.url}`);
        console.log(`🎯 Confidence: ${(analysis.confidence * 100).toFixed(1)}%`);
        console.log(`🔍 Search Query: "${analysis.search_query}"\n`);

        // Find matching opportunities using the semantic query
        const matchData = await this.findMatchingOpportunities(analysis.search_query, postData);

        if (matchData && matchData.results?.length > 0) {
          // Save the match
          const savedMatch = await this.saveMatch(postData, matchData, analysis);

          console.log('💡 AI Summary:');
          console.log(`   ${matchData.summary}\n`);

          console.log('📋 Top Matches:');
          savedMatch.matches.forEach((m, idx) => {
            console.log(`\n  ${idx + 1}. ${m.title}`);
            console.log(`     🏢 ${m.organization}`);
            console.log(`     📍 ${m.borough} | ${m.category}`);
            console.log(`     🎯 Relevance: ${(m.relevance_score * 100).toFixed(1)}%`);
            console.log(`     ⏰ ${m.time_commitment}`);
            console.log(`     📧 ${m.contact.email}`);
          });
        } else {
          console.log('❌ No matching opportunities found');
        }
        console.log('-'.repeat(80));
      }
    }

    console.log('\n' + '='.repeat(80));
    console.log(`✅ Batch processing complete`);
    console.log('='.repeat(80) + '\n');
  }

  // Match using semantic query from OpenAI
  async findMatchingOpportunities(searchQuery, postData) {
    try {
      const matches = await this.vectorDB.search(searchQuery, 3);
      const summary = this.vectorDB.generateSummary(searchQuery, matches);

      return {
        results: matches,
        summary: summary
      };
    } catch (error) {
      console.error('Error searching for matches:', error);
      return null;
    }
  }

  // Save match data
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

    // Save to file
    await fs.writeFile(
      './matches.json',
      JSON.stringify({
        matches: this.matches,
        total: this.matches.length,
        last_updated: new Date().toISOString()
      }, null, 2)
    );

    return match;
  }

  // Add post to batch
  addToBatch(postData) {
    this.postBatch.push(postData);

    // Clear existing timer
    if (this.batchTimer) {
      clearTimeout(this.batchTimer);
    }

    // Set new timer to process batch after 30 seconds
    this.batchTimer = setTimeout(() => {
      this.processBatch();
    }, BATCH_INTERVAL);
  }

  // Connect to Jetstream and collect posts
  startStreaming() {
    console.log('🌊 Connecting to Bluesky Jetstream...\n');
    console.log(`📦 Batching posts every ${BATCH_INTERVAL / 1000} seconds\n`);
    console.log('='.repeat(80) + '\n');

    const ws = new WebSocket(
      this.lastCursor ? `${JETSTREAM}&cursor=${this.lastCursor}` : JETSTREAM
    );

    ws.on('message', async (buf) => {
      try {
        const evt = JSON.parse(buf.toString());

        // Track cursor for gapless resume
        if (evt.time_us) this.lastCursor = evt.time_us;

        // Only process new posts
        if (evt.kind === 'commit' &&
            evt.commit?.operation === 'create' &&
            evt.commit.collection === 'app.bsky.feed.post') {

          const post = evt.commit.record;
          const did = evt.did;
          const uri = `at://${did}/app.bsky.feed.post/${evt.commit.rkey}`;
          const url = `https://bsky.app/profile/${did}/post/${uri.split('/').pop()}`;

          this.postCount++;

          // Show progress every 100 posts
          if (this.postCount % 100 === 0) {
            console.log(`📈 Processed ${this.postCount} posts | Batch size: ${this.postBatch.length} | Matches found: ${this.matchCount}`);
          }

          // Add to batch
          this.addToBatch({
            post,
            did,
            uri,
            url
          });
        }
      } catch (e) {
        console.error('Parse error', e);
      }
    });

    ws.on('close', () => {
      console.log('\n⚠️  Connection closed. Reconnecting in 5 seconds...');

      // Process remaining batch before reconnecting
      if (this.postBatch.length > 0) {
        this.processBatch();
      }

      setTimeout(() => this.startStreaming(), 5000);
    });

    ws.on('error', (err) => {
      console.error('WebSocket error:', err);
      ws.close();
    });
  }

  // Main run method
  async run() {
    try {
      await this.initialize();
      this.startStreaming();
    } catch (error) {
      console.error('Fatal error:', error);
      process.exit(1);
    }
  }
}

// Handle graceful shutdown
process.on('SIGINT', async () => {
  console.log('\n\n🛑 Shutting down gracefully...');
  process.exit(0);
});

// Run the agent
const agent = new VolunteerMatcher();
agent.run().catch(console.error);
