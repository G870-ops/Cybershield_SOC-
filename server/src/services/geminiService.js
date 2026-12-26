import { GoogleGenAI } from '@google/genai';
import { env } from '../config/env.js';
import { ATTACK_TYPES, SEVERITY_LEVELS, SOC_NODES } from '../models/MatchHistory.js';
import { DEFENSE_ACTIONS, pickCuratedIncident, shuffleArray } from './curatedIncidents.js';

const ACTION_IDS = Object.keys(DEFENSE_ACTIONS);

let genAiClient = null;
function getGenAiClient() {
  if (!env.geminiApiKey) {
    return null;
  }
  if (!genAiClient) {
    genAiClient = new GoogleGenAI({ apiKey: env.geminiApiKey });
  }
  return genAiClient;
}

export function isGeminiConfigured() {
  return Boolean(env.geminiApiKey);
}

const WAVE_RESPONSE_JSON_SCHEMA = {
  type: 'object',
  properties: {
    attackType: { type: 'string', enum: ATTACK_TYPES },
    targetNode: { type: 'string', enum: SOC_NODES },
    severity: { type: 'string', enum: SEVERITY_LEVELS },
    title: { type: 'string' },
    logPayload: { type: 'string' },
    indicators: {
      type: 'array',
      items: { type: 'string' },
      minItems: 3,
      maxItems: 4,
    },
    correctActionId: { type: 'string', enum: ACTION_IDS },
    distractorActionIds: {
      type: 'array',
      items: { type: 'string', enum: ACTION_IDS },
      minItems: 3,
      maxItems: 3,
    },
    aiExplanation: { type: 'string' },
    mitigationTip: { type: 'string' },
    hint: { type: 'string' },
  },
  required: [
    'attackType',
    'targetNode',
    'severity',
    'title',
    'logPayload',
    'indicators',
    'correctActionId',
    'distractorActionIds',
    'aiExplanation',
    'mitigationTip',
    'hint',
  ],
  additionalProperties: false,
};

