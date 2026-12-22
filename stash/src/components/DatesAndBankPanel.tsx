import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { api, type FamilyLoan, type Occasion, type UdiLiveData } from '../api';

interface DatesAndBankPanelProps {
  savingBalance: number;
  totalBalance: number;
  onBalanceChanged: () => void;
}

function weeksUntil(dateStr: string): number {
  const diff = new Date(dateStr).getTime() - Date.now();
  return Math.max(1, Math.ceil(diff / (7 * 24 * 60 * 60 * 1000)));
}

export function DatesAndBankPanel({ savingBalance, totalBalance, onBalanceChanged }: DatesAndBankPanelProps) {
  const { i18n } = useTranslation();
  const es = i18n.language?.startsWith('es');

  const [occasions, setOccasions] = useState<Occasion[]>([]);
  const [loans, setLoans] = useState<FamilyLoan[]>([]);

  // Live official DOF / Banxico UDI + USD/MXN FIX data (zero fake numbers)
  const [udiData, setUdiData] = useState<UdiLiveData | null>(null);
  const [udiLoading, setUdiLoading] = useState(true);
  const [udiError, setUdiError] = useState('');

  // New occasion form
  const [occTitle, setOccTitle] = useState('');
  const [occDate, setOccDate] = useState('');
  const [occTarget, setOccTarget] = useState('');
  const [occKind, setOccKind] = useState<Occasion['kind']>('birthday');

  // New Nelson Nash self-loan form
  const [loanTitle, setLoanTitle] = useState('');
  const [loanPrincipal, setLoanPrincipal] = useState('');
  const [loanRate, setLoanRate] = useState('5');
  const [loanCashflow, setLoanCashflow] = useState('');
  const [loanError, setLoanError] = useState('');

  // Live UDI Vault & Recapture Calculator (seeded from real Saving balance, zero hardcoded fakes)
  const [simAmount, setSimAmount] = useState(() =>
    String(Math.round(savingBalance > 0 ? savingBalance : totalBalance))
  );
  const [simMonths, setSimMonths] = useState('36');
  const [simBankApr, setSimBankApr] = useState('');
  const [simRealSpread, setSimRealSpread] = useState('0');

  const loadUdi = async (refresh = false) => {
    setUdiLoading(true);
    setUdiError('');
    try {
      const live = await api.getLiveUdi(refresh);
      setUdiData(live);
    } catch (err: any) {
      setUdiError(
        err?.message ||
          (es
            ? 'No se pudo conectar al feed oficial DOF / Banxico.'
            : 'Could not reach official DOF / Banxico UDI feed.')
      );
    } finally {
      setUdiLoading(false);
    }
  };

  const loadAll = async () => {
    const [o, l] = await Promise.all([api.getOccasions(), api.getLoans()]);
    setOccasions(o);
    setLoans(l);
  };

  useEffect(() => {
    void loadAll();
    void loadUdi(false);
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

      {/* Live Official DOF / Banxico UDI Tracker & Recapture Calculator */}
      {(() => {
        const P = Math.max(0, Number(simAmount) || 0);
        const n = Math.max(1, Math.min(120, Number(simMonths) || 36));
        const years = n / 12;
        const bankAprNum = simBankApr.trim() === '' ? null : Math.max(0, Number(simBankApr));
        const realSpreadNum = Math.max(0, Number(simRealSpread) || 0);
        const liveUdiPct = udiData?.udiTrailing12mPct ?? null;
        const effectiveAnnualPct = liveUdiPct !== null ? liveUdiPct + realSpreadNum : null;
        const rEffective = effectiveAnnualPct !== null ? effectiveAnnualPct / 100 : null;

        const totalMxn = udiData ? totalBalance * udiData.usdMxn : null;
        const totalUdis = udiData && totalMxn !== null ? totalMxn / udiData.udiMxn : null;
        const savingUdis = udiData ? (savingBalance * udiData.usdMxn) / udiData.udiMxn : null;
        const purchaseUdis = udiData && P > 0 ? (P * udiData.usdMxn) / udiData.udiMxn : null;

        const bankMonthly =
          bankAprNum !== null && P > 0
            ? bankAprNum > 0
              ? (P * (bankAprNum / 100 / 12) * Math.pow(1 + bankAprNum / 100 / 12, n)) /
                (Math.pow(1 + bankAprNum / 100 / 12, n) - 1)
              : P / n
            : null;
        const bankInterestPaid = bankMonthly !== null ? Math.round(bankMonthly * n - P) : null;

        const vaultAtEnd =
          rEffective !== null && P > 0 ? Math.round(P * Math.pow(1 + rEffective, years)) : null;
        const udiGain = vaultAtEnd !== null ? Math.round(vaultAtEnd - P) : null;
        const projectedUdiPrice =
          udiData && liveUdiPct !== null
            ? udiData.udiMxn * Math.pow(1 + liveUdiPct / 100, years)
            : null;

        return (
          <section className="glass-card udi-live-section">
            <div className="udi-head-row">
              <div>
                <div className="card-kicker">
                  {es ? 'UDIS EN VIVO · DOF / BANXICO' : 'LIVE OFFICIAL UDIS · DOF / BANXICO'}
                </div>
                <h2 className="panel-heading">
                  {es ? 'Valor Real en UDIs y Calculadora' : 'Live UDI Value & Real Recapture'}
                </h2>
              </div>
              <button
                type="button"
                className="sort-pill"
                onClick={() => void loadUdi(true)}
                disabled={udiLoading}
              >
                {udiLoading ? '...' : es ? '↻ Actualizar' : '↻ Refresh'}
              </button>
            </div>

            {udiError && (
              <div className="udi-error-box">
                <span>{udiError}</span>
                <button type="button" className="mini-btn" onClick={() => void loadUdi(true)}>
                  {es ? 'Reintentar' : 'Retry'}
                </button>
              </div>
            )}

            {udiData && (
              <>
                <div className="udi-ticker-grid">
                  <div className="udi-stat">
                    <span className="udi-stat-label">{es ? '1 UDI Hoy (DOF)' : '1 UDI Today (DOF)'}</span>
                    <strong className="udi-stat-val">${udiData.udiMxn.toFixed(6)} MXN</strong>
                    <span className="udi-stat-sub">{udiData.udiDate}</span>
                  </div>
                  <div className="udi-stat">
                    <span className="udi-stat-label">{es ? 'Inflación UDI 12m' : '12m Real UDI Growth'}</span>
                    <strong className="udi-stat-val positive">
                      {udiData.udiTrailing12mPct !== null ? `+${udiData.udiTrailing12mPct.toFixed(2)}%` : '—'}
                    </strong>
                    <span className="udi-stat-sub">
                      {udiData.udiYearAgoMxn !== null
                        ? `${udiData.udiYearAgoDate}: $${udiData.udiYearAgoMxn.toFixed(4)}`
                        : '—'}
                    </span>
                  </div>
                  <div className="udi-stat">
                    <span className="udi-stat-label">{es ? 'Dólar FIX (DOF)' : 'USD/MXN FIX (DOF)'}</span>
                    <strong className="udi-stat-val">${udiData.usdMxn.toFixed(4)} MXN</strong>
                    <span className="udi-stat-sub">{udiData.usdMxnDate}</span>
                  </div>
                  <div className="udi-stat highlight">
                    <span className="udi-stat-label">{es ? 'Tu Stash Real en UDIs' : 'Your Real Stash in UDIs'}</span>
                    <strong className="udi-stat-val">
                      {totalUdis !== null ? `${Math.round(totalUdis).toLocaleString()} UDIs` : '—'}
                    </strong>
                    <span className="udi-stat-sub">
                      {savingUdis !== null
                        ? `${es ? 'Sobre Ahorro' : 'Saving envelope'}: ${Math.round(savingUdis).toLocaleString()} UDIs`
                        : '—'}
                    </span>
                  </div>
                </div>
                <div className="udi-source-line">
                  {es ? 'Fuente oficial:' : 'Official source:'} {udiData.source}
                </div>
              </>
            )}

            <div className="inline-grid-form" style={{ marginTop: 14 }}>
              <label className="sim-field">
                <span>{es ? 'Monto real ($ USD)' : 'Real Amount ($ USD)'}</span>
                <input
                  type="number"
                  className="note-input"
                  value={simAmount}
                  onChange={(e) => setSimAmount(e.target.value)}
                  min="0"
                />
              </label>
              <label className="sim-field">
                <span>{es ? 'Plazo (meses)' : 'Term (months)'}</span>
                <input
                  type="number"
                  className="note-input"
                  value={simMonths}
                  onChange={(e) => setSimMonths(e.target.value)}
                  min="1"
                  max="120"
                />
              </label>
              <label className="sim-field">
                <span>{es ? 'Tasa real UDIBONO (%)' : 'UDIBONO Real Spread (%)'}</span>
                <input
                  type="number"
                  className="note-input"
                  value={simRealSpread}
                  onChange={(e) => setSimRealSpread(e.target.value)}
                  step="0.25"
                  min="0"
                  placeholder="0"
                />
              </label>
              <label className="sim-field">
                <span>{es ? 'Cotización Banco (% APR)' : 'Real Bank Quote (% APR)'}</span>
                <input
                  type="number"
                  className="note-input"
                  value={simBankApr}
                  onChange={(e) => setSimBankApr(e.target.value)}
                  step="0.25"
                  min="0"
                  placeholder={es ? 'Ingresa tasa real' : 'Enter real APR'}
                />
              </label>
            </div>

            <div className="sim-grid">
              <div className="sim-card">
                <div className="sim-label">{es ? 'Equivalente Hoy en UDIs' : 'Today in Live UDIs'}</div>
                <div className="sim-val">
                  {purchaseUdis !== null ? `${Math.round(purchaseUdis).toLocaleString()} UDIs` : '—'}
                </div>
                <div className="sim-desc">
                  {udiData && P > 0
                    ? `$${Math.round(P * udiData.usdMxn).toLocaleString()} MXN @ $${udiData.usdMxn.toFixed(2)}`
                    : es ? 'Ingresa un monto real arriba.' : 'Enter a real amount above.'}
                </div>
              </div>

              <div className="sim-card">
                <div className="sim-label">{es ? 'Interés Bancario Real' : 'Bank Loan Interest'}</div>
                <div className={`sim-val ${bankInterestPaid !== null ? 'negative' : ''}`}>
                  {bankInterestPaid !== null ? `−$${bankInterestPaid.toLocaleString()}` : '—'}
                </div>
                <div className="sim-desc">
                  {bankMonthly !== null
                    ? es
                      ? `$${Math.round(bankMonthly).toLocaleString()}/mes por ${n} meses (${bankAprNum}% APR).`
                      : `$${Math.round(bankMonthly).toLocaleString()}/mo for ${n} months (${bankAprNum}% APR).`
                    : es
                      ? 'Ingresa la tasa real de tu banco para comparar (sin suposiciones).'
                      : 'Enter your real bank APR quote to compare (no guessed rates).'}
                </div>
              </div>

              <div className="sim-card highlight">
                <div className="sim-label">
                  {es ? 'Proyección UDI (Tasa Real 12m)' : 'UDI Projection (Live 12m Rate)'}
                </div>
                <div className="sim-val positive">
                  {vaultAtEnd !== null ? `$${vaultAtEnd.toLocaleString()}` : '—'}
                </div>
                <div className="sim-desc">
                  {udiGain !== null && effectiveAnnualPct !== null && projectedUdiPrice !== null
                    ? es
                      ? `+$${udiGain.toLocaleString()} al ${effectiveAnnualPct.toFixed(2)}%/año (${liveUdiPct?.toFixed(2)}% UDI + ${realSpreadNum}% real). UDI est.: $${projectedUdiPrice.toFixed(2)} MXN.`
                      : `+$${udiGain.toLocaleString()} at ${effectiveAnnualPct.toFixed(2)}%/yr (${liveUdiPct?.toFixed(2)}% live UDI + ${realSpreadNum}% spread). Est. UDI: $${projectedUdiPrice.toFixed(2)} MXN.`
                    : es
                      ? 'Esperando valor oficial de UDI del DOF...'
                      : 'Waiting for live DOF UDI rate...'}
                </div>
              </div>
            </div>
          </section>
        );
      })()}
    </div>
  );
}
