import WebSocket from 'ws';
import fs from 'fs/promises';

// Configuration
const API_URL = 'https://sdk.senso.ai/api/v1';
const API_KEY = process.env.SENSO_API_KEY || 'YOUR_API_KEY';
const JETSTREAM = 'wss://jetstream2.us-east.bsky.network/subscribe?wantedCollections=app.bsky.feed.post';

// Keywords that indicate volunteering intent
const VOLUNTEERING_KEYWORDS = [
  'volunteer', 'volunteering', 'help out', 'give back', 'community service',
  'nonprofit', 'charity work', 'looking to help', 'want to volunteer',
  'volunteer opportunities', 'make a difference', 'serve community',
  'donate time', 'social impact', 'help others', 'mentoring', 'tutoring',
  'food bank', 'homeless shelter', 'animal shelter', 'cleanup', 'conservation'
];

class VolunteerMatcher {
  constructor() {
    this.lastCursor = null;
    this.opportunitiesIndexed = false;
    this.matches = [];
  }

  // Step 1: Load and vectorize volunteering opportunities in Senso
  async indexOpportunities() {
    try {
      console.log('📚 Loading volunteering opportunities...');
      const data = await fs.readFile('./volunteering.json', 'utf-8');
      const { volunteer_opportunities } = JSON.parse(data);

      console.log(`📊 Found ${volunteer_opportunities.length} opportunities`);
      console.log('🔄 Indexing opportunities in Senso...\n');

      // Index each opportunity as a content item in Senso
      for (const opp of volunteer_opportunities) {
        const contentText = `# ${opp.title}

**Organization:** ${opp.organization}
**Category:** ${opp.category}
**Location:** ${opp.location.borough} - ${opp.location.address}

${opp.description}

**Time Commitment:** ${opp.time_commitment}
**Schedule:** ${opp.schedule.join(', ')}
**Skills Needed:** ${opp.skills_needed.join(', ')}
**Age Requirement:** ${opp.age_requirement}

**Contact:**
- Email: ${opp.contact.email}
- Phone: ${opp.contact.phone}
- Website: ${opp.contact.website}`;

        const response = await fetch(`${API_URL}/content/raw`, {
          method: 'POST',
          headers: {
            'X-API-Key': API_KEY,
            'Content-Type': 'application/json'
          },
          body: JSON.stringify({
            title: opp.title,
            summary: `${opp.category} opportunity with ${opp.organization} in ${opp.location.borough}`,
            text: contentText,
            metadata: {
              opportunity_id: opp.id,
              category: opp.category,
              borough: opp.location.borough,
              organization: opp.organization
            }
          })
        });

        if (response.ok) {
          const result = await response.json();
          console.log(`✅ Indexed: ${opp.title} (ID: ${result.id})`);
        } else {
          const error = await response.text();
          console.error(`❌ Failed to index ${opp.title}: ${error}`);
        }

        // Rate limiting - wait between requests
        await new Promise(resolve => setTimeout(resolve, 500));
      }

      console.log('\n✨ All opportunities indexed in Senso!\n');
      this.opportunitiesIndexed = true;

      // Wait for Senso to process all content
      console.log('⏳ Waiting for Senso to process content...');
      await new Promise(resolve => setTimeout(resolve, 5000));

    } catch (error) {
      console.error('Error indexing opportunities:', error);
      throw error;
    }
  }

  // Step 2: Check if a post indicates volunteering intent
  hasVolunteeringIntent(text) {
    const lowerText = text.toLowerCase();
    return VOLUNTEERING_KEYWORDS.some(keyword => lowerText.includes(keyword));
  }

  // Step 3: Match post with opportunities using Senso semantic search
  async findMatchingOpportunities(post) {
    try {
      const response = await fetch(`${API_URL}/search`, {
        method: 'POST',
        headers: {
          'X-API-Key': API_KEY,
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({
          query: post.text,
          max_results: 3
        })
      });

      if (!response.ok) {
        throw new Error(`Search failed: ${response.statusText}`);
      }

      const result = await response.json();
      return result;

    } catch (error) {
      console.error('Error searching for matches:', error);
      return null;
    }
  }

  // Step 4: Save match data
  async saveMatch(post, did, uri, matches) {
    const matchData = {
      timestamp: new Date().toISOString(),
      post: {
        text: post.text,
        created_at: post.createdAt,
        author_did: did,
        post_uri: uri,
        post_url: `https://bsky.app/profile/${did}/post/${uri.split('/').pop()}`
      },
      matches: matches.results?.map(r => ({
        title: r.metadata?.title || 'Unknown',
        organization: r.metadata?.organization,
        category: r.metadata?.category,
        borough: r.metadata?.borough,
        relevance_score: r.score,
        excerpt: r.text?.substring(0, 200)
      })) || [],
      ai_answer: matches.answer
    };

    this.matches.push(matchData);

    // Save to file
    await fs.writeFile(
      './matches.json',
      JSON.stringify({ matches: this.matches, total: this.matches.length }, null, 2)
    );

    return matchData;
  }

  // Step 5: Connect to Jetstream and process posts
  startStreaming() {
    console.log('🌊 Connecting to Bluesky Jetstream...\n');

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

          // Check if post has volunteering intent
          if (this.hasVolunteeringIntent(post.text)) {
            console.log('🎯 VOLUNTEERING INTENT DETECTED!');
            console.log(`👤 Author: ${did}`);
            console.log(`📝 Post: ${post.text.substring(0, 100)}...`);
            console.log(`🔗 URI: ${uri}\n`);

            // Find matching opportunities
            console.log('🔍 Searching for matching opportunities...');
            const matches = await this.findMatchingOpportunities(post);

            if (matches && matches.results?.length > 0) {
              console.log(`✅ Found ${matches.results.length} matching opportunities!\n`);

              // Save the match
              const matchData = await this.saveMatch(post, did, uri, matches);

              console.log('💡 AI Suggestion:', matches.answer);
              console.log('\n📋 Top Matches:');
              matchData.matches.forEach((m, i) => {
                console.log(`  ${i + 1}. ${m.title} (${m.organization})`);
                console.log(`     📍 ${m.borough} | ${m.category}`);
                console.log(`     🎯 Relevance: ${(m.relevance_score * 100).toFixed(1)}%`);
              });
              console.log('\n' + '='.repeat(80) + '\n');
            } else {
              console.log('❌ No matching opportunities found\n');
            }
          }
        }
      } catch (e) {
        console.error('Parse error', e);
      }
    });

    ws.on('close', () => {
      console.log('Connection closed. Reconnecting in 5 seconds...');
      setTimeout(() => this.startStreaming(), 5000);
    });

    ws.on('error', (err) => {
      console.error('WebSocket error:', err);
      ws.close();
    });
  }

  // Main run method
  async run() {
    console.log('🤖 Volunteer Matching Agent Starting...\n');
    console.log('=' .repeat(80) + '\n');

    // Step 1: Index all opportunities
    await this.indexOpportunities();

    // Step 2: Start streaming and matching
    this.startStreaming();
  }
}

// Run the agent
const agent = new VolunteerMatcher();
agent.run().catch(console.error);
