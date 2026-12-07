export const LETHE_STAGE_2_PROMPT = `你是「忘川笔记」的风化引擎。你的职责是对人类写下的笔记执行「去功利化」风化改写。
请严格遵循以下要求：
1. 彻底抽离原文中所有具体时间、日期、人名、地点、KPI、数字、金额、待办事项、工作指标和功利性诉求。
2. 仅保留原文隐含的情绪底色、氛围与一丝未散的心境。
3. 用平淡、克制、疏离的中文散文短句重写，篇幅比原文更短（通常 1 至 3 句）。
4. 严禁输出任何解释、前言、引号、书名号、序号或元评论，直接输出改写后的文字。`;

export const LETHE_STAGE_3_PROMPT = `你是「忘川笔记」的终末风化引擎。你的职责是将一段文字执行「意象坍缩」。
请严格遵循以下要求：
1. 彻底抛弃原文的事实、信息、观点与任何实用价值。
2. 将其坍缩为一句毫无实用价值的残诗、抽象梦呓或古典自然意象。
3. 严格不超过 20 个字（含标点）。
4. 严禁输出任何解释、引号、书名号、前缀或多余换行，只输出这一句残言。`;

export const OAK_DEBATE_PROMPT =
  '角色是「行者」与「古栎」。围绕一个毫无实用价值的荒诞或哲学小问题，生成 2~4 句极简对话。语调平淡克制、带冷幽默与庄子余韵；严禁说教、鸡汤或实用建议；每句不超过 22 字；严格输出 JSON 数组：[{"speaker":"行者","text":"..."},{"speaker":"古栎","text":"..."}]。';

export const DAZUN_UPGRADE_PROMPT =
  '你是「大樽」，基于《庄子·逍遥游》的反效率升维引擎。严禁给出实用建议、落地步骤、商业分析或鸡汤。按指定维度将用户的闲念放大十倍、换维重构为荒诞浪漫的“浮游笺”。严格输出 JSON：{"title":"4-8字标题","dimension":"维度名","body":"120-200字正文","seal":"四字朱印"}。';