function validateAndNormalizeWave(raw) {
  if (!raw || typeof raw !== 'object') {
    return null;
  }
  if (
    !ATTACK_TYPES.includes(raw.attackType) ||
    !SOC_NODES.includes(raw.targetNode) ||
    !SEVERITY_LEVELS.includes(raw.severity)
  ) {
    return null;
  }
  if (!DEFENSE_ACTIONS[raw.correctActionId]) {
    return null;
  }
  const distractors = Array.isArray(raw.distractorActionIds)
    ? raw.distractorActionIds.filter((id) => Boolean(DEFENSE_ACTIONS[id]) && id !== raw.correctActionId)
    : [];
  const uniqueDistractors = [...new Set(distractors)].slice(0, 3);
  if (uniqueDistractors.length < 3) {
    const filler = ACTION_IDS.filter(
      (id) => id !== raw.correctActionId && !uniqueDistractors.includes(id)
    );
    while (uniqueDistractors.length < 3 && filler.length > 0) {
      uniqueDistractors.push(filler.shift());
    }
  }
  if (uniqueDistractors.length !== 3) {
    return null;
  }

  const title = String(raw.title || '').trim();
  const logPayload = String(raw.logPayload || '').trim();
  const aiExplanation = String(raw.aiExplanation || '').trim();
  if (!title || !logPayload || !aiExplanation) {
    return null;
  }

  const indicators = Array.isArray(raw.indicators)
    ? raw.indicators.map((item) => String(item).trim()).filter(Boolean).slice(0, 4)
    : [];
  if (indicators.length < 2) {
    return null;
  }

  const optionIds = shuffleArray([raw.correctActionId, ...uniqueDistractors]);
  const options = optionIds.map((id) => {
    const act = DEFENSE_ACTIONS[id];
    return {
      id: act.id,
      label: act.label,
      category: act.category,
      description: act.description,
    };
  });

  return {
    id: `gemini-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    attackType: raw.attackType,
    targetNode: raw.targetNode,
    severity: raw.severity,
    title,
    logPayload,
    indicators,
    options,
    correctActionId: raw.correctActionId,
    correctActionLabel: DEFENSE_ACTIONS[raw.correctActionId].label,
    aiExplanation,
    mitigationTip: String(raw.mitigationTip || '').trim(),
    hint: String(raw.hint || '').trim() || 'Correlate target node telemetry with the primary IOC.',
    aiSource: 'gemini',
  };
}

export async function generateSocWave({
  difficulty = 'Beginner',
  waveNumber = 1,
  usedIds = new Set(),
  preferredAttackType = null,
} = {}) {
  const client = getGenAiClient();
  if (!client) {
    return pickCuratedIncident({ difficulty, usedIds, preferredAttackType });
  }

  const actionSummary = ACTION_IDS.map(
    (id) => `- ${id}: ${DEFENSE_ACTIONS[id].label} (${DEFENSE_ACTIONS[id].description})`
  ).join('\n');

  const prompt = [
    `Generate Wave #${waveNumber} for an educational SOC cybersecurity defense simulator.`,
    `Difficulty: ${difficulty}.`,
    preferredAttackType ? `Focus attackType on: ${preferredAttackType}.` : `Choose one attackType from ${ATTACK_TYPES.join(', ')}.`,
    `Choose targetNode from ${SOC_NODES.join(', ')}.`,
    `Choose severity appropriate for ${difficulty} (Beginner mostly LOW/MEDIUM/HIGH, Intermediate MEDIUM/HIGH, Advanced HIGH/CRITICAL).`,
    `Produce realistic 3-4 line SIEM / firewall / auth / HTTP / SMTP log telemetry (no real personal PII; use synthetic RFC 5737 IPs like 198.51.100.x or 203.0.113.x and synthetic domains).`,
    `Available Defense Playbook Actions (pick exactly 1 correctActionId and 3 plausible but inferior distractorActionIds):\n${actionSummary}`,
  ].join('\n\n');

  try {
    const response = await client.models.generateContent({
      model: env.geminiModel,
      contents: prompt,
      config: {
        systemInstruction:
          'You are a Principal SOC Architect building realistic defensive cybersecurity triage drills. Output strictly valid JSON matching the requested schema.',
        responseMimeType: 'application/json',
        responseJsonSchema: WAVE_RESPONSE_JSON_SCHEMA,
        temperature: 0.65,
        abortSignal: AbortSignal.timeout(7500),
      },
    });

    const rawText = (response.text || '{}')
      .trim()
      .replace(/^```(?:json)?\s*/i, '')
      .replace(/\s*```$/i, '');
    const parsed = JSON.parse(rawText);
    const normalized = validateAndNormalizeWave(parsed);
    if (normalized) {
      return normalized;
    }
  } catch (err) {
    if (!env.isTest) {
      console.warn(`[Gemini] Falling back to curated scenario for wave ${waveNumber}: ${err.message}`);
    }
  }

  return pickCuratedIncident({ difficulty, usedIds, preferredAttackType });
}

export async function generateAfterActionSummary({ outcome, mode, difficulty, finalIntegrity, waveLogs = [] }) {
  const total = waveLogs.length;
  const correct = waveLogs.filter((w) => w.isCorrect).length;
  const accuracy = total > 0 ? Math.round((correct / total) * 100) : 0;

  const deterministicSummary =
    outcome === 'victory'
      ? `Shift secured in ${mode.toUpperCase()} (${difficulty}) mode with ${finalIntegrity}% Global Integrity and ${accuracy}% triage accuracy across ${total} waves.`
      : outcome === 'breached'
        ? `SOC perimeter breached during ${mode.toUpperCase()} (${difficulty}) operations after ${correct}/${total} threats contained. Review the flagged attack indicators and playbooks below.`
        : `Mission aborted early at ${finalIntegrity}% integrity (${correct}/${total} waves mitigated).`;

  const client = getGenAiClient();
  if (!client || total === 0) {
    return deterministicSummary;
  }

  try {
    const digest = waveLogs
      .map(
        (w) =>
          `Wave ${w.waveNumber} (${w.attackType} on ${w.targetNode}, ${w.severity}): ${w.isCorrect ? 'NEUTRALIZED' : 'MISSED'}`
      )
      .join('; ');

    const response = await client.models.generateContent({
      model: env.geminiModel,
      contents: `Summarize this SOC exercise in 2 concise tactical sentences (max 55 words) highlighting strengths and one concrete improvement focus.\nOutcome: ${outcome}, Mode: ${mode}, Difficulty: ${difficulty}, Final Integrity: ${finalIntegrity}%, Accuracy: ${accuracy}%.\nWaves: ${digest}`,
      config: {
        temperature: 0.4,
        maxOutputTokens: 140,
        abortSignal: AbortSignal.timeout(4500),
      },
    });
    const text = response.text?.trim();
    if (text) {
      return text;
    }
  } catch {
  }

  return deterministicSummary;
}
