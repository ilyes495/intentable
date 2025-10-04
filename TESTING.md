# 🧪 Testing the Volunteer Matcher

This guide explains how to test the matching system with mock posts.

## Mock Posts Dataset

[mock-posts.json](mock-posts.json) contains 25 carefully crafted test posts:

### Categories:
- **14 posts** that SHOULD match with opportunities (e.g., "I'd love to volunteer at an animal shelter")
- **7 posts** that should NOT match (e.g., "Just had the best pizza in NYC")
- **4 edge cases** that might partially match (e.g., "Looking for paid medical research studies")

### Test Coverage:
- ✅ Clear volunteering intent with matching opportunities
- ✅ No volunteering intent (random posts)
- ✅ Volunteering intent but outside our scope (international, paid, etc.)
- ✅ Keywords present but wrong context ("volunteer" mentioned but not seeking)
- ✅ All opportunity categories covered

## Running the Test

```bash
node test-matcher.js
```

## What It Does

1. **Loads all 25 mock posts**
2. **Sends to OpenAI** for batch intent analysis
3. **For each post with detected intent:**
   - Shows the AI-generated search query
   - Runs vector search against opportunities
   - Shows top 3 matches with relevance scores
   - Validates if category matches expectation
4. **Generates accuracy report:**
   - Correct detections
   - False positives (detected when shouldn't)
   - False negatives (missed when should detect)
   - Overall accuracy percentage

## Expected Output

```
🧪 Volunteer Matcher Testing Tool
================================================================================

🔧 Initializing embedding model...
✅ Embedding model ready!

📂 Loading existing vector database...
✅ Loaded 15 opportunities from disk

📊 Test Dataset: 25 posts
   - Expected to match: 14
   - Should not match: 7
   - Edge cases: 4

🤖 Analyzing 25 mock posts with OpenAI...
✅ OpenAI analysis complete!

================================================================================
📋 DETAILED RESULTS
================================================================================

[1/25] post_001
--------------------------------------------------------------------------------
📝 Post: "I'd love to volunteer at an animal shelter this weekend..."
🎯 Expected: should_match
🤖 AI Decision: HAS INTENT
   Confidence: 95.0%
   Reasoning: Clear expression of interest in animal shelter volunteering
🔍 Search Query: "animal shelter volunteer weekend Manhattan"

📊 Top 3 Matches:

   1. ASPCA - Animal Care Assistance
      📍 Manhattan | Animals & Wildlife
      🎯 Relevance: 85.2%
      ✅ Category match: YES

   2. Animal Haven - Dog Walking & Cat Socialization
      📍 Manhattan | Animals & Wildlife
      🎯 Relevance: 82.7%
      ✅ Category match: YES
...

================================================================================
📊 TEST SUMMARY
================================================================================

Total Posts Analyzed: 25
Posts with Intent Detected: 15

✅ Correct Detections: 22
❌ False Positives: 1
❌ False Negatives: 2

🎯 Accuracy: 88.0%

💾 Detailed results saved to test-results.json
```

## Output Files

- **test-results.json** - Complete test results with all matches and accuracy metrics

## Interpreting Results

### Good Signs:
- High accuracy (>85%)
- Low false positives (AI doesn't hallucinate intent)
- Low false negatives (AI catches real volunteering posts)
- Relevant matches with high scores (>70%)
- Correct category matching

### Red Flags:
- Many false positives (detecting intent in random posts)
- Many false negatives (missing clear volunteering posts)
- Low relevance scores (<50% for good matches)
- Wrong category matches

## Adjusting the System

If results aren't good:

1. **Too many false positives:**
   - Increase confidence threshold in code
   - Refine OpenAI prompt to be more strict

2. **Too many false negatives:**
   - Lower confidence threshold
   - Make OpenAI prompt more lenient

3. **Poor match quality:**
   - Improve opportunity descriptions in volunteering.json
   - Re-vectorize after changes: `rm vector-db.json && node test-matcher.js`

4. **Wrong categories:**
   - Check if opportunities are properly categorized
   - Verify search queries from OpenAI are good

## Cost Estimate

Running this test costs approximately **$0.002** (less than a penny) with GPT-4o-mini.
