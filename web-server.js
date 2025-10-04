import express from 'express';
import cors from 'cors';
import { WebSocketServer } from 'ws';
import { createServer } from 'http';
import fs from 'fs/promises';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();
const server = createServer(app);
const wss = new WebSocketServer({ server });

app.use(cors());
app.use(express.json());
app.use(express.static('public'));

// Store for real-time updates
let stats = {
  totalPosts: 0,
  matchCount: 0,
  batchCount: 0,
  lastUpdate: new Date().toISOString()
};

let recentMatches = [];
const MAX_RECENT_MATCHES = 50;

// Broadcast to all connected clients
function broadcast(data) {
  wss.clients.forEach(client => {
    if (client.readyState === 1) { // WebSocket.OPEN
      client.send(JSON.stringify(data));
    }
  });
}

// API: Get all matches
app.get('/api/matches', async (req, res) => {
  try {
    const data = await fs.readFile('./matches.json', 'utf-8');
    const matches = JSON.parse(data);
    res.json(matches);
  } catch (error) {
    res.json({ matches: [], total: 0 });
  }
});

// API: Get recent matches
app.get('/api/matches/recent', async (req, res) => {
  res.json({
    matches: recentMatches,
    total: recentMatches.length
  });
});

// API: Get statistics
app.get('/api/stats', async (req, res) => {
  res.json(stats);
});

// API: Get opportunities
app.get('/api/opportunities', async (req, res) => {
  try {
    const data = await fs.readFile('./volunteering.json', 'utf-8');
    const opportunities = JSON.parse(data);
    res.json(opportunities);
  } catch (error) {
    res.status(500).json({ error: 'Failed to load opportunities' });
  }
});

// API: Update stats (called by the matcher)
app.post('/api/stats', (req, res) => {
  stats = { ...stats, ...req.body, lastUpdate: new Date().toISOString() };
  broadcast({ type: 'stats', data: stats });
  res.json({ success: true });
});

// API: Add new match (called by the matcher)
app.post('/api/matches', async (req, res) => {
  const match = req.body;

  // Add to recent matches
  recentMatches.unshift(match);
  if (recentMatches.length > MAX_RECENT_MATCHES) {
    recentMatches = recentMatches.slice(0, MAX_RECENT_MATCHES);
  }

  // Broadcast to clients
  broadcast({ type: 'new_match', data: match });

  res.json({ success: true });
});

// WebSocket connection
wss.on('connection', (ws) => {
  console.log('🔌 New WebSocket client connected');

  // Send current stats on connect
  ws.send(JSON.stringify({ type: 'stats', data: stats }));
  ws.send(JSON.stringify({ type: 'recent_matches', data: recentMatches }));

  ws.on('close', () => {
    console.log('🔌 WebSocket client disconnected');
  });
});

const PORT = process.env.PORT || 3000;

server.listen(PORT, () => {
  console.log('\n🌐 Volunteer Matcher Web Interface');
  console.log('='.repeat(50));
  console.log(`\n🚀 Server running at http://localhost:${PORT}`);
  console.log(`📊 Dashboard: http://localhost:${PORT}`);
  console.log(`📡 API: http://localhost:${PORT}/api/matches`);
  console.log('\n💡 Tip: Run volunteer-matcher-web.js to start matching!\n');
});
