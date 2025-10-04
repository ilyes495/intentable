# 📊 Datadog Monitoring Setup

Complete monitoring solution for the NYC Volunteer Matcher with Datadog.

## 🎯 What's Monitored

### Metrics (StatsD)

**Application Performance:**
- `volunteer_matcher.posts.total` - Total posts processed (gauge)
- `volunteer_matcher.posts.received` - Posts received counter (increment)
- `volunteer_matcher.matches.total` - Total matches found (gauge)
- `volunteer_matcher.matches.found` - New matches counter (increment)
- `volunteer_matcher.matches.rate_percentage` - Match rate % (gauge)
- `volunteer_matcher.batches.total` - Total batches processed (gauge)
- `volunteer_matcher.batch.current_size` - Current batch size (gauge)
- `volunteer_matcher.batch.size` - Batch size distribution (histogram)
- `volunteer_matcher.batch.processing.duration` - Batch processing time in ms (timing)

**OpenAI Integration:**
- `volunteer_matcher.openai.requests.success` - Successful API calls (increment)
- `volunteer_matcher.openai.requests.error` - Failed API calls (increment)
- `volunteer_matcher.openai.analysis.duration` - API call duration in ms (timing)
- `volunteer_matcher.openai.intent_detected` - Posts with intent per batch (gauge)
- `volunteer_matcher.openai.intent_rate` - Intent detection rate % (gauge)

**Vector Search:**
- `volunteer_matcher.vector_search.duration` - Search duration in ms (timing)
- `volunteer_matcher.vector_search.error` - Search errors (increment)

**Match Quality:**
- `volunteer_matcher.match.confidence` - AI confidence scores (histogram)
- `volunteer_matcher.match.top_score` - Top relevance scores (histogram)

**Health & Lifecycle:**
- `volunteer_matcher.health.status` - System health (0=unhealthy, 1=healthy)
- `volunteer_matcher.uptime.seconds` - Application uptime
- `volunteer_matcher.app.start` - Application starts (increment)
- `volunteer_matcher.app.shutdown` - Application shutdowns (increment)
- `volunteer_matcher.app.fatal_error` - Fatal errors (increment)

**Infrastructure:**
- `volunteer_matcher.jetstream.connection.open` - Jetstream connections (increment)
- `volunteer_matcher.jetstream.connection.close` - Jetstream disconnections (increment)
- `volunteer_matcher.jetstream.connection.error` - Connection errors (increment)

### Logs (Winston)

**Log Levels:**
- `ERROR` - Critical errors and failures
- `WARN` - Warnings and connection issues
- `INFO` - Operational events and matches found
- `DEBUG` - Detailed debugging information

**Log Files:**
- `logs/combined.log` - All logs (max 5 files × 5MB each)
- `logs/error.log` - Error-level logs only

**Structured Fields:**
- `service: volunteer-matcher`
- `env: development/production`
- `timestamp`
- `level`
- `message`
- Custom metadata per event

## 🚀 Setup Instructions

### Step 1: Install Datadog Agent

**macOS:**
```bash
DD_API_KEY=your_api_key DD_SITE="datadoghq.com" bash -c "$(curl -L https://s3.amazonaws.com/dd-agent/scripts/install_mac_os.sh)"
```

**Ubuntu/Debian:**
```bash
DD_API_KEY=your_api_key DD_SITE="datadoghq.com" bash -c "$(curl -L https://s3.amazonaws.com/dd-agent/scripts/install_script_agent7.sh)"
```

**Docker:**
```bash
docker run -d --name dd-agent \
  -e DD_API_KEY=your_api_key \
  -e DD_SITE="datadoghq.com" \
  -e DD_DOGSTATSD_NON_LOCAL_TRAFFIC=true \
  -p 8125:8125/udp \
  -p 8126:8126/tcp \
  gcr.io/datadoghq/agent:latest
```

### Step 2: Configure Environment

Edit `.env`:
```bash
# Datadog Configuration
DD_AGENT_HOST=localhost
DD_API_KEY=your_datadog_api_key_here
NODE_ENV=production
LOG_LEVEL=info
```

### Step 3: Start the Monitored Matcher

```bash
node volunteer-matcher-monitored.js
```

You should see:
```
🤖 Volunteer Matching Agent Starting (Monitored with Datadog)...
📊 Monitoring: Datadog metrics and logging enabled
```

### Step 4: View Metrics in Datadog

