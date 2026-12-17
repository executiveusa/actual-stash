import { useEffect, useMemo, useRef, useState } from 'react';

/**
 * Signature Mercury Diffusion Crystallize effect (ported from paulis-pope-bot).
 * Incoming streaming tokens briefly materialize as noisy glyphs before snapping
 * cleanly into crisp formatted prose.
 */
const NOISE = '░▒▓█▄▀■□▪▫∙•◦○●¤⌂╬╫╪┼├┤┬┴┌┐└┘│─';

function pickNoise(seed: number): string {
  return NOISE[Math.abs(seed * 2654435761) % NOISE.length];
}

interface CrystallizeTextProps {
  text: string;
  isStreaming?: boolean;
  settleMs?: number;
  maxNoiseWindow?: number;
  keepRealRatio?: number;
  className?: string;
}

function renderFormattedLines(input: string) {
  return input.split('\n').map((line, idx) => {
    const parts = line.split(/(\*\*[^*]+\*\*|`[^`]+`)/g);
    return (
      <div key={idx} className={line.trim().startsWith('- ') ? 'cryst-bullet' : 'cryst-line'}>
        {parts.map((part, j) => {
          if (part.startsWith('**') && part.endsWith('**')) {
            return <strong key={j}>{part.slice(2, -2)}</strong>;
          }
          if (part.startsWith('`') && part.endsWith('`')) {
            return <code key={j}>{part.slice(1, -1)}</code>;
          }
          return <span key={j}>{part}</span>;
        })}
      </div>
    );
  });
}

export function CrystallizeText({
  text = '',
  isStreaming = false,
  settleMs = 210,
  maxNoiseWindow = 36,
  keepRealRatio = 0.28,
  className = '',
}: CrystallizeTextProps) {
  const prevLenRef = useRef(0);
  const [resolvedUpTo, setResolvedUpTo] = useState(0);
  const timersRef = useRef<number[]>([]);

  useEffect(() => {
    if (!isStreaming) {
      setResolvedUpTo(text.length);
      prevLenRef.current = text.length;
      timersRef.current.forEach((id) => window.clearTimeout(id));
      timersRef.current = [];
    }
  }, [isStreaming, text.length]);

  useEffect(() => {
    if (!isStreaming) return;
    const prev = prevLenRef.current;
    const next = text.length;

    if (next <= prev) {
      prevLenRef.current = next;
      setResolvedUpTo(next);
      return;
    }

    const startNoise = Math.max(prev, next - maxNoiseWindow);
    setResolvedUpTo((r) => Math.max(r, startNoise));

    const timer = window.setTimeout(() => {
      setResolvedUpTo((r) => Math.max(r, next));
    }, settleMs);

    timersRef.current.push(timer);
    prevLenRef.current = next;
  }, [text, isStreaming, settleMs, maxNoiseWindow]);

  useEffect(() => {
    return () => {
      timersRef.current.forEach((id) => window.clearTimeout(id));
    };
  }, []);

  const resolved = text.slice(0, resolvedUpTo);
  const noisy = text.slice(resolvedUpTo);

  const noisyDisplay = useMemo(() => {
    if (!noisy) return '';
    return noisy
      .split('')
      .map((ch, i) => {
        if (ch === ' ' || ch === '\n' || ch === '\t') return ch;
        const seed = resolvedUpTo + i + ch.charCodeAt(0);
        if ((seed % 100) / 100 < keepRealRatio) return ch;
        return pickNoise(seed);
      })
      .join('');
  }, [noisy, resolvedUpTo, keepRealRatio]);

  if (!isStreaming || resolvedUpTo >= text.length) {
    return <div className={`crystallize-root ${className}`}>{renderFormattedLines(text)}</div>;
  }

  return (
    <div className={`crystallize-root ${className}`}>
      {resolved ? <span className="crystallize-resolved">{renderFormattedLines(resolved)}</span> : null}
      {noisy ? <span className="crystallize-noise">{noisyDisplay}</span> : null}
    </div>
  );
}
