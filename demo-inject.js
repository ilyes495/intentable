import fs from 'fs/promises';
import LocalVectorDB from './vector-db.js';

const WEB_SERVER_URL = 'http://localhost:3000';

// Demo posts to inject
const demoPosts = [
  {
    text: "I'd love to volunteer at an animal shelter this weekend! Anyone know good places in Manhattan?",
    did: "did:plc:demo001",
    confidence: 0.95,
    searchQuery: "animal shelter volunteer weekend Manhattan dogs cats"
  },
  {
    text: "Looking to give back to my community. Interested in helping with food distribution in Brooklyn.",
    did: "did:plc:demo002",
    confidence: 0.92,
    searchQuery: "food distribution volunteer Brooklyn community service food bank"
  },
  {
    text: "I want to mentor young girls learning to code. Any programs in NYC?",
    did: "did:plc:demo003",
    confidence: 0.89,
    searchQuery: "mentor girls coding technology education NYC programming"
  },
  {
    text: "Looking for weekend opportunities to help clean up Central Park. Love outdoor work!",
    did: "did:plc:demo004",
    confidence: 0.91,
    searchQuery: "park cleanup volunteer Central Park weekend outdoor environmental"
  },
  {
    text: "I want to help serve meals at homeless shelters in the evenings. Where can I sign up?",
    did: "did:plc:demo005",
    confidence: 0.94,
    searchQuery: "homeless shelter meal service evening volunteer food serving"
  }
];

class DemoInjector {
  constructor() {
    this.vectorDB = new LocalVectorDB();
    this.matches = [];
  }

  async initialize() {
    console.log('🎬 Demo Data Injection Tool\n');
    console.log('='.repeat(80) + '\n');

    await this.vectorDB.initialize();

    const loaded = await this.vectorDB.loadFromDisk();
    if (!loaded) {
      await this.vectorDB.indexOpportunities();
    }
  }

  async injectMatch(demoPost, index, total) {
    console.log(`\n[${index + 1}/${total}] Injecting demo match...`);
    console.log('-'.repeat(80));
    console.log(`📝 Post: "${demoPost.text}"`);
    console.log(`🔍 Search Query: "${demoPost.searchQuery}"`);

    // Find matches using vector search
    const matches = await this.vectorDB.search(demoPost.searchQuery, 3);
    const summary = this.vectorDB.generateSummary(demoPost.searchQuery, matches);

    // Create match object
    const timestamp = new Date(Date.now() - (total - index) * 60000); // Stagger timestamps
    const matchData = {
      timestamp: timestamp.toISOString(),
      post: {
        text: demoPost.text,
        created_at: timestamp.toISOString(),
        author_did: demoPost.did,
        post_uri: `at://${demoPost.did}/app.bsky.feed.post/demo${index}`,
        post_url: `https://bsky.app/profile/${demoPost.did}/post/demo${index}`
      },
      analysis: {
        search_query: demoPost.searchQuery,
        confidence: demoPost.confidence
      },
      matches: matches.map(r => ({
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
      ai_summary: summary
    };

    // Show matches
    console.log(`\n📊 Top Matches:`);
    matchData.matches.forEach((m, idx) => {
      console.log(`  ${idx + 1}. ${m.title} (${(m.relevance_score * 100).toFixed(1)}%)`);
      console.log(`     📍 ${m.borough} | ${m.category}`);
    });

    this.matches.push(matchData);

    // Send to web server if running
    try {
      const response = await fetch(`${WEB_SERVER_URL}/api/matches`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(matchData)
      });

      if (response.ok) {
        console.log(`✅ Sent to web interface`);
      }
    } catch (error) {
      console.log(`⚠️  Web server not running (that's okay)`);
    }

    // Small delay between injections
    await new Promise(resolve => setTimeout(resolve, 500));
  }

  async run() {
    await this.initialize();

    console.log(`\n🎬 Injecting ${demoPosts.length} demo matches...\n`);

    for (let i = 0; i < demoPosts.length; i++) {
      await this.injectMatch(demoPosts[i], i, demoPosts.length);
    }

    // Save to matches.json
    console.log('\n' + '='.repeat(80));
    console.log('💾 Saving to matches.json...');

    // Load existing matches if any
    let existingMatches = [];
    try {
      const data = await fs.readFile('./matches.json', 'utf-8');
      const parsed = JSON.parse(data);
      existingMatches = parsed.matches || [];
    } catch (error) {
      // No existing matches
    }

    // Combine and save
    const allMatches = [...this.matches, ...existingMatches];
    await fs.writeFile(
      './matches.json',
      JSON.stringify({
        matches: allMatches,
        total: allMatches.length,
        last_updated: new Date().toISOString()
      }, null, 2)
    );

    console.log(`✅ Saved ${allMatches.length} total matches`);

    // Update stats on web server
    try {
      await fetch(`${WEB_SERVER_URL}/api/stats`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          totalPosts: 2500,
          matchCount: allMatches.length,
          batchCount: 5
        })
      });
      console.log(`✅ Updated web interface stats`);
    } catch (error) {
      // Web server not running
    }

    console.log('\n' + '='.repeat(80));
    console.log('\n🎉 Demo injection complete!');
    console.log('\n💡 Tips:');
    console.log('   - If web server is running, open http://localhost:3000');
    console.log('   - Check the "All Matches" tab to see all demo data');
    console.log('   - Demo matches are timestamped in the past few minutes');
    console.log('   - Run this script again to add more demo matches\n');
  }
}

const injector = new DemoInjector();
injector.run().catch(console.error);
