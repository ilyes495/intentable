// package.json deps: none (uses built-in WebSocket in Node 18+ via 'ws' if needed)
import WebSocket from 'ws'; // npm i ws  (Node <22 needs this)

const JETSTREAM = 'wss://jetstream2.us-east.bsky.network/subscribe?wantedCollections=app.bsky.feed.post';

let lastCursor = null;

function connect() {
  const ws = new WebSocket(lastCursor ? `${JETSTREAM}&cursor=${lastCursor}` : JETSTREAM);

  ws.on('message', (buf) => {
    try {
      const evt = JSON.parse(buf.toString());
      // track cursor for gapless resume
      if (evt.time_us) lastCursor = evt.time_us;

      if (evt.kind === 'commit' && evt.commit?.operation === 'create' &&
          evt.commit.collection === 'app.bsky.feed.post') {

        const post = evt.commit.record;
        const did = evt.did;
        const uri = `at://${did}/app.bsky.feed.post/${evt.commit.rkey}`;

        console.log(`[${post.createdAt}] ${did}: ${post.text}\nURI: ${uri}\n`);
        // TODO: write to your DB / queue for processing
      }
    } catch (e) {
      console.error('Parse error', e);
    }
  });

  ws.on('close', () => {
    // Backoff & resume with cursor
    setTimeout(connect, 1000);
  });

  ws.on('error', (err) => {
    console.error('Socket error', err);
    ws.close();
  });
}

connect();