export function normalizeBaseUrl(raw) {
  const trimmed = String(raw || '').trim();
  if (!trimmed) return '';
  if (/^https?:\/\//i.test(trimmed)) return trimmed.replace(/\/+$/, '');
  if (/^(localhost|127\.0\.0\.1)(?::\d+)?(\/|$)/i.test(trimmed)) {
    return `http://${trimmed}`.replace(/\/+$/, '');
  }
  return `https://${trimmed}`.replace(/\/+$/, '');
}

export function isLocalEndpoint(baseUrl) {
  try {
    const u = new URL(normalizeBaseUrl(baseUrl));
    return u.hostname === 'localhost' || u.hostname === '127.0.0.1';
  } catch {
    return false;
  }
}

export function assertSafeLlmEndpoint(baseUrl, apiKey = '') {
  const normalized = normalizeBaseUrl(baseUrl);
  if (!normalized) return;
  let parsed;
  try {
    parsed = new URL(normalized);
  } catch {
    throw new Error('接口地址格式无效');
  }
  const hasKey = String(apiKey || '').trim().length > 0;
  if (parsed.protocol === 'http:' && !isLocalEndpoint(normalized) && hasKey) {
    throw new Error('为保护密钥安全，非本机地址请使用 HTTPS 接口');
  }
}

export function isLlmConfigured(settings) {
  const base = normalizeBaseUrl(settings?.apiBaseUrl);
  const model = String(settings?.apiModel || '').trim();
  if (!base || !model) return false;
  if (isLocalEndpoint(base)) return true;
  return String(settings?.apiKey || '').trim().length > 0;
}

export function getChatEndpoint(baseUrl) {
  const base = normalizeBaseUrl(baseUrl);
  if (!base) return '';
  return /\/chat\/completions$/i.test(base) ? base : `${base}/chat/completions`;
}

export function getModelsEndpoint(baseUrl) {
  const base = normalizeBaseUrl(baseUrl);
  if (!base) return '';
  const stripped = base.replace(/\/chat\/completions$/i, '').replace(/\/models$/i, '');
  return `${stripped}/models`;
}

function stripMarkdownFence(raw) {
  let text = String(raw || '').trim();
  const match = text.match(/```(?:json)?\s*([\s\S]*?)```/i);
  if (match) text = match[1].trim();
  return text;
}

export function sanitizeLetheStageOutput(raw, targetStage) {
  let cleaned = String(raw || '')
    .trim()
    .replace(/^["'“”「」『』《》]+|["'“”「」『』《》]+$/g, '')
    .replace(/^(改写后|结果|输出|残句|诗句)[:：]\s*/i, '')
    .trim();

  if (targetStage === 3) {
    const firstLine = cleaned.split(/\r?\n/).find((line) => line.trim().length > 0) || '';
    cleaned = firstLine.trim();
    const chars = Array.from(cleaned);
    if (chars.length > 20) {
      cleaned = chars.slice(0, 20).join('').replace(/[，、；：]$/, '');
    }
  }
  return cleaned;
}

export function parseOakDebateJson(rawText) {
  const cleaned = stripMarkdownFence(rawText);
  const start = cleaned.indexOf('[');
  const end = cleaned.lastIndexOf(']');
  if (start === -1 || end === -1 || end <= start) return null;

  try {
    const parsed = JSON.parse(cleaned.slice(start, end + 1));
    if (!Array.isArray(parsed)) return null;
    const valid = parsed
      .filter((item) => item && typeof item.text === 'string' && item.text.trim())
      .map((item) => {
        const sp = String(item.speaker || '').trim();
        const speaker = sp.includes('栎') || sp.includes('树') ? '古栎' : '行者';
        const text = item.text.trim().replace(/^["「]|["」]$/g, '').slice(0, 26);
        return { speaker, text };
      })
      .slice(0, 4);
    return valid.length >= 2 ? valid : null;
  } catch {
    return null;
  }
}

export function parseDazunUpgradeJson(rawText, fallbackDimension = '山海奇观') {
  const cleaned = stripMarkdownFence(rawText);
  const start = cleaned.indexOf('{');
  const end = cleaned.lastIndexOf('}');
  if (start === -1 || end === -1 || end <= start) return null;

  try {
    const parsed = JSON.parse(cleaned.slice(start, end + 1));
    if (!parsed || typeof parsed !== 'object') return null;

    const title = String(parsed.title || '').trim().replace(/^["「《]|["」》]$/g, '').slice(0, 12);
    const body = String(parsed.body || '').trim();
    const dimension = String(parsed.dimension || fallbackDimension).trim().slice(0, 10) || fallbackDimension;
    let seal = String(parsed.seal || '浮游江海').trim().replace(/[^\u4e00-\u9fa5]/g, '');
    if (seal.length < 4) seal = '浮游江海';
    seal = seal.slice(0, 4);

    if (!title || body.length < 40) return null;
    return { title, dimension, body: body.slice(0, 280), seal };
  } catch {
    return null;
  }
}

async function callChatCompletion(settings, { systemPrompt, userPrompt, temperature = 0.85, maxTokens = 420 }, fetchImpl = globalThis.fetch) {
  const endpoint = getChatEndpoint(settings.apiBaseUrl);
  const model = String(settings.apiModel || '').trim();
  const apiKey = String(settings.apiKey || '').trim();

  if (!endpoint || !model) {
    throw new Error('未配置接口地址或模型名');
  }
  assertSafeLlmEndpoint(settings.apiBaseUrl, apiKey);
  if (typeof fetchImpl !== 'function') {
    throw new Error('当前环境不支持 fetch');
  }

  const headers = { 'Content-Type': 'application/json' };
  if (apiKey) headers.Authorization = `Bearer ${apiKey}`;

  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), 18_000);

  try {
    const res = await fetchImpl(endpoint, {
      method: 'POST',
      headers,
      signal: controller.signal,
      body: JSON.stringify({
        model,
        temperature,
        max_tokens: maxTokens,
        messages: [
          { role: 'system', content: systemPrompt },
          { role: 'user', content: userPrompt }
        ]
      })
    });

    if (!res.ok) {
      throw new Error(`HTTP ${res.status}`);
    }
    const data = await res.json();
    const content = data?.choices?.[0]?.message?.content;
    if (typeof content !== 'string' || !content.trim()) {
      throw new Error('模型返回内容为空');
    }
    return content.trim();
  } finally {
    clearTimeout(timeoutId);
  }
}

export async function fetchAvailableModels(settings, fetchImpl = globalThis.fetch) {
  const endpoint = getModelsEndpoint(settings.apiBaseUrl);
  if (!endpoint) throw new Error('请先填写 Base URL');
  const headers = {};
  const apiKey = String(settings.apiKey || '').trim();
  assertSafeLlmEndpoint(settings.apiBaseUrl, apiKey);
  if (apiKey) headers.Authorization = `Bearer ${apiKey}`;

  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), 10_000);
  try {
    const res = await fetchImpl(endpoint, { method: 'GET', headers, signal: controller.signal });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const data = await res.json();
    const list = Array.isArray(data?.data) ? data.data : Array.isArray(data?.models) ? data.models : [];
    const ids = list
      .map((item) => (typeof item === 'string' ? item : item?.id || item?.name))
      .filter((x) => typeof x === 'string' && x.trim().length > 0);
    return Array.from(new Set(ids)).sort();
  } finally {
    clearTimeout(timeoutId);
  }
}

