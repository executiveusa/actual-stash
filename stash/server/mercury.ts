// Stash Mercury Diffusion Advisor engine (lifted from paulis-pope-bot pattern).
// Uses Inception Labs Mercury (mercury-3) when INCEPTION_API_KEY is present,
// falls back to OpenRouter free model when OPENROUTER_API_KEY is present,
// and falls back to a crisp deterministic grounded advisor when offline/no keys.
//
// HARD PRIVACY LAW: Always receives ONLY the requesting partner's private context
// plus the shared household envelopes/occasions/loans. Partner A and Partner B
// private contexts NEVER cross.

import type { JevDecision } from './jev.js';

export interface AdvisorContextPayload {
  userName: string;
  lang: 'en' | 'es';
  privateProfile: Record<string, string>;
  envelopes: { id: string; name: string; nameEs: string; amount: number; targetAmount: number }[];
  occasions: { title: string; eventDate: string; targetAmount: number; savedAmount: number; kind: string }[];
  loans: { title: string; principal: number; repaid: number; selfInterestPct: number; monthlyCashflowEst: number }[];
}

function buildSystemPrompt(ctx: AdvisorContextPayload, decision: JevDecision): string {
  const total = ctx.envelopes.reduce((s, e) => s + e.amount, 0);
  const envSummary = ctx.envelopes
    .map((e) => `${ctx.lang === 'es' ? e.nameEs : e.name}: $${e.amount.toFixed(0)} / $${e.targetAmount.toFixed(0)}`)
    .join(', ');
  const occSummary =
    ctx.occasions.length > 0
      ? ctx.occasions
          .map((o) => `${o.title} (${o.eventDate}): $${o.savedAmount}/$${o.targetAmount}`)
          .join('; ')
      : 'none yet';
  const loanSummary =
    ctx.loans.length > 0
      ? ctx.loans
          .map(
            (l) =>
              `${l.title}: $${l.repaid}/$${l.principal} repaid (${l.selfInterestPct}% self-interest, est $${l.monthlyCashflowEst}/mo)`
          )
          .join('; ')
      : 'none active';
  const privateSummary = Object.keys(ctx.privateProfile).length
    ? JSON.stringify(ctx.privateProfile)
    : 'Not onboarded yet';

  return [
    `You are Stash, a calm, visual, ELI5 couples financial advisor for ${ctx.userName}.`,
    `Language: respond ONLY in ${ctx.lang === 'es' ? 'Spanish (warm, plain, short)' : 'English (warm, plain, short)'}.`,
    `Style: ADHD-friendly. Lead with 1 bold headline, 3 short bullets max, 1 concrete next tap. No walls of text.`,
    `Privacy rule: You ONLY see ${ctx.userName}'s private context and the shared household envelopes. Never reference or guess the other partner's private notes.`,
    `Philosophy: Envelope stuffing for defense + Nelson Nash "Be Your Own Banker" self-loans for offense (funding cash-flowing micro-machines, US/MX cross-border awareness, CDMX & Puerto Vallarta eco/tourism/Amazon opportunities).`,
    `JEV routed intent: ${decision.intent} (${decision.tier}).`,
    `Shared Household Total: $${total.toFixed(0)}. Envelopes: ${envSummary}.`,
    `Upcoming Dates & Birthdays: ${occSummary}.`,
    `Active Family Bank Self-Loans: ${loanSummary}.`,
    `${ctx.userName}'s Private Context: ${privateSummary}.`,
  ].join('\n');
}

