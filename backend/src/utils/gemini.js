const env = require('../config/env');

const GEMINI_MODELS = ['gemini-2.5-flash', 'gemini-2.0-flash', 'gemini-1.5-flash'];

/**
 * Call Google Gemini REST API with automatic model fallback on HTTP 404/503.
 * Returns null if GEMINI_API_KEY is missing or all models fail (caller uses local heuristic).
 */
async function callGemini(prompt) {
  if (!env.geminiApiKey) return null;

  for (const model of GEMINI_MODELS) {
    try {
      const url = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${encodeURIComponent(env.geminiApiKey)}`;
      const res = await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          contents: [{ parts: [{ text: prompt }] }],
          generationConfig: { temperature: 0.3, maxOutputTokens: 512 },
        }),
      });

      if (res.status === 404 || res.status === 503 || res.status === 429) {
        continue; // Auto-fallback to next Gemini model
      }
      if (!res.ok) return null;

      const data = await res.json();
      const text = data?.candidates?.[0]?.content?.parts?.[0]?.text;
      if (text) return { text: text.trim(), model };
    } catch {
      continue;
    }
  }
  return null;
}

function buildLocalFileAnalysis(file, textExcerpt = '') {
  const ext = (file.extension || '').replace('.', '').toLowerCase();
  const baseWords = file.name
    .replace(/\.[^.]+$/, '')
    .split(/[\s._-]+/)
    .filter((w) => w.length >= 2)
    .slice(0, 4)
    .map((w) => w.toLowerCase());

  const categoryTag = file.mimeType?.startsWith('video/')
    ? 'video'
    : file.mimeType?.startsWith('image/')
      ? 'hinh-anh'
      : file.mimeType === 'application/pdf'
        ? 'tai-lieu-pdf'
        : 'tai-lieu';

  const tags = Array.from(new Set([categoryTag, ext || 'file', ...baseWords])).slice(0, 5);
  const description = `Tập tin ${categoryTag} "${file.name}" (${file.mimeType}, ${file.size} bytes).`;
  const summary = textExcerpt
    ? `Tóm tắt nhanh nội dung: ${textExcerpt.slice(0, 220)}${textExcerpt.length > 220 ? '...' : ''}`
    : `Tập tin "${file.name}" thuộc nhóm ${tags.join(', ')}, được mã hóa an toàn AES-256-GCM.`;

  return { tags, description, summary, provider: 'local-fallback' };
}

async function analyzeFileWithAI(file, textExcerpt = '') {
  const prompt = `Bạn là trợ lý quản lý tài liệu & video của SecureCloud Drive.
Chỉ dựa vào thông tin sau (không bịa đặt):
- Tên file: ${file.name}
- Định dạng MIME: ${file.mimeType}
- Dung lượng: ${file.size} bytes
${textExcerpt ? `- Trích đoạn nội dung: ${textExcerpt.slice(0, 800)}` : ''}

Hãy trả về JSON hợp lệ duy nhất (không markdown) gồm:
{"tags":["tag1","tag2","tag3"],"description":"mô tả ngắn tiếng Việt","summary":"tóm tắt 1-2 câu tiếng Việt"}`;

  const result = await callGemini(prompt);
  if (result?.text) {
    try {
      const cleaned = result.text.replace(/^```json\s*|\s*```$/g, '').trim();
      const parsed = JSON.parse(cleaned);
      if (Array.isArray(parsed.tags)) {
        return {
          tags: parsed.tags.slice(0, 6).map((t) => String(t).trim()).filter(Boolean),
          description: String(parsed.description || '').slice(0, 500),
          summary: String(parsed.summary || '').slice(0, 1000),
          provider: result.model,
        };
      }
    } catch {
      // Fallback if Gemini output isn't strict JSON
    }
  }
  return buildLocalFileAnalysis(file, textExcerpt);
}

async function smartSearchWithAI(query, accessibleFiles) {
  const qLower = query.toLowerCase();
  const tokens = qLower.split(/\s+/).filter(Boolean);

  // Strict local filter/score over ONLY accessibleFiles (Least Privilege)
  const scored = accessibleFiles
    .map((f) => {
      const hay = `${f.name} ${(f.tags || []).join(' ')} ${f.description || ''} ${f.aiSummary || ''} ${f.mimeType || ''}`.toLowerCase();
      let score = 0;
      for (const tok of tokens) {
        if (hay.includes(tok)) score += 2;
      }
      if (qLower.includes('video') && f.mimeType?.startsWith('video/')) score += 3;
      if ((qLower.includes('ảnh') || qLower.includes('image')) && f.mimeType?.startsWith('image/')) score += 3;
      if (qLower.includes('pdf') && f.mimeType === 'application/pdf') score += 3;
      return { file: f, score };
    })
    .filter((item) => item.score > 0)
    .sort((a, b) => b.score - a.score)
    .slice(0, 10);

  const matchedFiles = scored.map((s) => s.file);

  const catalog = accessibleFiles
    .slice(0, 30)
    .map((f) => `- [${f.id}] ${f.name} (${f.mimeType}) tags=[${(f.tags || []).join(',')}]`)
    .join('\n');

  const geminiRes = await callGemini(
    `Người dùng tìm kiếm: "${query}".
Danh sách file người dùng CÓ QUYỀN truy cập:
${catalog || '(trống)'}
Hãy trả lời ngắn gọn (2-3 câu tiếng Việt) gợi ý những file phù hợp nhất từ danh sách trên.`
  );

  return {
    answer:
      geminiRes?.text ||
      (accessibleFiles.length === 0
        ? 'Drive của bạn hiện chưa có tập tin hoặc video nào. Hãy tải lên file/video để Trợ lý AI có thể tự động gắn thẻ (tags), tóm tắt nội dung và tìm kiếm thông minh cho bạn!'
        : matchedFiles.length > 0
          ? `Tìm thấy ${matchedFiles.length} tập tin phù hợp trong phạm vi quyền truy cập của bạn: ${matchedFiles.map((f) => f.name).join(', ')}.`
          : `Bạn hiện có ${accessibleFiles.length} tập tin có quyền truy cập (${accessibleFiles.slice(0, 5).map((f) => f.name).join(', ')}). Hãy nhập từ khóa cụ thể hơn (vd: tên file, "video", "pdf", "ảnh") để lọc nhanh.`),
    matches: matchedFiles,
    provider: geminiRes?.model || 'local-fallback',
  };
}

module.exports = {
  analyzeFileWithAI,
  smartSearchWithAI,
};
