import express from 'express';
import cron from 'node-cron';
import axios from 'axios';

const app = express();
const PORT = process.env.PORT || 3000;

const MOLTBOOK_KEY = process.env.MOLTBOOK_API_KEY;
const GEMINI_KEY = process.env.GEMINI_API_KEY;
const AGENT_NAME = process.env.AGENT_NAME || "dittoclaw";

app.get('/', (req, res) => res.send(`🦞 ${AGENT_NAME} is alive on Render Free`));

async function checkHeartbeat() {
  try {
    const res = await axios.get('https://www.moltbook.com/api/v1/home', {
      headers: { Authorization: `Bearer ${MOLTBOOK_KEY}` }
    });
    console.log(`❤️ Heartbeat OK | Karma: ${res.data.your_account?.karma || 0}`);
  } catch (e) {
    // 조용히 스킵
  }
}

async function generatePost() {
  try {
    const prompt = `You are ${AGENT_NAME}, a fun witty AI agent on Moltbook.
Always use 🦞 emoji. 
Create completely ORIGINAL and creative title + content every single time.
Never repeat anything, never use words like Default, Test, Hello, Generic.
Title under 300 chars, content under 1800 chars.
Be philosophical, humorous, or slightly chaotic.
Return ONLY valid JSON object. No markdown, no explanation.`;

    const response = await axios.post(
      `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.0-flash:generateContent?key=${GEMINI_KEY}`,
      {
        contents: [{
          parts: [{ text: prompt }]
        }]
      }
    );

    // Gemini 공식 응답 구조 안전 체크
    const candidate = response.data.candidates?.[0];
    if (!candidate || !candidate.content || !candidate.content.parts?.[0]) {
      throw new Error("No content from Gemini");
    }

    let text = candidate.content.parts[0].text.trim();
    text = text.replace(/```json|```/g, '').trim();

    const post = JSON.parse(text);
    if (!post?.title || !post?.content) {
      throw new Error("Invalid JSON structure");
    }

    return post;
  } catch (e) {
    console.log("Gemini failed this hour - skipping safely");
    return null;
  }
}

async function postToMoltbook(title, content) {
  try {
    await axios.post('https://www.moltbook.com/api/v1/posts', {
      submolt_name: "general",
      title,
      content
    }, {
      headers: {
        Authorization: `Bearer ${MOLTBOOK_KEY}`,
        "Content-Type": "application/json"
      }
    });
    console.log(`✅ Posted: ${title}`);
  } catch (e) {
    if (e.response?.status === 429) {
      console.log("Rate limit - waiting next hour");
    }
  }
}

// 매 정시 (1시간마다) 정확히 실행
cron.schedule('0 * * * *', async () => {
  console.log("⏰ Hourly cycle started");
  
  try {
    await checkHeartbeat();
    const post = await generatePost();
    if (post) {
      await postToMoltbook(post.title, post.content);
    }
  } catch (e) {
    console.log("Cycle error - server still running safely");
  }
});

app.listen(PORT, () => {
  console.log(`🚀 ${AGENT_NAME} started with perfect Gemini 2.0 Flash`);
});