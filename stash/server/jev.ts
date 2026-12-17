// Optional JEV (~typesafe/jev-latest via OpenRouter) fast decision router.
// Zero hard dependency: when OPENROUTER_API_KEY is not set or the API is
// unreachable, falls back to a deterministic sub-millisecond classifier.

export type StashIntent =
  | 'quick_envelope'
  | 'birthday_reminder'
  | 'family_bank_loan'
  | 'statement_audit'
  | 'opportunity_scan'
  | 'onboarding'
  | 'general_chat';

export interface JevDecision {
  intent: StashIntent;
  tier: 'free_fast' | 'mercury_diffusion' | 'deep_strategy';
  recommendedModel: string;
  confidence: number;
  source: 'jev-openrouter' | 'deterministic-fallback';
  latencyMs: number;
}

function deterministicClassify(message: string, onboarded: boolean): JevDecision {
  const t0 = Date.now();
  const q = message.toLowerCase();

  if (!onboarded && q.length < 180) {
    return {
      intent: 'onboarding',
      tier: 'mercury_diffusion',
      recommendedModel: process.env.MERCURY_MODEL || 'mercury-3',
      confidence: 0.9,
      source: 'deterministic-fallback',
      latencyMs: Date.now() - t0,
    };
  }
  if (/birthday|cumple|anniversary|aniversario|remind|recordar|date|fecha/.test(q)) {
    return {
      intent: 'birthday_reminder',
      tier: 'free_fast',
      recommendedModel: 'meta-llama/llama-3.3-70b-instruct:free',
      confidence: 0.88,
      source: 'deterministic-fallback',
      latencyMs: Date.now() - t0,
    };
  }
  if (/nelson|nash|loan|préstamo|prestamo|credit|crédito|credito|machine|máquina|maquina|roi|self-loan/.test(q)) {
    return {
      intent: 'family_bank_loan',
      tier: 'deep_strategy',
      recommendedModel: process.env.MERCURY_MODEL || 'mercury-3',
      confidence: 0.91,
      source: 'deterministic-fallback',
      latencyMs: Date.now() - t0,
    };
  }
  if (/statement|estado de cuenta|composio|spend|gasto|food|comida|waste|leak|fuga|subscription/.test(q)) {
    return {
      intent: 'statement_audit',
      tier: 'mercury_diffusion',
      recommendedModel: process.env.MERCURY_MODEL || 'mercury-3',
      confidence: 0.89,
      source: 'deterministic-fallback',
      latencyMs: Date.now() - t0,
    };
  }
  if (/vallarta|cdmx|amazon|3d print|eco|tourist|invest|invertir|opportunity|oportunidad|mexico/.test(q)) {
    return {
      intent: 'opportunity_scan',
      tier: 'deep_strategy',
      recommendedModel: process.env.MERCURY_MODEL || 'mercury-3',
      confidence: 0.9,
      source: 'deterministic-fallback',
      latencyMs: Date.now() - t0,
    };
  }
  if (/add|deposit|withdraw|balance|saldo|envelope|sobre|saving|ahorro|bills|cuentas/.test(q)) {
    return {
      intent: 'quick_envelope',
      tier: 'free_fast',
      recommendedModel: 'meta-llama/llama-3.3-70b-instruct:free',
      confidence: 0.86,
      source: 'deterministic-fallback',
      latencyMs: Date.now() - t0,
    };
  }
  return {
    intent: 'general_chat',
    tier: 'mercury_diffusion',
    recommendedModel: process.env.MERCURY_MODEL || 'mercury-3',
    confidence: 0.78,
    source: 'deterministic-fallback',
    latencyMs: Date.now() - t0,
  };
}

export async function routeWithJev(message: string, onboarded: boolean): Promise<JevDecision> {
  const apiKey = process.env.OPENROUTER_API_KEY;
  if (!apiKey) {
    return deterministicClassify(message, onboarded);
  }

  const t0 = Date.now();
  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 2200);

    const res = await fetch('https://openrouter.ai/api/v1/chat/completions', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${apiKey}`,
        'HTTP-Referer': 'https://stash.local',
        'X-Title': 'Stash Couples OS',
      },
      signal: controller.signal,
      body: JSON.stringify({
        model: process.env.JEV_MODEL || '~typesafe/jev-latest',
        max_tokens: 48,
        temperature: 0,
        messages: [
          {
            role: 'system',
            content:
              'Classify the user message into exactly one JSON object: {"intent":"quick_envelope|birthday_reminder|family_bank_loan|statement_audit|opportunity_scan|onboarding|general_chat","tier":"free_fast|mercury_diffusion|deep_strategy","confidence":0.0-1.0}. Output JSON only.',
          },
          { role: 'user', content: message.slice(0, 400) },
        ],
      }),
    });
    clearTimeout(timer);

    if (!res.ok) return deterministicClassify(message, onboarded);
    const data = (await res.json()) as { choices?: { message?: { content?: string } }[] };
    const raw = data.choices?.[0]?.message?.content?.trim() || '';
    const match = raw.match(/\{[\s\S]*\}/);
    if (!match) return deterministicClassify(message, onboarded);

    const parsed = JSON.parse(match[0]) as Partial<JevDecision>;
    const validIntents: StashIntent[] = [
      'quick_envelope',
      'birthday_reminder',
      'family_bank_loan',
      'statement_audit',
      'opportunity_scan',
      'onboarding',
      'general_chat',
    ];
    const intent = validIntents.includes(parsed.intent as StashIntent)
      ? (parsed.intent as StashIntent)
      : 'general_chat';
    const tier =
      parsed.tier === 'free_fast' || parsed.tier === 'deep_strategy'
        ? parsed.tier
        : 'mercury_diffusion';

    return {
      intent,
      tier,
      recommendedModel:
        tier === 'free_fast'
          ? process.env.OPENROUTER_FREE_MODEL || 'meta-llama/llama-3.3-70b-instruct:free'
          : process.env.MERCURY_MODEL || 'mercury-3',
      confidence: typeof parsed.confidence === 'number' ? parsed.confidence : 0.85,
      source: 'jev-openrouter',
      latencyMs: Date.now() - t0,
    };
  } catch {
    return deterministicClassify(message, onboarded);
  }
}