function buildDeterministicReply(message: string, ctx: AdvisorContextPayload, decision: JevDecision): string {
  const total = ctx.envelopes.reduce((s, e) => s + e.amount, 0);
  const saving = ctx.envelopes.find((e) => e.id === 'saving')?.amount ?? 0;
  const es = ctx.lang === 'es';

  if (decision.intent === 'birthday_reminder') {
    const nextOcc = ctx.occasions[0];
    return es
      ? `**Fechas y Sobres Programados**\n\n- Total compartido hoy: **$${total.toLocaleString()}**\n- ${nextOcc ? `Próxima fecha: **${nextOcc.title}** (${nextOcc.eventDate}) — llevas $${nextOcc.savedAmount} de $${nextOcc.targetAmount}.` : 'Aún no hay cumpleaños guardados.'}\n- Consejo: divide la meta entre las semanas que faltan y separa eso cada lunes.\n\n**Siguiente paso:** Abre la pestaña **Fechas y Banco** para agregar una fecha o cumpleaños.`
      : `**Dates & Programmed Envelopes**\n\n- Shared household total: **$${total.toLocaleString()}**\n- ${nextOcc ? `Next up: **${nextOcc.title}** (${nextOcc.eventDate}) — $${nextOcc.savedAmount} saved of $${nextOcc.targetAmount}.` : 'No birthdays or dates programmed yet.'}\n- Tip: divide the target by weeks left and stuff that exact amount every Monday.\n\n**Next tap:** Open **Dates & Bank** to program a birthday or recurring reminder.`;
  }

  if (decision.intent === 'family_bank_loan') {
    const safeLoan = Math.round(saving * 0.4);
    return es
      ? `**Tu Banco Familiar (Nelson Nash)**\n\n- Tu sobre de Ahorro tiene **$${saving.toLocaleString()}**.\n- Préstamo seguro a ti mismo (40%): **$${safeLoan.toLocaleString()}** para una máquina o proyecto que genere flujo de caja.\n- Regla de oro: págate de vuelta al sobre de Ahorro + 5% de interés propio para que el fondo crezca cada ciclo.\n\n**Siguiente paso:** Registra un auto-préstamo en **Fechas y Banco**.`
      : `**Your Family Bank (Nelson Nash)**\n\n- Your Saving envelope holds **$${saving.toLocaleString()}**.\n- Safe self-loan capacity (40%): **$${safeLoan.toLocaleString()}** for a cash-flowing micro-machine or asset.\n- Golden rule: pay your Saving pool back + 5% self-interest so your family capital compounds every cycle.\n\n**Next tap:** Log a self-loan in **Dates & Bank** to track payback months.`;
  }

  if (decision.intent === 'opportunity_scan') {
    return es
      ? `**Radar CDMX y Puerto Vallarta**\n\n- **Impresión 3D / Grabado Láser:** piezas eco-turísticas personalizadas para hoteles y boutiques en PV (recuperación típica: 2–4 meses).\n- **Micro-lotes Amazon MX/US:** accesorios livianos de alto margen financiados con un auto-préstamo de **$${Math.round(saving * 0.3).toLocaleString()}**.\n- **Crédito inteligente:** usa crédito a meses sin intereses solo cuando el activo ya tenga demanda validada.\n\n**Siguiente paso:** Conecta ` + '`INCEPTION_API_KEY`' + ` o ` + '`OPENROUTER_API_KEY`' + ` en tu servidor para investigación en vivo.`
      : `**CDMX & Puerto Vallarta Opportunity Radar**\n\n- **Compact 3D Print / Laser Etch:** eco-souvenirs & custom hospitality goods for PV boutiques (typical payback: 2–4 months).\n- **Micro-Batch Amazon US/MX:** lightweight high-margin items funded via a **$${Math.round(saving * 0.3).toLocaleString()}** Family Bank self-loan.\n- **Smart Credit Rule:** only pair 0% APR bank credit with a pre-validated cash-flowing asset.\n\n**Next tap:** Add ` + '`INCEPTION_API_KEY`' + ` on your server for live Mercury-3 diffusion strategy.`;
  }

  return es
    ? `**Resumen de Stash para ${ctx.userName}**\n\n- Balance compartido: **$${total.toLocaleString()}** en ${ctx.envelopes.length} sobres.\n- Tu contexto privado está **100% aislado** (solo tú y el agente lo ven).\n- Pregúntame sobre sobres, cumpleaños, auto-préstamos Nelson Nash o análisis de gastos.\n\n**Siguiente paso:** Toca el micrófono para hablar o pega un estado de cuenta en **Conectar**.`
    : `**Stash Pulse for ${ctx.userName}**\n\n- Shared balance: **$${total.toLocaleString()}** across ${ctx.envelopes.length} envelopes.\n- Your private context is **100% isolated** — never mixed with your partner's private notes.\n- Ask me about envelopes, upcoming birthdays, Nelson Nash self-loans, or statement leaks.\n\n**Next tap:** Tap the mic to talk or paste a statement in **Connect**.`;
}

