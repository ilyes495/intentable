import { pipeline } from '@xenova/transformers';
import fs from 'fs/promises';

class LocalVectorDB {
  constructor() {
    this.embedder = null;
    this.opportunities = [];
    this.vectors = [];
    this.dbFile = './vector-db.json';
  }

  // Initialize the embedding model
  async initialize() {
    console.log('🔧 Initializing embedding model...');
    // Using a lightweight, fast embedding model
    this.embedder = await pipeline('feature-extraction', 'Xenova/all-MiniLM-L6-v2');
    console.log('✅ Embedding model ready!\n');
  }

  // Calculate cosine similarity between two vectors
  cosineSimilarity(vecA, vecB) {
    const dotProduct = vecA.reduce((sum, a, i) => sum + a * vecB[i], 0);
    const magnitudeA = Math.sqrt(vecA.reduce((sum, a) => sum + a * a, 0));
    const magnitudeB = Math.sqrt(vecB.reduce((sum, b) => sum + b * b, 0));
    return dotProduct / (magnitudeA * magnitudeB);
  }

  // Generate embedding for text
  async embed(text) {
    const output = await this.embedder(text, { pooling: 'mean', normalize: true });
    return Array.from(output.data);
  }

  // Index all volunteering opportunities
  async indexOpportunities() {
    try {
      console.log('📚 Loading volunteering opportunities...');
      const data = await fs.readFile('./volunteering.json', 'utf-8');
      const { volunteer_opportunities } = JSON.parse(data);

      console.log(`📊 Found ${volunteer_opportunities.length} opportunities`);
      console.log('🔄 Generating embeddings...\n');

      for (const opp of volunteer_opportunities) {
        // Create rich text representation
        const text = `${opp.title}. ${opp.organization}. ${opp.category}.
${opp.description}
Location: ${opp.location.borough}.
Schedule: ${opp.schedule.join(', ')}.
Skills: ${opp.skills_needed.join(', ')}.`;

        console.log(`⚙️  Processing: ${opp.title}...`);
        const embedding = await this.embed(text);

        this.opportunities.push(opp);
        this.vectors.push(embedding);

        console.log(`✅ Vectorized: ${opp.title}`);
      }

      // Save to disk for faster loading next time
      await this.saveToDisk();
      console.log('\n✨ All opportunities vectorized and saved!\n');

    } catch (error) {
      console.error('Error indexing opportunities:', error);
      throw error;
    }
  }

  // Save vectors to disk
  async saveToDisk() {
    const dbData = {
      opportunities: this.opportunities,
      vectors: this.vectors,
      timestamp: new Date().toISOString(),
      model: 'Xenova/all-MiniLM-L6-v2'
    };
    await fs.writeFile(this.dbFile, JSON.stringify(dbData, null, 2));
    console.log(`💾 Vector database saved to ${this.dbFile}`);
  }

  // Load vectors from disk (skip re-vectorization)
  async loadFromDisk() {
    try {
      console.log('📂 Loading existing vector database...');
      const data = await fs.readFile(this.dbFile, 'utf-8');
      const dbData = JSON.parse(data);

      this.opportunities = dbData.opportunities;
      this.vectors = dbData.vectors;

      console.log(`✅ Loaded ${this.opportunities.length} opportunities from disk`);
      console.log(`📅 Last updated: ${dbData.timestamp}\n`);
      return true;
    } catch (error) {
      console.log('ℹ️  No existing database found, will create new one\n');
      return false;
    }
  }

  // Search for similar opportunities
  async search(queryText, topK = 3) {
    console.log(`🔍 Searching for: "${queryText.substring(0, 100)}..."`);

    // Generate embedding for query
    const queryVector = await this.embed(queryText);

    // Calculate similarity with all opportunities
    const results = this.opportunities.map((opp, idx) => {
      const similarity = this.cosineSimilarity(queryVector, this.vectors[idx]);
      return {
        opportunity: opp,
        score: similarity
      };
    });

    // Sort by similarity and get top K
    results.sort((a, b) => b.score - a.score);
    const topResults = results.slice(0, topK);

    console.log(`✅ Found ${topResults.length} matches\n`);
    return topResults;
  }

  // Get summary of match
  generateSummary(queryText, matches) {
    const topMatch = matches[0];
    const categories = [...new Set(matches.map(m => m.opportunity.category))];

    return `Based on your interest, here are relevant volunteering opportunities in ${categories.join(' and ')}. The best match is "${topMatch.opportunity.title}" with ${topMatch.opportunity.organization} in ${topMatch.opportunity.location.borough}.`;
  }
}

export default LocalVectorDB;
