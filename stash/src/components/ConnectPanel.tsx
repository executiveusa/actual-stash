import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { api, type ComposioStatus, type StatementAudit } from '../api';

export function ConnectPanel() {
  const { i18n } = useTranslation();
  const es = i18n.language?.startsWith('es');

  const [inviteName, setInviteName] = useState('');
  const [inviteUrl, setInviteUrl] = useState('');
  const [copied, setCopied] = useState(false);

  const [composio, setComposio] = useState<ComposioStatus | null>(null);
  const [connectMsg, setConnectMsg] = useState('');

  const [statementText, setStatementText] = useState('');
  const [bankHint, setBankHint] = useState('auto');
  const [fileName, setFileName] = useState('');
  const [audit, setAudit] = useState<StatementAudit | null>(null);

  useEffect(() => {
    api.getComposioStatus().then(setComposio).catch(() => {});
  }, []);

  const generateInvite = async () => {
    const res = await api.createInvite(inviteName.trim() || 'Partner');
    const url = `${window.location.origin}/?invite=${res.code}`;
    setInviteUrl(url);
    setCopied(false);
  };

  const copyInvite = () => {
    if (!inviteUrl) return;
    void navigator.clipboard?.writeText(inviteUrl);
    setCopied(true);
  };

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setFileName(file.name);
    const text = await file.text();
    setStatementText(text.slice(0, 45000));
    const res = await api.analyzeStatement(text.slice(0, 45000), bankHint);
    setAudit(res);
  };

  const runAudit = async () => {
    if (!statementText.trim()) return;
    const res = await api.analyzeStatement(statementText, bankHint);
    setAudit(res);
  };

  return (
    <div className="two-col-stack">
      {/* Bank Statement Upload + Spending Leak Scanner */}
      <section className="glass-card">
        <div className="card-kicker">{es ? 'AUDITORÍA DE ESTADOS DE CUENTA' : 'BANK STATEMENT AUDIT'}</div>
        <h2 className="panel-heading">{es ? 'Subir estado de cuenta (CSV / TXT)' : 'Upload bank statement (CSV / TXT)'}</h2>
        <p className="panel-sub">
          {es
            ? 'Sube un CSV o pega movimientos de tu banco (EE.UU. o México) para detectar fugas en comida, suscripciones y ahorro inmediato.'
            : 'Drop a bank CSV export or paste transactions (US or Mexico) to spot food/subscription leaks and recoverable savings.'}
        </p>

        <div className="onboard-custom" style={{ marginBottom: 10 }}>
          <select
            className="note-input"
            value={bankHint}
            onChange={(e) => setBankHint(e.target.value)}
            aria-label="Select bank"
          >
            <option value="auto">{es ? 'Auto-detectar banco (MXN / USD)' : 'Auto-detect bank (USD / MXN)'}</option>
            <option value="Cash App (USD)">Cash App (USD · CSV)</option>
            <option value="Chime (USD)">Chime (USD · CSV / PDF)</option>
            <option value="Kapital Bank (MXN)">Kapital Bank (MXN)</option>
            <option value="BBVA México (MXN)">BBVA México (MXN)</option>
            <option value="Santander México (MXN)">Santander México (MXN)</option>
          </select>
        </div>

        <label className="upload-dropzone">
          <input type="file" accept=".csv,.txt,.ofx" onChange={handleFileUpload} hidden />
          <span>
            {fileName
              ? `${es ? 'Archivo cargado:' : 'Loaded:'} ${fileName}`
              : es
              ? 'Seleccionar archivo .csv / .txt de tu banco'
              : 'Choose .csv / .txt statement file from your bank'}
          </span>
        </label>

        <textarea
          className="note-input statement-box"
          rows={4}
          value={statementText}
          onChange={(e) => setStatementText(e.target.value)}
          placeholder={
            es
              ? 'O pega líneas aquí (ej. Uber Eats $42, Netflix $18, Costco $165)...'
              : 'Or paste lines here (e.g. Uber Eats $42, Netflix $18, Costco $165)...'
          }
        />
        <button type="button" className="gold-btn-sm" onClick={() => void runAudit()}>
          {es ? 'Analizar fugas' : 'Scan for spending leaks'}
        </button>

        {audit && (
          <div className="audit-grid">
            <div className="audit-stat"><span>Food &amp; Delivery</span><strong>{audit.currency === 'MXN' ? 'MX$' : '$'}{audit.breakdown.food}</strong></div>
            <div className="audit-stat"><span>Subscriptions</span><strong>{audit.currency === 'MXN' ? 'MX$' : '$'}{audit.breakdown.subscriptions}</strong></div>
            <div className="audit-stat"><span>Transport</span><strong>{audit.currency === 'MXN' ? 'MX$' : '$'}{audit.breakdown.transport}</strong></div>
            <div className="audit-stat"><span>Bills / Other</span><strong>{audit.currency === 'MXN' ? 'MX$' : '$'}{((audit.breakdown.bills || 0) + audit.breakdown.other).toFixed(0)}</strong></div>
            <p className="audit-tip">
              {audit.detectedBank ? `${audit.detectedBank} · ` : ''}{audit.quickWin}
            </p>
          </div>
        )}
      </section>

      {/* Google OAuth + Composio Read-Only Connectors */}
      <section className="glass-card">
        <div className="card-kicker">GOOGLE AUTH &amp; COMPOSIO · READ-ONLY</div>
        <h2 className="panel-heading">{es ? 'Conectar Gmail, Drive y Hojas' : 'Connect Gmail, Drive & Sheets'}</h2>
        <p className="panel-sub">
          {es
            ? 'Usa Composio con Google OAuth para leer automáticamente estados de cuenta recibidos por correo o guardados en Drive.'
            : 'Use Composio + Google OAuth to automatically scan emailed bank statements or a dedicated Drive statement folder.'}
        </p>
        <div className="chip-row">
          {(composio?.availableApps || []).map((app) => (
            <button
              key={app.slug}
              type="button"
              className="chip-btn"
              onClick={async () => {
                const res = await api.connectComposio(app.slug);
                setConnectMsg(res.message);
                const st = await api.getComposioStatus();
                setComposio(st);
              }}
            >
              Connect {app.label}
            </button>
          ))}
        </div>
        {connectMsg && <p className="panel-sub">{connectMsg}</p>}
      </section>

      {/* Partner Invite (Never auto-sent) */}
      <section className="glass-card">
        <div className="card-kicker">{es ? 'INVITAR A TU PAREJA' : 'PARTNER INVITE'}</div>
        <h2 className="panel-heading">{es ? 'Enlace privado de invitación' : 'Private partner invite link'}</h2>
        <p className="panel-sub">
          {es
            ? 'Genera un enlace único para entregarlo personalmente. Sus notas privadas nunca se cruzan con las tuyas.'
            : 'Generate a one-time link to hand over personally. Private AI contexts stay strictly isolated per partner.'}
        </p>
        <div className="onboard-custom">
          <input
            type="text"
            className="note-input"
            value={inviteName}
            onChange={(e) => setInviteName(e.target.value)}
            placeholder={es ? 'Nombre (opcional)' : 'Partner name (optional)'}
          />
          <button type="button" className="gold-btn-sm" onClick={() => void generateInvite()}>
            {es ? 'Crear enlace' : 'Create link'}
          </button>
        </div>
        {inviteUrl && (
          <div className="invite-box">
            <code>{inviteUrl}</code>
            <button type="button" className="mini-btn" onClick={copyInvite}>
              {copied ? 'Copied' : es ? 'Copiar' : 'Copy'}
            </button>
          </div>
        )}
      </section>

      {/* Agent Plugin Endpoints */}
      <section className="glass-card">
        <div className="card-kicker">{es ? 'PLUGIN PARA AGENTES' : 'AGENT PLUGIN MANIFEST'}</div>
        <h2 className="panel-heading">ChatGPT Actions / Claude Code MCP</h2>
        <div className="plugin-links">
          <code>/.well-known/ai-plugin.json</code>
          <code>/api/openapi.json</code>
          <code>/api/mcp</code>
        </div>
      </section>
    </div>
  );
}
