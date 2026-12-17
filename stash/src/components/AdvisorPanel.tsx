import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { api, type JevMeta } from '../api';
import { CrystallizeText } from './CrystallizeText';

interface AdvisorPanelProps {
  userName: string;
}

interface ChatMsg {
  id: string;
  role: 'user' | 'assistant';
  text: string;
  streaming?: boolean;
  jev?: JevMeta;
  model?: string;
}

const ONBOARD_STEPS_EN = [
  { key: 'currency', q: 'Which currency feels most natural to you?', chips: ['USD ($)', 'MXN ($)', 'Both USD + MXN'] },
  { key: 'priority', q: 'What is your #1 money wish this year?', chips: ['Peace of mind', 'Travel together', 'Buy cash-flow machines', 'Emergency cushion'] },
  { key: 'foodStyle', q: 'How do you feel about our monthly food & dining spend?', chips: ['Feels right', 'A bit high', 'Want to trim 15%'] },
  { key: 'upcomingDate', q: 'Name one birthday or special date we should pre-fund:', chips: ['Anniversary', 'Partner birthday', 'Family trip'] },
  { key: 'alertStyle', q: 'How should Stash nudge you?', chips: ['Short visual cards', 'Weekly Sunday check-in', 'Voice summary'] },
];

const ONBOARD_STEPS_ES = [
  { key: 'currency', q: '¿Qué moneda se te hace más cómoda?', chips: ['USD ($)', 'MXN ($)', 'Ambos USD + MXN'] },
  { key: 'priority', q: '¿Cuál es tu deseo #1 de dinero este año?', chips: ['Tranquilidad', 'Viajar juntos', 'Máquinas con flujo', 'Fondo de emergencia'] },
  { key: 'foodStyle', q: '¿Cómo sientes nuestro gasto mensual en comida?', chips: ['Bien', 'Un poco alto', 'Recortar 15%'] },
  { key: 'upcomingDate', q: 'Nombra un cumpleaños o fecha especial para apartar:', chips: ['Aniversario', 'Cumpleaños', 'Viaje familiar'] },
  { key: 'alertStyle', q: '¿Cómo prefieres los avisos de Stash?', chips: ['Tarjetas visuales', 'Resumen los domingos', 'Resumen por voz'] },
];