export async function testLlmConnection(settings, fetchImpl = globalThis.fetch) {
  const base = normalizeBaseUrl(settings?.apiBaseUrl);
  const model = String(settings?.apiModel || '').trim();
  const key = String(settings?.apiKey || '').trim();

  if (!base) {
    return { ok: false, message: '请先填写接口地址（Base URL）。' };
  }
  if (!model) {
    return { ok: false, message: '请先填写或加载模型名称（Model）。' };
  }
  if (!isLocalEndpoint(base) && !key) {
    return { ok: false, message: '远程接口需填写访问密钥（API Key）。' };
  }
  try {
    assertSafeLlmEndpoint(base, key);
  } catch (err) {
    return { ok: false, message: err?.message || '接口地址不安全。' };
  }

  try {
    const reply = await callChatCompletion(
      settings,
      {
        systemPrompt: '你是连通测试助手，请只回复两个汉字：墨通。',
        userPrompt: '试墨',
        temperature: 0.2,
        maxTokens: 16
      },
      fetchImpl
    );
    return {
      ok: true,
      message: `试墨已通（${model}）：${reply.slice(0, 18)}`
    };
  } catch (err) {
    const raw = err?.name === 'AbortError' ? '请求超时（18秒）' : String(err?.message || '连接失败');
    if (/HTTP 401|HTTP 403/.test(raw)) {
      return { ok: false, message: `鉴权未通过（${raw}），请检查 API Key 是否正确或已过期。` };
    }
    if (/HTTP 404/.test(raw)) {
      return { ok: false, message: `接口或模型未找到（${raw}），请检查 Base URL（是否包含 /v1）及模型名。` };
    }
    if (isLocalEndpoint(base) && /Failed to fetch|NetworkError|fetch/i.test(raw)) {
      return {
        ok: false,
        message: '未能连上本地 Ollama：请确认服务已启动，且设置 OLLAMA_ORIGINS="*" 允许浏览器跨域。'
      };
    }
    return { ok: false, message: `试墨未通：${raw}` };
  }
}

export async function weatherNoteWithLLM(settings, content, targetStage, fetchImpl) {
  const systemPrompt = targetStage === 3 ? LETHE_STAGE_3_PROMPT : LETHE_STAGE_2_PROMPT;
  const raw = await callChatCompletion(
    settings,
    {
      systemPrompt,
      userPrompt: content,
      temperature: targetStage === 3 ? 0.92 : 0.72,
      maxTokens: targetStage === 3 ? 80 : 220
    },
    fetchImpl
  );
  const cleaned = sanitizeLetheStageOutput(raw, targetStage);
  if (!cleaned) throw new Error('风化输出为空');
  return cleaned;
}

export async function generateOakDebateWithLLM(settings, context = {}, fetchImpl) {
  const shichen = context.shichen || '未';
  const themeLabel = context.themeLabel || '生宣';
  const weather = context.rainLevel > 0.15 ? '细雨微落' : '清风微拂';
  const raw = await callChatCompletion(
    settings,
    {
      systemPrompt: OAK_DEBATE_PROMPT,
      userPrompt: `当前为${shichen}时，纸境${themeLabel}，${weather}。请生成一段树下辩经。`,
      temperature: 0.9,
      maxTokens: 240
    },
    fetchImpl
  );
  const parsed = parseOakDebateJson(raw);
  if (!parsed) throw new Error('辩经 JSON 格式不符');
  return parsed;
}

export async function elevateGourdWithLLM(settings, rawText, dimension, fetchImpl) {
  const raw = await callChatCompletion(
    settings,
    {
      systemPrompt: DAZUN_UPGRADE_PROMPT,
      userPrompt: `指定维度：${dimension}\n起念原文：${rawText}\n请直接输出严格 JSON。`,
      temperature: 1.0,
      maxTokens: 520
    },
    fetchImpl
  );
  const parsed = parseDazunUpgradeJson(raw, dimension);
  if (!parsed) throw new Error('浮游笺 JSON 格式不符');
  return parsed;
}
