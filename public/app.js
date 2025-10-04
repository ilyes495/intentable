// WebSocket connection
let ws;
let reconnectInterval;

function connect() {
    ws = new WebSocket('ws://localhost:3000');

    ws.onopen = () => {
        console.log('✅ Connected to server');
        updateConnectionStatus(true);
        if (reconnectInterval) {
            clearInterval(reconnectInterval);
            reconnectInterval = null;
        }
    };

    ws.onmessage = (event) => {
        const message = JSON.parse(event.data);
        handleMessage(message);
    };

    ws.onclose = () => {
        console.log('❌ Disconnected from server');
        updateConnectionStatus(false);

        // Try to reconnect every 5 seconds
        if (!reconnectInterval) {
            reconnectInterval = setInterval(() => {
                console.log('🔄 Attempting to reconnect...');
                connect();
            }, 5000);
        }
    };

    ws.onerror = (error) => {
        console.error('WebSocket error:', error);
    };
}

function updateConnectionStatus(connected) {
    const indicator = document.getElementById('connectionStatus');
    const text = document.getElementById('statusText');

    if (connected) {
        indicator.textContent = '🟢';
        text.textContent = 'Connected - Live Updates Active';
    } else {
        indicator.textContent = '🔴';
        text.textContent = 'Disconnected - Attempting to reconnect...';
    }
}

function handleMessage(message) {
    switch (message.type) {
        case 'stats':
            updateStats(message.data);
            break;
        case 'new_match':
            addNewMatch(message.data);
            break;
        case 'recent_matches':
            displayRecentMatches(message.data);
            break;
    }
}

// Update statistics
function updateStats(stats) {
    document.getElementById('totalPosts').textContent = stats.totalPosts.toLocaleString();
    document.getElementById('matchCount').textContent = stats.matchCount.toLocaleString();
    document.getElementById('batchCount').textContent = stats.batchCount.toLocaleString();

    const lastUpdate = new Date(stats.lastUpdate);
    document.getElementById('lastUpdate').textContent = formatTimeAgo(lastUpdate);
}

// Add new match to recent matches
function addNewMatch(match) {
    const container = document.getElementById('recentMatches');

    // Remove empty state if present
    const emptyState = container.querySelector('.empty-state');
    if (emptyState) {
        emptyState.remove();
    }

    // Create match card
    const card = createMatchCard(match);

    // Add to top with animation
    container.insertBefore(card, container.firstChild);

    // Keep only latest 20 matches in view
    while (container.children.length > 20) {
        container.removeChild(container.lastChild);
    }

    // Reload all matches
    loadAllMatches();
}

// Display recent matches
function displayRecentMatches(matches) {
    const container = document.getElementById('recentMatches');

    if (matches.length === 0) {
        return; // Keep empty state
    }

    container.innerHTML = '';
    matches.forEach(match => {
        container.appendChild(createMatchCard(match));
    });
}

// Create match card HTML
function createMatchCard(match) {
    const card = document.createElement('div');
    card.className = 'match-card';

    const timestamp = new Date(match.timestamp);
    const confidence = match.analysis?.confidence || 0;

    card.innerHTML = `
        <div class="match-header">
            <div class="match-meta">
                <div class="match-time">⏰ ${timestamp.toLocaleString()}</div>
                <div class="match-confidence">🎯 Confidence: ${(confidence * 100).toFixed(1)}%</div>
            </div>
        </div>

        <div class="post-content">
            <div class="post-text">"${escapeHtml(match.post.text)}"</div>
            <a href="${match.post.post_url}" target="_blank" class="post-link">
                👤 View on Bluesky →
            </a>
        </div>

        ${match.analysis?.search_query ? `
            <div class="search-query">
                <strong>🔍 AI Search Query:</strong> "${escapeHtml(match.analysis.search_query)}"
            </div>
        ` : ''}

        <div class="opportunities-list">
            <h3>📋 Matched Opportunities (${match.matches.length})</h3>
            ${match.matches.map((opp, i) => `
                <div class="opportunity-item">
                    <div class="opportunity-header">
                        <div class="opportunity-title">${i + 1}. ${escapeHtml(opp.title)}</div>
                        <div class="opportunity-score">${(opp.relevance_score * 100).toFixed(1)}%</div>
                    </div>
                    <div class="opportunity-meta">
                        <span>🏢 ${escapeHtml(opp.organization)}</span>
                        <span>📍 ${escapeHtml(opp.borough)}</span>
                        <span>🏷️ ${escapeHtml(opp.category)}</span>
                    </div>
                    <div class="opportunity-description">
                        ${escapeHtml(opp.description.substring(0, 150))}...
                    </div>
                    <div class="opportunity-contact">
                        📧 ${opp.contact.email} | 📞 ${opp.contact.phone}
                    </div>
                </div>
            `).join('')}
        </div>

        ${match.ai_summary ? `
            <div class="search-query" style="background: #d1ecf1; border-color: #0c5460;">
                <strong>💡 AI Summary:</strong> ${escapeHtml(match.ai_summary)}
            </div>
        ` : ''}
    `;

    return card;
}