export function AdvisorPanel({ userName }: AdvisorPanelProps) {
  const { i18n } = useTranslation();
  const lang: 'en' | 'es' = i18n.language?.startsWith('es') ? 'es' : 'en';
  const es = lang === 'es';

  const [onboarded, setOnboarded] = useState<boolean | null>(null);
  const [stepIdx, setStepIdx] = useState(0);
  const [profile, setProfile] = useState<Record<string, string>>({});
  const [customAnswer, setCustomAnswer] = useState('');

  const [messages, setMessages] = useState<ChatMsg[]>([]);
  const [input, setInput] = useState('');
  const [busy, setBusy] = useState(false);
  const [listening, setListening] = useState(false);
  const [speakReplies, setSpeakReplies] = useState(false);
  const endRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    api
      .getOnboarding()
      .then((res) => {
        setOnboarded(res.onboarded);
        setProfile(res.profile || {});
      })
      .catch(() => setOnboarded(true));
  }, []);

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages]);

  const steps = es ? ONBOARD_STEPS_ES : ONBOARD_STEPS_EN;

  const answerOnboard = async (val: string) => {
    const clean = val.trim();
    if (!clean) return;
    const step = steps[stepIdx];
    const nextProfile = { ...profile, [step.key]: clean };
    setProfile(nextProfile);
    setCustomAnswer('');
    if (stepIdx + 1 < steps.length) {
      setStepIdx(stepIdx + 1);
    } else {
      await api.saveOnboarding(nextProfile).catch(() => {});
      setOnboarded(true);
      setMessages([
        {
          id: 'welcome',
          role: 'assistant',
          text: es
            ? `**Listo, ${userName}. Tu contexto privado está guardado.**\n\n- Solo tú y Stash ven tus respuestas — nunca se cruzan con el contexto privado de tu pareja.\n- Ya puedo ayudarte con sobres, cumpleaños, auto-préstamos Nelson Nash y oportunidades en CDMX/PV.\n\n**Siguiente paso:** Toca una idea rápida abajo o usa el micrófono.`
            : `**Locked in, ${userName}. Your private context is saved.**\n\n- Only you and Stash see your private answers — they never cross with your partner's context.\n- Ask me about envelopes, birthdays, Nelson Nash self-loans, or CDMX/PV cash-flow ideas.\n\n**Next tap:** Tap a quick prompt below or hit the mic.`,
        },
      ]);
    }
  };

  const sendMessage = async (textToSend?: string) => {
    const q = (textToSend ?? input).trim();
    if (!q || busy) return;
    setInput('');
    setBusy(true);

    const userMsg: ChatMsg = { id: `u-${Date.now()}`, role: 'user', text: q };
    const botId = `a-${Date.now()}`;
    setMessages((prev) => [...prev, userMsg, { id: botId, role: 'assistant', text: '', streaming: true }]);

    let fullText = '';
    try {
      await api.streamAdvisor(q, lang, {
        onMeta: (jev) => {
          setMessages((prev) => prev.map((m) => (m.id === botId ? { ...m, jev } : m)));
        },
        onDelta: (chunk) => {
          fullText += chunk;
          setMessages((prev) => prev.map((m) => (m.id === botId ? { ...m, text: fullText } : m)));
        },
        onDone: (info) => {
          setMessages((prev) =>
            prev.map((m) => (m.id === botId ? { ...m, streaming: false, model: `${info.provider} · ${info.model}` } : m))
          );
          if (speakReplies && 'speechSynthesis' in window && fullText) {
            const utter = new SpeechSynthesisUtterance(fullText.replace(/[*`#]/g, ''));
            utter.lang = es ? 'es-MX' : 'en-US';
            window.speechSynthesis.cancel();
            window.speechSynthesis.speak(utter);
          }
        },
      });
    } catch {
      setMessages((prev) =>
        prev.map((m) =>
          m.id === botId
            ? { ...m, streaming: false, text: es ? 'No se pudo conectar al asesor.' : 'Could not reach advisor.' }
            : m
        )
      );
    } finally {
      setBusy(false);
    }
  };

  const toggleVoice = () => {
    const SR = (window as unknown as { SpeechRecognition?: any; webkitSpeechRecognition?: any }).SpeechRecognition ||
      (window as unknown as { webkitSpeechRecognition?: any }).webkitSpeechRecognition;
    if (!SR) {
      alert(es ? 'Tu navegador no soporta dictado de voz.' : 'Voice dictation is not supported in this browser.');
      return;
    }
    const rec = new SR();
    rec.lang = es ? 'es-MX' : 'en-US';
    rec.interimResults = false;
    rec.onstart = () => setListening(true);
    rec.onend = () => setListening(false);
    rec.onresult = (e: any) => {
      const spoken = e.results?.[0]?.[0]?.transcript || '';
      if (spoken) void sendMessage(spoken);
    };
    rec.start();
  };

  const quickPrompts = es
    ? [
        '¿Cómo van nuestros sobres hoy?',
        '¿Cuánto puedo auto-prestarme estilo Nelson Nash?',
        'Ideas de máquinas rentables en Puerto Vallarta o CDMX',
        '¿Qué cumpleaños o fechas vienen pronto?',
      ]
    : [
        'How are our envelopes looking today?',
        'How much can I self-loan Nelson Nash style?',
        'Cash-flow micro-machine ideas for PV or CDMX',
        'What birthdays or dates are coming up?',
      ];

  return (
    <div className="advisor-panel">
      <div className="panel-head-row">
        <div>
          <h2 className="panel-heading">{es ? 'Asesor Stash (Mercury)' : 'Stash Advisor (Mercury)'}</h2>
          <p className="panel-sub">
            {es
              ? `Contexto privado solo de ${userName} · Enrutado por JEV · Difusión Mercury`
              : `${userName}'s isolated private context · JEV routed · Mercury diffusion`}
          </p>
        </div>
        <button
          type="button"
          className={`pill-toggle ${speakReplies ? 'active' : ''}`}
          onClick={() => setSpeakReplies((v) => !v)}
        >
          {speakReplies ? (es ? '🔊 Voz ON' : '🔊 Voice ON') : es ? '🔇 Voz OFF' : '🔇 Voice OFF'}
        </button>
      </div>

      {onboarded === false && (
        <div className="onboard-card">
          <div className="onboard-badge">
            {es
              ? `Entrevista Privada · Paso ${stepIdx + 1} de ${steps.length}`
              : `Private Onboarding · Step ${stepIdx + 1} of ${steps.length}`}
          </div>
          <h3 className="onboard-q">{steps[stepIdx].q}</h3>
          <p className="onboard-note">
            {es
              ? 'Solo tu agente ve tus respuestas. Tu contexto nunca se mezcla con el de tu pareja.'
              : 'Only your agent sees your answers. Your private context never crosses with your partner.'}
          </p>
          <div className="chip-row">
            {steps[stepIdx].chips.map((c) => (
              <button key={c} type="button" className="chip-btn" onClick={() => void answerOnboard(c)}>
                {c}
              </button>
            ))}
          </div>
          <div className="onboard-custom">
            <input
              type="text"
              className="note-input"
              value={customAnswer}
              onChange={(e) => setCustomAnswer(e.target.value)}
              placeholder={es ? 'O escribe tu propia respuesta...' : 'Or type your own answer...'}
              onKeyDown={(e) => e.key === 'Enter' && void answerOnboard(customAnswer)}
            />
            <button type="button" className="gold-btn-sm" onClick={() => void answerOnboard(customAnswer)}>
              {es ? 'Siguiente' : 'Next'}
            </button>
          </div>
        </div>
      )}

      {onboarded !== false && (
        <>
          <div className="chip-row">
            {quickPrompts.map((qp) => (
              <button key={qp} type="button" className="chip-btn" onClick={() => void sendMessage(qp)} disabled={busy}>
                {qp}
              </button>
            ))}
          </div>

          <div className="chat-feed">
            {messages.length === 0 && (
              <div className="chat-empty">
                {es
                  ? 'Habla por voz o toca una pregunta arriba para ver la respuesta cristalizar con Mercury.'
                  : 'Tap the mic or pick a quick question above to watch Mercury crystallize your answer.'}
              </div>
            )}
            {messages.map((m) => (
              <div key={m.id} className={`chat-bubble ${m.role}`}>
                {m.jev && (
                  <div className="jev-pill">
                    JEV: {m.jev.intent} · {m.jev.latencyMs}ms {m.model ? `· ${m.model}` : ''}
                  </div>
                )}
                {m.role === 'assistant' ? (
                  <CrystallizeText text={m.text} isStreaming={Boolean(m.streaming)} />
                ) : (
                  <div>{m.text}</div>
                )}
              </div>
            ))}
            <div ref={endRef} />
          </div>

          <div className="chat-composer">
            <button
              type="button"
              className={`mic-btn ${listening ? 'listening' : ''}`}
              onClick={toggleVoice}
              title={es ? 'Hablar por voz' : 'Speak by voice'}
            >
              {listening ? '🔴' : '🎙️'}
            </button>
            <input
              type="text"
              className="note-input"
              value={input}
              onChange={(e) => setInput(e.target.value)}
              placeholder={es ? 'Pregunta o dicta a Stash...' : 'Ask or speak to Stash...'}
              onKeyDown={(e) => e.key === 'Enter' && void sendMessage()}
              disabled={busy}
            />
            <button type="button" className="gold-btn-sm" onClick={() => void sendMessage()} disabled={busy || !input.trim()}>
              {es ? 'Enviar' : 'Send'}
            </button>
          </div>
        </>
      )}
    </div>
  );
}
