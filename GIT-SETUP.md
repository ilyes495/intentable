# 🚀 Git Setup Instructions

Due to Xcode license requirements, please run these commands in your **regular Terminal**:

## Step 1: Accept Xcode License (One-time)

```bash
sudo xcodebuild -license
```

Press space to scroll through the license, then type `agree`.

## Step 2: Initialize Git and Push to GitHub

```bash
cd "/Users/ilyes/Documents/AI Hackathon"

# Initialize git repository
git init

# Add all files
git add .

# Create initial commit
git commit -m "Initial commit: NYC Volunteer Matcher

- AI-powered matching system using OpenAI + local vectors
- Real-time Bluesky post streaming via Jetstream
- Web interface with live dashboard
- Datadog monitoring integration
- 15 NYC volunteering opportunities
- Complete testing suite"

# Add remote repository
git remote add origin git@github.com:ilyes495/intentable.git

# Rename branch to main
git branch -M main

# Push to GitHub
git push -u origin main
```

## ✅ What Will Be Committed

### Application Code
- `volunteer-matcher-openai.js` - OpenAI + local vectors
- `volunteer-matcher-local.js` - Fully local with keywords
- `volunteer-matcher-web.js` - Web-enabled version
- `volunteer-matcher-monitored.js` - Datadog monitoring
- `volunteer-matcher.js` - Senso API version
- `vector-db.js` - Local vector database
- `datadog-setup.js` - Monitoring infrastructure

### Web Interface
- `web-server.js` - Express + WebSocket server
- `public/index.html` - Dashboard UI
- `public/style.css` - Beautiful gradient design
- `public/app.js` - Real-time updates

### Testing & Demo
- `test-matcher.js` - Testing suite
- `demo-inject.js` - Demo data injection
- `jetstream.js` - Standalone Jetstream viewer

### Data
- `volunteering.json` - 15 NYC opportunities
- `mock-posts.json` - Test dataset

### Configuration
- `package.json` - Dependencies
- `.env.example` - Environment template
- `.gitignore` - Git ignore rules

### Documentation
- `README.md` - Main documentation
- `WEB-INTERFACE.md` - Web dashboard guide
- `DATADOG-SETUP.md` - Monitoring guide
- `INSTALL-DATADOG.md` - Installation steps
- `TESTING.md` - Testing guide
- `GIT-SETUP.md` - This file

## 🚫 What Will Be Ignored

These files are in `.gitignore` and won't be committed:

- `node_modules/` - Dependencies (will be reinstalled)
- `.env` - Your API keys (NEVER commit this!)
- `logs/` - Log files
- `matches.json` - Generated matches
- `vector-db.json` - Generated vectors
- `.venv/` - Python virtual environment

## 📝 Recommended Commit Messages

For future commits, use clear, descriptive messages:

```bash
# Feature additions
git commit -m "feat: add geographic filtering for opportunities"

# Bug fixes
git commit -m "fix: resolve WebSocket reconnection issue"

# Documentation
git commit -m "docs: update installation instructions"

# Performance improvements
git commit -m "perf: optimize vector search algorithm"

# Refactoring
git commit -m "refactor: extract matching logic into separate module"
```

## 🔑 SSH Key Setup (If Needed)

If you get an authentication error, you may need to set up SSH keys:

```bash
# Generate SSH key
ssh-keygen -t ed25519 -C "your_email@example.com"

# Copy public key
cat ~/.ssh/id_ed25519.pub | pbcopy

# Add to GitHub:
# 1. Go to github.com/settings/keys
# 2. Click "New SSH key"
# 3. Paste the key
# 4. Save
```

## 🌿 Branch Strategy (Optional)

For better organization:

```bash
# Create development branch
git checkout -b develop

# Create feature branches
git checkout -b feature/new-opportunities
git checkout -b feature/email-notifications
git checkout -b fix/batch-processing

# Merge back to main when ready
git checkout main
git merge develop
```

## 📊 Repository Structure

```
intentable/
├── README.md                      # Main documentation
├── package.json                   # Dependencies
├── .gitignore                     # Git ignore rules
├── .env.example                   # Environment template
│
├── Core Matching Scripts
│   ├── volunteer-matcher-openai.js     # OpenAI version (recommended)
│   ├── volunteer-matcher-local.js      # Local keywords
│   ├── volunteer-matcher-web.js        # With web interface
│   ├── volunteer-matcher-monitored.js  # With Datadog
│   ├── volunteer-matcher.js            # Senso API
│   └── vector-db.js                    # Vector database
│
├── Web Interface
│   ├── web-server.js              # Express server
│   └── public/
│       ├── index.html             # Dashboard
│       ├── style.css              # Styles
│       └── app.js                 # Frontend logic
│
├── Testing & Demo
│   ├── test-matcher.js            # Test suite
│   ├── demo-inject.js             # Demo data
│   └── jetstream.js               # Jetstream viewer
│
├── Data
│   ├── volunteering.json          # Opportunities
│   └── mock-posts.json            # Test posts
│
├── Monitoring
│   └── datadog-setup.js           # Datadog config
│
└── Documentation
    ├── WEB-INTERFACE.md           # Web guide
    ├── DATADOG-SETUP.md           # Monitoring guide
    ├── INSTALL-DATADOG.md         # Installation
    ├── TESTING.md                 # Testing guide
    └── GIT-SETUP.md               # This file
```

## 🎉 After Pushing

Once pushed, your repository will be live at:
**https://github.com/ilyes495/intentable**

You can then:
- Share the project
- Add collaborators
- Set up GitHub Actions for CI/CD
- Enable GitHub Pages for documentation
- Add badges to README

---

**Happy coding! 🚀**