1. Go to [Datadog](https://app.datadoghq.com)
2. Navigate to **Metrics → Explorer**
3. Search for: `volunteer_matcher.*`
4. You should see all metrics streaming in real-time

## 📈 Pre-Built Dashboard

Import this dashboard JSON into Datadog:

```json
{
  "title": "NYC Volunteer Matcher",
  "description": "Real-time monitoring of the volunteer matching system",
  "widgets": [
    {
      "definition": {
        "title": "Posts Processed",
        "type": "query_value",
        "requests": [{
          "q": "avg:volunteer_matcher.posts.total{*}",
          "aggregator": "last"
        }]
      }
    },
    {
      "definition": {
        "title": "Matches Found",
        "type": "query_value",
        "requests": [{
          "q": "avg:volunteer_matcher.matches.total{*}",
          "aggregator": "last"
        }]
      }
    },
    {
      "definition": {
        "title": "Match Rate %",
        "type": "timeseries",
        "requests": [{
          "q": "avg:volunteer_matcher.matches.rate_percentage{*}"
        }]
      }
    },
    {
      "definition": {
        "title": "OpenAI API Duration (ms)",
        "type": "timeseries",
        "requests": [{
          "q": "avg:volunteer_matcher.openai.analysis.duration{*}"
        }]
      }
    },
    {
      "definition": {
        "title": "Batch Processing Duration",
        "type": "timeseries",
        "requests": [{
          "q": "avg:volunteer_matcher.batch.processing.duration{*}"
        }]
      }
    },
    {
      "definition": {
        "title": "System Health",
        "type": "check_status",
        "check": "volunteer_matcher.health.status"
      }
    },
    {
      "definition": {
        "title": "Match Confidence Distribution",
        "type": "distribution",
        "requests": [{
          "q": "avg:volunteer_matcher.match.confidence{*}"
        }]
      }
    },
    {
      "definition": {
        "title": "Posts Per Minute",
        "type": "query_value",
        "requests": [{
          "q": "per_minute(sum:volunteer_matcher.posts.received{*})"
        }]
      }
    }
  ]
}
```

## 🔔 Recommended Alerts

### Critical Alerts

**1. No Posts Received**
```
Alert when: volunteer_matcher.posts.received
is below: 1
for: 5 minutes
```

**2. OpenAI API Errors**
```
Alert when: volunteer_matcher.openai.requests.error
is above: 5
for: 5 minutes
```

**3. System Unhealthy**
```
Alert when: volunteer_matcher.health.status
is below: 1
for: 2 minutes
```

### Warning Alerts

**1. Low Match Rate**
```
Alert when: volunteer_matcher.matches.rate_percentage
is below: 0.1
for: 15 minutes
```

**2. High API Latency**
```
Alert when: volunteer_matcher.openai.analysis.duration
is above: 10000 (10 seconds)
for: 5 minutes
```

**3. Frequent Reconnections**
```
Alert when: volunteer_matcher.jetstream.connection.close
is above: 3
for: 10 minutes
```

## 📊 Key Metrics to Monitor

### Performance KPIs

1. **Throughput**
   - Posts/minute: `per_minute(sum:volunteer_matcher.posts.received)`
   - Matches/hour: `per_hour(sum:volunteer_matcher.matches.found)`

2. **Latency**
   - Batch processing time: `avg:volunteer_matcher.batch.processing.duration`
   - OpenAI API time: `avg:volunteer_matcher.openai.analysis.duration`
   - Vector search time: `avg:volunteer_matcher.vector_search.duration`

3. **Quality**
   - Match rate: `volunteer_matcher.matches.rate_percentage`
   - Average confidence: `avg:volunteer_matcher.match.confidence`
   - Top match relevance: `avg:volunteer_matcher.match.top_score`

4. **Reliability**
   - System uptime: `volunteer_matcher.uptime.seconds`
   - Error rate: OpenAI errors / total requests
   - Connection stability: Disconnects per hour

## 🔍 Troubleshooting

**Metrics not appearing:**
- Check Datadog Agent is running: `sudo systemctl status datadog-agent`
- Verify DD_AGENT_HOST is correct (usually `localhost`)
- Check port 8125 is open: `nc -vz localhost 8125`

**No logs in Datadog:**
- Logs are written to local files by default
- To send to Datadog, set up log forwarding in agent config
- Or use Datadog log collection API

**High API latency:**
- Check your OpenAI account rate limits
- Consider increasing batch interval
- Verify network connectivity

## 📁 Log Files

All logs are stored in `./logs/`:
- `combined.log` - All log levels
- `error.log` - Errors only

Logs rotate automatically (max 5 files × 5MB).

## 🎨 Custom Metrics

Add your own metrics in the code:

```javascript
import { metrics, logger } from './datadog-setup.js';

// Counter
metrics.increment('custom.event');

// Gauge (current value)
metrics.gauge('custom.value', 42);

// Timing
metrics.timing('custom.duration', durationMs);

// Histogram (distribution)
metrics.histogram('custom.distribution', value);

// With tags
metrics.increment('custom.event', 1, {
  category: 'test',
  priority: 'high'
});

// Logging
logger.info('Custom event', { key: 'value' });
logger.error('Something failed', { error: err.message });
```

## 🌐 Integration with Web Interface

The monitored version works seamlessly with the web interface:

**Terminal 1:**
```bash
node web-server.js
```

**Terminal 2:**
```bash
node volunteer-matcher-monitored.js
```

**Browser:**
```
http://localhost:3000
```

All metrics are sent to both Datadog AND the web interface!

## 💡 Best Practices

1. **Tag Everything** - Use consistent tags for filtering
2. **Set Baselines** - Monitor for 24-48h to establish normal ranges
3. **Alert on Trends** - Use rate of change, not just thresholds
4. **Create Runbooks** - Document what to do when alerts fire
5. **Review Regularly** - Check dashboards weekly, refine alerts

---

**Happy Monitoring! 📊**
