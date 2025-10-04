import fs from 'fs/promises';
import LocalVectorDB from './vector-db.js';
import OpenAI from 'openai';
import dotenv from 'dotenv';

dotenv.config();

class MatcherTester {
  constructor() {
    this.vectorDB = new LocalVectorDB();
    this.openai = new OpenAI({
      apiKey: process.env.OPENAI_API_KEY
    });
    this.results = [];
  }

  async initialize() {
    console.log('🧪 Volunteer Matcher Testing Tool\n');
    console.log('='.repeat(80) + '\n');

    if (!process.env.OPENAI_API_KEY) {
      throw new Error('OPENAI_API_KEY not found in environment variables');
    }

    // Initialize embedding model
    await this.vectorDB.initialize();

    // Load existing database or create new one
    const loaded = await this.vectorDB.loadFromDisk();
    if (!loaded) {
      await this.vectorDB.indexOpportunities();
    }
  }

  async analyzePostBatch(posts) {
    console.log(`\n🤖 Analyzing ${posts.length} mock posts with OpenAI...\n`);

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
      "confidence": 0.0-1.0,
      "reasoning": "brief explanation"
    },
    ...
  ]
}

Posts to analyze:
${posts.map((p, i) => `[${i}] "${p.text}"`).join('\n')}`;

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
      console.log(`✅ OpenAI analysis complete!\n`);

      return analysis.results;

    } catch (error) {
      console.error('❌ OpenAI analysis failed:', error.message);
      throw error;
    }
  }

  async testMatching() {
    // Load mock posts
    const data = await fs.readFile('./mock-posts.json', 'utf-8');
    const { mock_posts, summary } = JSON.parse(data);

    console.log(`📊 Test Dataset: ${summary.total_posts} posts`);
    console.log(`   - Expected to match: ${summary.should_match}`);
    console.log(`   - Should not match: ${summary.should_not_match}`);
    console.log(`   - Edge cases: ${summary.should_not_match_well}`);

    // Analyze with OpenAI
    const analyses = await this.analyzePostBatch(mock_posts);

    // Process each result
    console.log('\n' + '='.repeat(80));
    console.log('📋 DETAILED RESULTS');
    console.log('='.repeat(80) + '\n');

    let correctDetections = 0;
    let falsePositives = 0;
    let falseNegatives = 0;

    for (let i = 0; i < analyses.length; i++) {
      const analysis = analyses[i];
      const post = mock_posts[i];

      console.log(`\n[${ i + 1}/${mock_posts.length}] ${post.id}`);
      console.log('-'.repeat(80));
      console.log(`📝 Post: "${post.text}"`);
      console.log(`🎯 Expected: ${post.expected}`);
      console.log(`🤖 AI Decision: ${analysis.has_volunteering_intent ? 'HAS INTENT' : 'NO INTENT'}`);
      console.log(`   Confidence: ${(analysis.confidence * 100).toFixed(1)}%`);
      console.log(`   Reasoning: ${analysis.reasoning}`);

      if (analysis.has_volunteering_intent && analysis.search_query) {
        console.log(`🔍 Search Query: "${analysis.search_query}"`);

        // Find matches
        const matches = await this.vectorDB.search(analysis.search_query, 3);

        console.log(`\n📊 Top 3 Matches:`);
        matches.forEach((match, idx) => {
          const isCorrectCategory = post.category === 'N/A' ? false :
            match.opportunity.category === post.category ||
            post.category.includes(match.opportunity.category);

          console.log(`\n   ${idx + 1}. ${match.opportunity.title}`);
          console.log(`      📍 ${match.opportunity.borough} | ${match.opportunity.category}`);
          console.log(`      🎯 Relevance: ${(match.score * 100).toFixed(1)}%`);
          console.log(`      ${isCorrectCategory ? '✅' : '⚠️ '} Category match: ${isCorrectCategory ? 'YES' : 'NO'}`);
        });

        // Store result
        this.results.push({
          post_id: post.id,
          post_text: post.text,
          expected: post.expected,
          ai_detected: true,
          confidence: analysis.confidence,
          search_query: analysis.search_query,
          top_match: matches[0] ? {
            title: matches[0].opportunity.title,
            category: matches[0].opportunity.category,
            score: matches[0].score
          } : null
        });

        // Check accuracy
        if (post.expected === 'should_match') {
          correctDetections++;
        } else if (post.expected === 'should_not_match') {
          falsePositives++;
        }

      } else {
        console.log(`❌ No volunteering intent detected`);

        this.results.push({
          post_id: post.id,
          post_text: post.text,
          expected: post.expected,
          ai_detected: false,
          confidence: analysis.confidence
        });

        // Check accuracy
        if (post.expected === 'should_match') {
          falseNegatives++;
        } else if (post.expected === 'should_not_match') {
          correctDetections++;
        }
      }
    }

    // Summary statistics
    console.log('\n\n' + '='.repeat(80));
    console.log('📊 TEST SUMMARY');
    console.log('='.repeat(80) + '\n');

    const detectedWithIntent = analyses.filter(a => a.has_volunteering_intent).length;
    const accuracy = ((correctDetections / mock_posts.length) * 100).toFixed(1);

    console.log(`Total Posts Analyzed: ${mock_posts.length}`);
    console.log(`Posts with Intent Detected: ${detectedWithIntent}`);
    console.log(`\n✅ Correct Detections: ${correctDetections}`);
    console.log(`❌ False Positives: ${falsePositives} (detected intent when shouldn't)`);
    console.log(`❌ False Negatives: ${falseNegatives} (missed intent when should detect)`);
    console.log(`\n🎯 Accuracy: ${accuracy}%`);

    // Save results to file
    await fs.writeFile(
      './test-results.json',
      JSON.stringify({
        summary: {
          total_posts: mock_posts.length,
          detected_with_intent: detectedWithIntent,
          correct_detections: correctDetections,
          false_positives: falsePositives,
          false_negatives: falseNegatives,
          accuracy: parseFloat(accuracy)
        },
        results: this.results,
        timestamp: new Date().toISOString()
      }, null, 2)
    );

    console.log(`\n💾 Detailed results saved to test-results.json\n`);
    console.log('='.repeat(80) + '\n');
  }

  async run() {
    try {
      await this.initialize();
      await this.testMatching();
    } catch (error) {
      console.error('Fatal error:', error);
      process.exit(1);
    }
  }
}

// Run the tester
const tester = new MatcherTester();
tester.run().catch(console.error);
