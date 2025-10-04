import WebSocket from 'ws';
import fs from 'fs/promises';
import LocalVectorDB from './vector-db.js';

const JETSTREAM = 'wss://jetstream2.us-east.bsky.network/subscribe?wantedCollections=app.bsky.feed.post';

// Keywords that indicate volunteering intent
const VOLUNTEERING_KEYWORDS = [
  'volunteer', 'volunteering', 'help out', 'give back', 'community service',
  'nonprofit', 'charity work', 'looking to help', 'want to volunteer',
  'volunteer opportunities', 'make a difference', 'serve community',
  'donate time', 'social impact', 'help others', 'mentoring', 'tutoring',
  'food bank', 'homeless shelter', 'animal shelter', 'cleanup', 'conservation',
  'soup kitchen', 'food pantry', 'community garden', 'park cleanup'
];

class VolunteerMatcher {
  constructor() {
    this.lastCursor = null;
    this.matches = [];
    this.vectorDB = new LocalVectorDB();
    this.postCount = 0;
    this.matchCount = 0;
  }

  // Initialize the vector database
  async initialize() {
    console.log('🤖 Volunteer Matching Agent Starting...\n');
    console.log('='.repeat(80) + '\n');

    // Initialize embedding model
    await this.vectorDB.initialize();

    // Try to load existing database, otherwise create new one
    const loaded = await this.vectorDB.loadFromDisk();
    if (!loaded) {
      await this.vectorDB.indexOpportunities();
    }
  }

  // Check if a post indicates volunteering intent
  hasVolunteeringIntent(text) {
    const lowerText = text.toLowerCase();
    return VOLUNTEERING_KEYWORDS.some(keyword => lowerText.includes(keyword));
  }

  // Match post with opportunities using local vector search
  async findMatchingOpportunities(post) {
    try {
      const matches = await this.vectorDB.search(post.text, 3);
      const summary = this.vectorDB.generateSummary(post.text, matches);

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
  async saveMatch(post, did, uri, matchData) {
    const match = {
      timestamp: new Date().toISOString(),
      post: {
        text: post.text,
        created_at: post.createdAt,
        author_did: did,
        post_uri: uri,
        post_url: `https://bsky.app/profile/${did}/post/${uri.split('/').pop()}`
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

  // Connect to Jetstream and process posts
  startStreaming() {
    console.log('🌊 Connecting to Bluesky Jetstream...\n');
    console.log('📊 Stats will update every 100 posts\n');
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

          this.postCount++;

          // Show progress every 100 posts
          if (this.postCount % 100 === 0) {
            console.log(`📈 Processed ${this.postCount} posts | Found ${this.matchCount} volunteering posts`);
          }

          // Check if post has volunteering intent
          if (this.hasVolunteeringIntent(post.text)) {
            this.matchCount++;

            console.log('\n' + '='.repeat(80));
            console.log('🎯 VOLUNTEERING INTENT DETECTED!');
            console.log('='.repeat(80));
            console.log(`👤 Author: ${did}`);
            console.log(`📝 Post: ${post.text}`);
            console.log(`🔗 URI: ${uri}`);
            console.log(`🔗 URL: https://bsky.app/profile/${did}/post/${uri.split('/').pop()}`);
            console.log('');

            // Find matching opportunities
            const matchData = await this.findMatchingOpportunities(post);

            if (matchData && matchData.results?.length > 0) {
              // Save the match
              const savedMatch = await this.saveMatch(post, did, uri, matchData);

              console.log('💡 AI Summary:');
              console.log(`   ${matchData.summary}\n`);

              console.log('📋 Top Matches:');
              savedMatch.matches.forEach((m, i) => {
                console.log(`\n  ${i + 1}. ${m.title}`);
                console.log(`     🏢 ${m.organization}`);
                console.log(`     📍 ${m.borough} | ${m.category}`);
                console.log(`     🎯 Relevance: ${(m.relevance_score * 100).toFixed(1)}%`);
                console.log(`     ⏰ ${m.time_commitment}`);
                console.log(`     📧 ${m.contact.email}`);
              });

              console.log('\n' + '='.repeat(80) + '\n');
            } else {
              console.log('❌ No matching opportunities found\n');
              console.log('='.repeat(80) + '\n');
            }
          }
        }
      } catch (e) {
        console.error('Parse error', e);
      }
    });

    ws.on('close', () => {
      console.log('\n⚠️  Connection closed. Reconnecting in 5 seconds...');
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

// Run the agent
const agent = new VolunteerMatcher();
agent.run().catch(console.error);
