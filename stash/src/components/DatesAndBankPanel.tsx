import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { api, type FamilyLoan, type Occasion } from '../api';

interface DatesAndBankPanelProps {
  savingBalance: number;
  onBalanceChanged: () => void;
}

function weeksUntil(dateStr: string): number {
  const diff = new Date(dateStr).getTime() - Date.now();
  return Math.max(1, Math.ceil(diff / (7 * 24 * 60 * 60 * 1000)));
}

export function DatesAndBankPanel({ savingBalance, onBalanceChanged }: DatesAndBankPanelProps) {
  const { i18n } = useTranslation();
  const es = i18n.language?.startsWith('es');

  const [occasions, setOccasions] = useState<Occasion[]>([]);
  const [loans, setLoans] = useState<FamilyLoan[]>([]);

  // New occasion form
  const [occTitle, setOccTitle] = useState('');
  const [occDate, setOccDate] = useState('');
  const [occTarget, setOccTarget] = useState('300');
  const [occKind, setOccKind] = useState<Occasion['kind']>('birthday');

  // New Nelson Nash self-loan form
  const [loanTitle, setLoanTitle] = useState('');
  const [loanPrincipal, setLoanPrincipal] = useState('500');
  const [loanRate, setLoanRate] = useState('5');
  const [loanCashflow, setLoanCashflow] = useState('180');
  const [loanError, setLoanError] = useState('');

  // Recapture & UDI Yield Simulator (Car / Land / Equipment)
  const [simAmount, setSimAmount] = useState('13500');
  const [simMonths, setSimMonths] = useState('36');
  const [simBankApr, setSimBankApr] = useState('11');
  const [simUdiYield, setSimUdiYield] = useState('8.5');

  const loadAll = async () => {
    const [o, l] = await Promise.all([api.getOccasions(), api.getLoans()]);
    setOccasions(o);
    setLoans(l);
  };

  useEffect(() => {
    void loadAll();
  }, []);

  const addOccasion = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!occTitle.trim() || !occDate) return;
    await api.createOccasion({
      title: occTitle.trim(),
      eventDate: occDate,
      targetAmount: Number(occTarget) || 0,
      envelopeId: occKind === 'bill' ? 'bills' : 'pleasure',
      kind: occKind,
    });
    setOccTitle('');
    setOccDate('');
    await loadAll();
  };

  const addLoan = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoanError('');
    if (!loanTitle.trim()) return;
    try {
      await api.createLoan({
        title: loanTitle.trim(),
        principal: Number(loanPrincipal),
        selfInterestPct: Number(loanRate) || 5,
        monthlyCashflowEst: Number(loanCashflow) || 0,
      });
      setLoanTitle('');
      await loadAll();
      onBalanceChanged();
    } catch (err: any) {
      setLoanError(err.message || 'Could not issue self-loan');
    }
  };

  return (
    <div className="two-col-stack">
      {/* Birthdays & Programmed Envelope Reminders */}
      <section className="glass-card">
        <div className="card-kicker">{es ? 'SOBRES PROGRAMADOS' : 'PROGRAMMED ENVELOPES'}</div>
        <h2 className="panel-heading">{es ? '🎂 Cumpleaños y Fechas' : '🎂 Birthdays & Reminders'}</h2>
        <p className="panel-sub">
          {es
            ? 'Programa cada fecha importante y Stash calcula exactamente cuánto apartar por semana.'
            : 'Program birthdays, anniversaries, or upcoming bills — Stash calculates the exact weekly stuff.'}
        </p>

        <form className="inline-grid-form" onSubmit={addOccasion}>
          <input
            type="text"
            className="note-input"
            placeholder={es ? 'Ej. Cena de aniversario' : 'e.g. Anniversary dinner'}
            value={occTitle}
            onChange={(e) => setOccTitle(e.target.value)}
            required
          />
          <input
            type="date"
            className="note-input"
            value={occDate}
            onChange={(e) => setOccDate(e.target.value)}
            required
          />
          <input
            type="number"
            className="note-input"
            placeholder="Meta $"
            value={occTarget}
            onChange={(e) => setOccTarget(e.target.value)}
            min="0"
          />
          <select
            className="note-input"
            value={occKind}
            onChange={(e) => setOccKind(e.target.value as Occasion['kind'])}
          >
            <option value="birthday">{es ? '🎂 Cumpleaños' : '🎂 Birthday'}</option>
            <option value="anniversary">{es ? '💛 Aniversario' : '💛 Anniversary'}</option>
            <option value="bill">{es ? '📄 Recibo / Pago' : '📄 Upcoming Bill'}</option>
            <option value="goal">{es ? '🌴 Meta' : '🌴 Goal'}</option>
          </select>
          <button type="submit" className="gold-btn-sm">
            {es ? '+ Programar' : '+ Program'}
          </button>
        </form>

        <div className="item-list">
          {occasions.length === 0 && (
            <div className="muted-empty">{es ? 'Aún no hay fechas programadas.' : 'No dates programmed yet.'}</div>
          )}
          {occasions.map((o) => {
            const wks = weeksUntil(o.eventDate);
            const remaining = Math.max(0, o.targetAmount - o.savedAmount);
            const perWeek = Math.ceil(remaining / wks);
            const pct = o.targetAmount > 0 ? Math.min(100, Math.round((o.savedAmount / o.targetAmount) * 100)) : 100;
            return (
              <div key={o.id} className="visual-row-card">
                <div className="visual-row-top">
                  <strong>{o.title}</strong>
                  <span className="pill-tag">{o.eventDate} · {wks}w</span>
                </div>
                <div className="progress-track">
                  <div className="progress-fill gold" style={{ width: `${pct}%` }} />
                </div>
                <div className="visual-row-foot">
                  <span>
                    ${o.savedAmount.toLocaleString()} / ${o.targetAmount.toLocaleString()}
                    {remaining > 0 ? ` · ${es ? 'Aparta' : 'Stuff'} $${perWeek}/${es ? 'sem' : 'wk'}` : ' · ✅'}
                  </span>
                  <div className="row-btns">
                    <button
                      type="button"
                      className="mini-btn"
                      onClick={async () => {
                        await api.fundOccasion(o.id, Math.max(25, perWeek));
                        await loadAll();
                      }}
                    >
                      +${Math.max(25, perWeek)}
                    </button>
                    <button
                      type="button"
                      className="mini-btn danger"
                      onClick={async () => {
                        await api.deleteOccasion(o.id);
                        await loadAll();
                      }}
                    >
                      ×
                    </button>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </section>

      {/* Nelson Nash Family Bank (Self-Loans for Cash-Flowing Assets) */}
      <section className="glass-card">
        <div className="card-kicker">{es ? 'MÉTODO NELSON NASH' : 'NELSON NASH METHOD'}</div>
        <h2 className="panel-heading">{es ? '🏛️ Banco Familiar (Auto-Préstamos)' : '🏛️ Family Bank (Self-Loans)'}</h2>
        <p className="panel-sub">
          {es
            ? `Préstale a tus propios proyectos desde Ahorro ($${savingBalance.toLocaleString()} disp.) y págate de vuelta con interés propio.`
            : `Borrow from your Saving pool ($${savingBalance.toLocaleString()} avail.) to buy cash-flowing machines & pay yourself back with interest.`}
        </p>

        <form className="inline-grid-form" onSubmit={addLoan}>
          <input
            type="text"
            className="note-input"
            placeholder={es ? 'Ej. Impresora 3D PV' : 'e.g. PV Laser / 3D Printer'}
            value={loanTitle}
            onChange={(e) => setLoanTitle(e.target.value)}
            required
          />
          <input
            type="number"
            className="note-input"
            placeholder={es ? 'Monto $' : 'Principal $'}
            value={loanPrincipal}
            onChange={(e) => setLoanPrincipal(e.target.value)}
            min="1"
          />
          <input
            type="number"
            className="note-input"
            placeholder={es ? 'Interés %' : 'Self-Int %'}
            value={loanRate}
            onChange={(e) => setLoanRate(e.target.value)}
            min="0"
          />
          <input
            type="number"
            className="note-input"
            placeholder={es ? 'Flujo $/mes' : 'Est $/mo'}
            value={loanCashflow}
            onChange={(e) => setLoanCashflow(e.target.value)}
            min="0"
          />
          <button type="submit" className="gold-btn-sm">
            {es ? 'Prestarme' : 'Self-Loan'}
          </button>
        </form>
        {loanError && <p className="error-text">{loanError}</p>}

        <div className="item-list">
          {loans.length === 0 && (
            <div className="muted-empty">
              {es ? 'Sin auto-préstamos activos aún.' : 'No active Family Bank self-loans yet.'}
            </div>
          )}
          {loans.map((l) => {
            const totalDue = Math.round(l.principal * (1 + l.selfInterestPct / 100));
            const pct = Math.min(100, Math.round((l.repaid / Math.max(1, totalDue)) * 100));
            const paybackMo = l.monthlyCashflowEst > 0 ? (totalDue / l.monthlyCashflowEst).toFixed(1) : '—';
            return (
              <div key={l.id} className="visual-row-card">
                <div className="visual-row-top">
                  <strong>{l.title}</strong>
                  <span className="pill-tag">
                    {l.status === 'repaid' ? '✅ Paid' : `${paybackMo} mo ROI`}
                  </span>
                </div>
                <div className="progress-track">
                  <div className="progress-fill blue" style={{ width: `${pct}%` }} />
                </div>
                <div className="visual-row-foot">
                  <span>
                    ${l.repaid.toLocaleString()} / ${totalDue.toLocaleString()} ({l.selfInterestPct}% {es ? 'interés propio' : 'self-int'})
                  </span>
                  {l.status === 'active' && (
                    <button
                      type="button"
                      className="mini-btn"
                      onClick={async () => {
                        const chunk = Math.min(totalDue - l.repaid, Math.max(50, Math.round(l.monthlyCashflowEst || 100)));
                        await api.repayLoan(l.id, chunk);
                        await loadAll();
                        onBalanceChanged();
                      }}
                    >
                      {es ? 'Pagarme' : 'Pay Back'} +${Math.max(50, Math.round(l.monthlyCashflowEst || 100))}
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </section>

      {/* Recapture & UDI Yield Simulator */}
      {(() => {
        const P = Math.max(100, Number(simAmount) || 13500);
        const n = Math.max(6, Math.min(120, Number(simMonths) || 36));
        const years = n / 12;
        const rBank = Math.max(0, Number(simBankApr) || 11) / 100 / 12;
        const rUdi = Math.max(0, Number(simUdiYield) || 8.5) / 100;

        // Option A: Pay Cash & Forget (lost 5-year compounding on that cash at UDI/HYSA rate)
        const lostCompounding = Math.round(P * (Math.pow(1 + rUdi, Math.max(5, years)) - 1));

        // Option B: Bank Loan (monthly payment & total interest paid to bank)
        const bankMonthly =
          rBank > 0
            ? (P * rBank * Math.pow(1 + rBank, n)) / (Math.pow(1 + rBank, n) - 1)
            : P / n;
        const bankInterestPaid = Math.round(bankMonthly * n - P);

        // Option C: Stash Family Bank + UDI Vault (collateral earns UDI yield while you pay yourself back)
        const selfMonthly = Math.round(bankMonthly);
        const vaultAtEnd = Math.round(P * Math.pow(1 + rUdi, years));
        const netAdvantage = bankInterestPaid + Math.round(vaultAtEnd - P);

        return (
          <section className="glass-card">
            <div className="card-kicker">
              {es ? 'SIMULADOR DE RECAPTURA + UDIS' : 'RECAPTURE & UDI YIELD SIMULATOR'}
            </div>
            <h2 className="panel-heading">
              {es
                ? 'Efectivo vs. Banco vs. Bóveda Familiar (UDIs)'
                : 'Cash vs. Bank Loan vs. Family Bank + UDI Vault'}
            </h2>
            <p className="panel-sub">
              {es
                ? 'Compara comprar un auto, equipo o terreno en efectivo sin reponerlo vs. financiarte desde tu bóveda en UDIBONOS / HYSA y pagarte de vuelta.'
                : 'Compare paying cash & killing compounding vs. bank interest vs. paying yourself back into a UDI / HYSA vault.'}
            </p>

            <div className="inline-grid-form">
              <label className="sim-field">
                <span>{es ? 'Compra ($ USD)' : 'Purchase ($ USD)'}</span>
                <input
                  type="number"
                  className="note-input"
                  value={simAmount}
                  onChange={(e) => setSimAmount(e.target.value)}
                  min="100"
                />
              </label>
              <label className="sim-field">
                <span>{es ? 'Plazo (meses)' : 'Term (months)'}</span>
                <input
                  type="number"
                  className="note-input"
                  value={simMonths}
                  onChange={(e) => setSimMonths(e.target.value)}
                  min="6"
                  max="120"
                />
              </label>
              <label className="sim-field">
                <span>{es ? 'Tasa Banco (%)' : 'Bank APR (%)'}</span>
                <input
                  type="number"
                  className="note-input"
                  value={simBankApr}
                  onChange={(e) => setSimBankApr(e.target.value)}
                  step="0.5"
                />
              </label>
              <label className="sim-field">
                <span>{es ? 'Rendimiento UDI/Vault (%)' : 'UDI / Vault Yield (%)'}</span>
                <input
                  type="number"
                  className="note-input"
                  value={simUdiYield}
                  onChange={(e) => setSimUdiYield(e.target.value)}
                  step="0.5"
                />
              </label>
            </div>

            <div className="sim-grid">
              <div className="sim-card">
                <div className="sim-label">{es ? '1. Efectivo sin Reponer' : '1. Pay Cash & Forget'}</div>
                <div className="sim-val negative">-${lostCompounding.toLocaleString()}</div>
                <div className="sim-desc">
                  {es
                    ? 'Interés compuesto perdido en 5 años por vaciar el sobre.'
                    : 'Lost 5-yr compounding from draining your envelope permanently.'}
                </div>
              </div>

              <div className="sim-card">
                <div className="sim-label">{es ? '2. Préstamo Bancario' : '2. Bank Loan'}</div>
                <div className="sim-val negative">-${bankInterestPaid.toLocaleString()}</div>
                <div className="sim-desc">
                  {es
                    ? `Pagas $${Math.round(bankMonthly).toLocaleString()}/mes — el banco se queda el interés.`
                    : `$${Math.round(bankMonthly).toLocaleString()}/mo — bank keeps the interest forever.`}
                </div>
              </div>

              <div className="sim-card highlight">
                <div className="sim-label">{es ? '3. Bóveda Stash + UDI' : '3. Stash Vault + UDI'}</div>
                <div className="sim-val positive">+${netAdvantage.toLocaleString()}</div>
                <div className="sim-desc">
                  {es
                    ? `Te pagas $${selfMonthly.toLocaleString()}/mes → Bóveda crece a $${vaultAtEnd.toLocaleString()}.`
                    : `Pay yourself $${selfMonthly.toLocaleString()}/mo → Vault compounds to $${vaultAtEnd.toLocaleString()}.`}
                </div>
              </div>
            </div>
          </section>
        );
      })()}
    </div>
  );
}