// Load all matches from API
async function loadAllMatches() {
    try {
        const response = await fetch('/api/matches');
        const data = await response.json();

        const container = document.getElementById('allMatches');

        if (data.matches.length === 0) {
            container.innerHTML = `
                <div class="empty-state">
                    <div class="empty-icon">📭</div>
                    <h3>No matches yet</h3>
                    <p>Matches will appear here once found</p>
                </div>
            `;
            return;
        }

        container.innerHTML = '';
        data.matches.forEach(match => {
            container.appendChild(createMatchCard(match));
        });

    } catch (error) {
        console.error('Failed to load matches:', error);
    }
}

// Load opportunities
async function loadOpportunities() {
    try {
        const response = await fetch('/api/opportunities');
        const data = await response.json();

        const container = document.getElementById('opportunities');

        if (!data.volunteer_opportunities) {
            container.innerHTML = '<div class="loading">Failed to load opportunities</div>';
            return;
        }

        container.innerHTML = '';
        data.volunteer_opportunities.forEach(opp => {
            const card = document.createElement('div');
            card.className = 'opportunity-card';

            card.innerHTML = `
                <div class="opportunity-card-header">
                    <h3 class="opportunity-card-title">${escapeHtml(opp.title)}</h3>
                    <div class="opportunity-card-org">🏢 ${escapeHtml(opp.organization)}</div>
                    <div class="opportunity-badges">
                        <span class="badge category">${escapeHtml(opp.category)}</span>
                        <span class="badge">📍 ${escapeHtml(opp.location.borough)}</span>
                        <span class="badge">👥 ${escapeHtml(opp.age_requirement)}</span>
                    </div>
                </div>

                <div class="opportunity-card-description">
                    ${escapeHtml(opp.description)}
                </div>

                <div class="opportunity-details">
                    <div><strong>⏰ Time Commitment:</strong> ${escapeHtml(opp.time_commitment)}</div>
                    <div><strong>📅 Schedule:</strong> ${opp.schedule.join(', ')}</div>
                    <div><strong>🛠️ Skills Needed:</strong> ${opp.skills_needed.join(', ')}</div>
                </div>

                <div class="opportunity-card-contact">
                    <div><strong>Contact Information:</strong></div>
                    <div>📧 <a href="mailto:${opp.contact.email}">${opp.contact.email}</a></div>
                    <div>📞 ${opp.contact.phone}</div>
                    <div>🌐 <a href="${opp.contact.website}" target="_blank">Website</a></div>
                </div>
            `;

            container.appendChild(card);
        });

    } catch (error) {
        console.error('Failed to load opportunities:', error);
    }
}

// Tab switching
function switchTab(tabName) {
    // Update buttons
    const buttons = document.querySelectorAll('.tab-button');
    buttons.forEach(btn => btn.classList.remove('active'));
    event.target.classList.add('active');

    // Update content
    const tabs = document.querySelectorAll('.tab-content');
    tabs.forEach(tab => tab.classList.remove('active'));

    if (tabName === 'recent') {
        document.getElementById('recentTab').classList.add('active');
    } else if (tabName === 'all') {
        document.getElementById('allTab').classList.add('active');
        loadAllMatches();
    } else if (tabName === 'opportunities') {
        document.getElementById('opportunitiesTab').classList.add('active');
    }
}

// Utility functions
function escapeHtml(text) {
    const div = document.createElement('div');
    div.textContent = text;
    return div.innerHTML;
}

function formatTimeAgo(date) {
    const seconds = Math.floor((new Date() - date) / 1000);

    if (seconds < 60) return `${seconds}s ago`;
    if (seconds < 3600) return `${Math.floor(seconds / 60)}m ago`;
    if (seconds < 86400) return `${Math.floor(seconds / 3600)}h ago`;
    return `${Math.floor(seconds / 86400)}d ago`;
}

// Initialize
connect();
loadOpportunities();
loadAllMatches();

// Update "time ago" every 30 seconds
setInterval(() => {
    const lastUpdateEl = document.getElementById('lastUpdate');
    if (lastUpdateEl && lastUpdateEl.dataset.timestamp) {
        const date = new Date(lastUpdateEl.dataset.timestamp);
        lastUpdateEl.textContent = formatTimeAgo(date);
    }
}, 30000);