export async function streamAdvisorReply(
  message: string,
  ctx: AdvisorContextPayload,
  decision: JevDecision,
  onDelta: (chunk: string) => void
): Promise<{ provider: string; model: string }> {
  const systemPrompt = buildSystemPrompt(ctx, decision);
  const inceptionKey = process.env.INCEPTION_API_KEY;
  const openRouterKey = process.env.OPENROUTER_API_KEY;

  // 1. Primary: Real Inception Labs Mercury Diffusion (mercury-3)
  // 2. Secondary: OpenRouter (free fast model when JEV routes free_fast, or fallback)
  const useOpenRouterFirst = decision.tier === 'free_fast' && !!openRouterKey;
  const endpoint = useOpenRouterFirst
    ? 'https://openrouter.ai/api/v1/chat/completions'
    : inceptionKey
    ? 'https://api.inceptionlabs.ai/v1/chat/completions'
    : openRouterKey
    ? 'https://openrouter.ai/api/v1/chat/completions'
    : null;

  const apiKey = useOpenRouterFirst ? openRouterKey : inceptionKey || openRouterKey;
  const model = useOpenRouterFirst
    ? decision.recommendedModel
    : inceptionKey
    ? process.env.MERCURY_MODEL || 'mercury-3'
    : process.env.OPENROUTER_FREE_MODEL || 'meta-llama/llama-3.3-70b-instruct:free';

  if (endpoint && apiKey) {
    try {
      const res = await fetch(endpoint, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${apiKey}`,
        },
        body: JSON.stringify({
          model,
          stream: true,
          temperature: 0.4,
          max_tokens: 420,
          messages: [
            { role: 'system', content: systemPrompt },
            { role: 'user', content: message },
          ],
        }),
      });

      if (res.ok && res.body) {
        const reader = res.body.getReader();
        const decoder = new TextDecoder();
        let buffer = '';
        while (true) {
          const { done, value } = await reader.read();
          if (done) break;
          buffer += decoder.decode(value, { stream: true });
          const lines = buffer.split('\n');
          buffer = lines.pop() || '';
          for (const line of lines) {
            const trimmed = line.trim();
            if (!trimmed.startsWith('data:')) continue;
            const payload = trimmed.slice(5).trim();
            if (payload === '[DONE]') continue;
            try {
              const json = JSON.parse(payload) as {
                choices?: { delta?: { content?: string } }[];
              };
              const delta = json.choices?.[0]?.delta?.content;
              if (delta) onDelta(delta);
            } catch {
              // ignore partial SSE JSON
            }
          }
        }
        return {
          provider: endpoint.includes('inceptionlabs') ? 'mercury-diffusion' : 'openrouter',
          model,
        };
      }
    } catch {
      // fall through cleanly to deterministic grounded streamer
    }
  }

  // Deterministic grounded streaming (triggers real CrystallizeText diffusion effect even without API keys!)
  const reply = buildDeterministicReply(message, ctx, decision);
  const words = reply.split(/(\s+)/);
  for (let i = 0; i < words.length; i += 3) {
    onDelta(words.slice(i, i + 3).join(''));
    await new Promise((r) => setTimeout(r, 24));
  }
  return { provider: 'grounded-local', model: 'stash-icm-v1' };
}
