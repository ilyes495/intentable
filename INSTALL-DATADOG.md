# 📊 Installing Datadog Agent (macOS)

Since the automated installation requires sudo access, please follow these manual steps:

## Option 1: Manual Installation (Recommended)

### Step 1: Download the Agent

Open Terminal and run:

```bash
DD_API_KEY=19ef3195889587403338ec0130dae2d2 \
DD_SITE="us5.datadoghq.com" \
bash -c "$(curl -L https://s3.amazonaws.com/dd-agent/scripts/install_mac_os.sh)"
```

**You'll be prompted for your macOS password** - enter it when asked.

### Step 2: Verify Installation

```bash
datadog-agent status
```

You should see the agent is running.

### Step 3: Configure DogStatsD

Edit the Datadog config to enable DogStatsD (for metrics):

```bash
sudo nano /opt/datadog-agent/etc/datadog.yaml
```

Make sure these lines are uncommented and set:

```yaml
# DogStatsD configuration
dogstatsd_enabled: true
dogstatsd_port: 8125
dogstatsd_non_local_traffic: false
```

Save and exit (Ctrl+X, Y, Enter).

### Step 4: Restart the Agent

```bash
sudo launchctl stop com.datadoghq.agent
sudo launchctl start com.datadoghq.agent
```

## Option 2: Using Docker (Alternative)

If you prefer Docker:

```bash
docker run -d --name dd-agent \
  -e DD_API_KEY=19ef3195889587403338ec0130dae2d2 \
  -e DD_SITE="us5.datadoghq.com" \
  -e DD_ENV=dev \
  -e DD_DOGSTATSD_NON_LOCAL_TRAFFIC=true \
  -p 8125:8125/udp \
  -p 8126:8126/tcp \
  -v /var/run/docker.sock:/var/run/docker.sock:ro \
  -v /proc/:/host/proc/:ro \
  -v /sys/fs/cgroup/:/host/sys/fs/cgroup:ro \
  gcr.io/datadoghq/agent:latest
```

## Option 3: Run Without Datadog Agent (Development Only)

For testing without the full Datadog setup, the app will still run and log metrics to console/files:

```bash
# Just run the monitored version
node volunteer-matcher-monitored.js
```

Metrics will be:
- ✅ Logged to console
- ✅ Written to `logs/combined.log`
- ⚠️  NOT sent to Datadog (agent not running)

This is fine for local development!

## ✅ Verify It's Working

### Test 1: Check Agent Status

```bash
datadog-agent status
```

Look for:
```
DogStatsD
=========
  Status: Running
  Port: 8125
```

### Test 2: Send a Test Metric

```bash
echo "test.metric:1|c" | nc -u -w0 127.0.0.1 8125
```

### Test 3: Run the Monitored Matcher

```bash
node volunteer-matcher-monitored.js
```

You should see in the logs:
```
Datadog monitoring initialized
```

### Test 4: Check Datadog UI

1. Go to https://us5.datadoghq.com
2. Navigate to Metrics → Explorer
3. Search for: `volunteer_matcher`
4. After a few minutes, metrics should appear!

## 🔧 Troubleshooting

**"datadog-agent: command not found"**
- Agent not installed yet
- Follow Option 1 or Option 2 above

**"Connection refused" errors in logs**
- Agent not running: `sudo launchctl start com.datadoghq.agent`
- Check port 8125: `nc -vz localhost 8125`

**No metrics appearing in Datadog UI**
- Wait 2-3 minutes for data to appear
- Verify agent is running: `datadog-agent status`
- Check API key is correct in .env
- Verify DD_SITE is set to `us5.datadoghq.com`

**Metrics go to wrong Datadog site**
- Your account is on US5 (us5.datadoghq.com)
- Make sure DD_SITE in .env is `us5.datadoghq.com` (not the default)

## 📊 Next Steps

Once the agent is installed:

1. **Run the monitored matcher:**
   ```bash
   node volunteer-matcher-monitored.js
   ```

2. **Watch metrics in real-time:**
   - Go to https://us5.datadoghq.com
   - Metrics → Explorer
   - Search: `volunteer_matcher.*`

3. **Create a dashboard:**
   - Use the JSON from DATADOG-SETUP.md
   - Or create custom visualizations

4. **Set up alerts:**
   - Monitors → New Monitor
   - Use metric thresholds from DATADOG-SETUP.md

---

**Your Datadog credentials are already configured in `.env`!** ✅

Just install the agent and you're ready to go! 🚀
