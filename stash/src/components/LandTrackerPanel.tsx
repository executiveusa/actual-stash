import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { api, type LandParcel, type LandTitleType } from '../api';

const CHECKLIST_STEPS = [
  {
    key: 'phina',
    en: '1. PHINA / RAN Parcel & Ejido Lookup',
    es: '1. Consulta en PHINA / RAN (Estatus del ejido)',
  },
  {
    key: 'dominio_pleno',
    en: '2. Asamblea Ejidal & Dominio Pleno Confirmed',
    es: '2. Asamblea Ejidal y Dominio Pleno confirmados',
  },
  {
    key: 'derecho_tanto',
    en: '3. 30-Day Derecho del Tanto Waived (Family/Ejido)',
    es: '3. Derecho del Tanto (30 días) notificado/renunciado',
  },
  {
    key: 'water_conagua',
    en: '4. Water Plan Verified (CONAGUA REPDA / Cistern)',
    es: '4. Agua verificada (Pozo CONAGUA REPDA / Pipa)',
  },
  {
    key: 'rpp_title',
    en: '5. Clean Title Registered at RAN + RPP / ICRESON',
    es: '5. Título inscrito en RAN + Registro Público (RPP)',
  },
  {
    key: 'notario_closing',
    en: '6. Notario Público Closing (Fideicomiso / Corp / MX Title)',
    es: '6. Cierre ante Notario Público (Fideicomiso / SA / Título MX)',
  },
] as const;

function classifyTitle(titleType: LandTitleType, es: boolean) {
  switch (titleType) {
    case 'propiedad_privada':
      return {
        tier: 'safe' as const,
        badge: es ? 'Propiedad Privada (Escritura)' : 'Titled Private Property',
        summary: es
          ? 'No es ejido. Verifica libertad de gravamen ante Registro Público y cierra con Notario.'
          : 'Not ejido. Verify zero liens at Public Registry and close cleanly with a Notario Público.',
      };
    case 'ejido_dominio_pleno':
      return {
        tier: 'medium' as const,
        badge: es ? 'Ejido · Dominio Pleno Listo' : 'Ejido · Dominio Pleno Ready',
        summary: es
          ? 'El ejido aprobó conversión a propiedad privada. Exige Título de Propiedad inscrito en RAN + RPP antes de liquidar.'
          : 'Ejido approved private conversion. Require registered Título de Propiedad at RAN + RPP before final payout.',
      };
    case 'ejido_certificado':
      return {
        tier: 'high' as const,
        badge: es ? 'Ejido · Certificado Parcelario (Riesgo Alto)' : 'Ejido · Certificado Parcelario (High Risk)',
        summary: es
          ? 'Sigue siendo tierra ejidal. Un extranjero NO puede comprar directamente; requiere proceso de Dominio Pleno + Derecho del Tanto (30 días) con abogado agrario.'
          : 'Still ejido land. Foreigners cannot hold title directly; requires Dominio Pleno conversion + 30-day Derecho del Tanto via an agrarian lawyer.',
      };
    case 'ejido_uso_comun':
      return {
        tier: 'critical' as const,
        badge: es ? 'Ejido · Uso Común (NO COMPRAR)' : 'Ejido · Uso Común (DO NOT BUY)',
        summary: es
          ? 'Tierra comunal inalienable. No se puede vender a externos sin desincorporación total de Asamblea. Nunca entregues efectivo.'
          : 'Communal land — legally inalienable to outsiders without full Assembly conversion. Never hand over cash.',
      };
    default:
      return {
        tier: 'critical' as const,
        badge: es ? 'Carta de Posesión / Cesión (Crítico)' : 'Carta de Posesión / Cesión (Critical)',
        summary: es
          ? 'Sin escritura ni título ante RAN. Alto riesgo de fraude o desalojo. Rechaza o exige regularización previa.'
          : 'No deed or RAN title. High risk of double-sale or eviction. Walk away unless seller titles first.',
      };
  }
}

export function LandTrackerPanel() {
  const { i18n } = useTranslation();
  const es = i18n.language?.startsWith('es');

  const [parcels, setParcels] = useState<LandParcel[]>([]);
  const [name, setName] = useState('');
  const [location, setLocation] = useState('');
  const [areaSqm, setAreaSqm] = useState('1000');
  const [priceUsd, setPriceUsd] = useState('8500');
  const [titleType, setTitleType] = useState<LandTitleType>('ejido_certificado');
  const [distCoastKm, setDistCoastKm] = useState('12');
  const [waterSource, setWaterSource] = useState('cistern');
  const [useCase, setUseCase] = useState('farm_dome');
  const [listingUrl, setListingUrl] = useState('');
  const [notes, setNotes] = useState('');
  const [saving, setSaving] = useState(false);

  const loadParcels = async () => {
    const list = await api.getLand();
    setParcels(list);
  };

  useEffect(() => {
    void loadParcels();
  }, []);

  const previewArea = Math.max(1, Number(areaSqm) || 1);
  const previewPrice = Math.max(0, Number(priceUsd) || 0);
  const previewPerSqm = previewPrice / previewArea;
  const previewPerHa = previewPerSqm * 10000;
  const previewCoast = Math.max(0, Number(distCoastKm) || 0);
  const isRestrictedZone = previewCoast <= 50;
  const previewClass = classifyTitle(titleType, es);

  const loadRockyPointTemplate = () => {
    setName(es ? 'Ejido Las Lágrimas — Lote Domo + Granja' : 'Ejido Las Lágrimas — Farm + Dome Lot');
    setLocation('Puerto Peñasco, Sonora (Hwy 8 · Km 80)');
    setAreaSqm('1000');
    setPriceUsd('8500');
    setTitleType('ejido_dominio_pleno');
    setDistCoastKm('14');
    setWaterSource('cistern');
    setUseCase('farm_dome');
    setNotes(
      es
        ? 'Verificar estatus en PHINA/RAN + ICRESON Sonora. Off-grid solar + cisterna 10,000L + invernadero hidroponía + domo 6m.'
        : 'Verify status on PHINA/RAN + ICRESON Sonora. Off-grid solar + 10,000L cistern + shade-net hydroponic farm + 6m geodesic dome.'
    );
  };

  const handleAdd = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim() || !location.trim()) return;
    setSaving(true);
    try {
      await api.createLand({
        name: name.trim(),
        location: location.trim(),
        areaSqm: Number(areaSqm) || 1000,
        priceUsd: Number(priceUsd) || 0,
        titleType,
        distCoastKm: Number(distCoastKm) || 0,
        waterSource,
        useCase,
        listingUrl: listingUrl.trim(),
        notes: notes.trim(),
      });
      setName('');
      setLocation('');
      setListingUrl('');
      setNotes('');
      await loadParcels();
    } finally {
      setSaving(false);
    }
  };

  const toggleCheck = async (parcel: LandParcel, key: string) => {
    const nextChecklist = { ...parcel.checklist, [key]: !parcel.checklist?.[key] };
    setParcels((prev) =>
      prev.map((p) => (p.id === parcel.id ? { ...p, checklist: nextChecklist } : p))
    );
    await api.updateLand(parcel.id, { checklist: nextChecklist });
  };

  return (
    <div className="two-col-stack">
      {/* 1. Ejido & Restricted-Zone Identifier + Add Parcel */}
      <section className="glass-card">
        <div className="panel-head-row">
          <div>
            <div className="card-kicker">{es ? 'DETECTOR DE EJIDO Y ZONA RESTRINGIDA' : 'EJIDO & RESTRICTED-ZONE IDENTIFIER'}</div>
            <h2 className="panel-heading">{es ? 'Rastreador de Tierras (MX / US)' : 'Land & Ejido Tracker'}</h2>
            <p className="panel-sub">
              {es
                ? 'Identifica al instante si un terreno es Ejido, calcula $/m² y $/hectárea, y verifica cada paso legal antes de pagar.'
                : 'Instantly flag Ejido vs. Titled land, compute $/m² and $/hectare, and track legal due diligence before wiring cash.'}
            </p>
          </div>
          <button type="button" className="chip-btn" onClick={loadRockyPointTemplate}>
            {es ? '+ Plantilla Puerto Peñasco' : '+ Puerto Peñasco Template'}
          </button>
        </div>

        <form className="land-form" onSubmit={handleAdd}>
          <div className="inline-grid-form">
            <input
              type="text"
              className="note-input"
              placeholder={es ? 'Nombre del lote (ej. Las Lágrimas)' : 'Parcel name (e.g. Las Lágrimas Lot)'}
              value={name}
              onChange={(e) => setName(e.target.value)}
              required
            />
            <input
              type="text"
              className="note-input"
              placeholder={es ? 'Ubicación (ej. Puerto Peñasco, Son.)' : 'Location (e.g. Puerto Peñasco, Son.)'}
              value={location}
              onChange={(e) => setLocation(e.target.value)}
              required
            />
            <input
              type="number"
              className="note-input"
              placeholder={es ? 'Área (m²)' : 'Area (m²)'}
              value={areaSqm}
              onChange={(e) => setAreaSqm(e.target.value)}
              min="1"
            />
            <input
              type="number"
              className="note-input"
              placeholder={es ? 'Precio USD' : 'Price USD'}
              value={priceUsd}
              onChange={(e) => setPriceUsd(e.target.value)}
              min="0"
            />
          </div>

          <div className="inline-grid-form">
            <select
              className="note-input"
              value={titleType}
              onChange={(e) => setTitleType(e.target.value as LandTitleType)}
              aria-label="Title status"
            >
              <option value="propiedad_privada">
                {es ? 'Propiedad Privada (Escritura Pública)' : 'Propiedad Privada (Titled Deed)'}
              </option>
              <option value="ejido_dominio_pleno">
                {es ? 'Ejido — Dominio Pleno Aprobado' : 'Ejido — Dominio Pleno Ready'}
              </option>
              <option value="ejido_certificado">
                {es ? 'Ejido — Certificado Parcelario' : 'Ejido — Certificado Parcelario'}
              </option>
              <option value="ejido_uso_comun">
                {es ? 'Ejido — Uso Común (Comunal)' : 'Ejido — Uso Común (Communal)'}
              </option>
              <option value="posesion_irregular">
                {es ? 'Carta de Posesión / Cesión' : 'Carta de Posesión / Cesión'}
              </option>
            </select>

            <input
              type="number"
              className="note-input"
              placeholder={es ? 'Distancia al mar (km)' : 'Dist. to coast (km)'}
              value={distCoastKm}
              onChange={(e) => setDistCoastKm(e.target.value)}
              min="0"
            />

            <select
              className="note-input"
              value={waterSource}
              onChange={(e) => setWaterSource(e.target.value)}
              aria-label="Water source"
            >
              <option value="cistern">{es ? 'Cisterna / Pipa + Solar' : 'Cistern / Pipa + Solar'}</option>
              <option value="conagua_well">{es ? 'Pozo con Concesión CONAGUA' : 'CONAGUA Permitted Well'}</option>
              <option value="municipal">{es ? 'Red Municipal (OOMAPAS)' : 'Municipal Water'}</option>
              <option value="none">{es ? 'Sin Agua (Desierto Crudo)' : 'No Water (Raw Desert)'}</option>
            </select>

            <select
              className="note-input"
              value={useCase}
              onChange={(e) => setUseCase(e.target.value)}
              aria-label="Use case"
            >
              <option value="farm_dome">{es ? 'Granja + Domo Geodésico' : 'Farm + Geodesic Dome'}</option>
              <option value="airbnb_glamping">{es ? 'Airbnb / Glamping' : 'Airbnb / Glamping'}</option>
              <option value="land_hold">{es ? 'Reserva de Tierra' : 'Long-Term Land Hold'}</option>
            </select>
          </div>

          <div className="inline-grid-form">
            <input
              type="url"
              className="note-input"
              placeholder={es ? 'URL del anuncio (opcional)' : 'Listing URL (optional)'}
              value={listingUrl}
              onChange={(e) => setListingUrl(e.target.value)}
            />
            <input
              type="text"
              className="note-input"
              placeholder={es ? 'Notas (clave catastral, vendedor, agua...)' : 'Notes (parcel #, seller, water...)'}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
            />
            <button type="submit" className="gold-btn-sm" disabled={saving}>
              {saving ? '...' : es ? '+ Guardar Terreno' : '+ Track Parcel'}
            </button>
          </div>
        </form>

        {/* Live Risk & Pricing Readout */}
        <div className="land-preview-box">
          <div className="land-preview-top">
            <span className={`risk-badge ${previewClass.tier}`}>{previewClass.badge}</span>
            {isRestrictedZone && (
              <span className="risk-badge medium">
                {es
                  ? `Zona Restringida (${previewCoast} km del mar) · Fideicomiso / SA / Cónyuge MX`
                  : `Restricted Zone (${previewCoast} km coast) · Fideicomiso / MX Corp / MX Spouse`}
              </span>
            )}
            <span className="land-metric">
              ${previewPerSqm.toFixed(2)}/m² · ${Math.round(previewPerHa).toLocaleString()}/ha
            </span>
          </div>
          <p className="land-preview-desc">{previewClass.summary}</p>
        </div>
      </section>

      {/* 2. Tracked Parcels & Interactive Verification Checklists */}
      <section className="glass-card">
        <div className="card-kicker">{es ? 'TERRENOS EN EVALUACIÓN' : 'TRACKED PARCELS'}</div>
        <h2 className="panel-heading">
          {es ? `Portafolio de Tierras (${parcels.length})` : `Land Pipeline (${parcels.length})`}
        </h2>

        <div className="item-list">
          {parcels.length === 0 && (
            <div className="muted-empty">
              {es
                ? 'Aún no hay terrenos guardados. Usa "+ Plantilla Puerto Peñasco" arriba para comenzar.'
                : 'No parcels tracked yet. Tap "+ Puerto Peñasco Template" above to start evaluating.'}
            </div>
          )}

          {parcels.map((p) => {
            const cls = classifyTitle(p.titleType, es);
            const perSqm = p.priceUsd / Math.max(1, p.areaSqm);
            const checkedCount = CHECKLIST_STEPS.filter((s) => Boolean(p.checklist?.[s.key])).length;
            const pct = Math.round((checkedCount / CHECKLIST_STEPS.length) * 100);
            const restricted = p.distCoastKm <= 50;

            return (
              <div key={p.id} className="visual-row-card land-parcel-card">
                <div className="visual-row-top">
                  <div>
                    <strong>{p.name}</strong>
                    <div className="land-loc">
                      {p.location} · {p.areaSqm.toLocaleString()} m² (${perSqm.toFixed(2)}/m²)
                    </div>
                  </div>
                  <div className="row-btns">
                    <span className="land-price">${p.priceUsd.toLocaleString()}</span>
                    <button
                      type="button"
                      className="mini-btn danger"
                      onClick={async () => {
                        await api.deleteLand(p.id);
                        await loadParcels();
                      }}
                    >
                      ×
                    </button>
                  </div>
                </div>

                <div className="land-badges-row">
                  <span className={`risk-badge ${cls.tier}`}>{cls.badge}</span>
                  {restricted && (
                    <span className="risk-badge medium">
                      {es ? `Zona Restringida (${p.distCoastKm} km)` : `Restricted Zone (${p.distCoastKm} km)`}
                    </span>
                  )}
                  <span className="pill-tag">{p.waterSource}</span>
                  <span className="pill-tag">
                    {checkedCount}/{CHECKLIST_STEPS.length} {es ? 'verificado' : 'verified'}
                  </span>
                </div>

                <div className="progress-track">
                  <div className="progress-fill" style={{ width: `${pct}%` }} />
                </div>

                {p.notes && <p className="land-notes">{p.notes}</p>}

                <div className="checklist-grid">
                  {CHECKLIST_STEPS.map((step) => {
                    const checked = Boolean(p.checklist?.[step.key]);
                    return (
                      <label key={step.key} className={`check-item ${checked ? 'done' : ''}`}>
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={() => void toggleCheck(p, step.key)}
                        />
                        <span>{es ? step.es : step.en}</span>
                      </label>
                    );
                  })}
                </div>
              </div>
            );
          })}
        </div>
      </section>

      {/* 3. How to Buy Ejido Land Safely (Playbook + Official Registries) */}
      <section className="glass-card">
        <div className="card-kicker">{es ? 'GUÍA LEGAL MÉXICO' : 'MEXICO BUYING PLAYBOOK'}</div>
        <h2 className="panel-heading">
          {es ? 'Cómo Comprar Tierra Ejidal sin Perder Tu Dinero' : 'How to Buy Ejido Land Safely (6 Steps)'}
        </h2>
        <p className="panel-sub">
          {es
            ? 'Regla de oro: nunca pagues el total por una Carta de Posesión. Solo liquida cuando exista Título de Propiedad inscrito en RAN + RPP.'
            : 'Golden rule: never wire full cash on a Carta de Posesión. Only close once a Título de Propiedad is registered at both RAN + RPP.'}
        </p>

        <div className="playbook-steps">
          <div className="playbook-step">
            <strong>1. {es ? 'Verifica en PHINA / RAN' : 'Verify on PHINA / RAN'}</strong>
            <span>
              {es
                ? 'Confirma si es Uso Común (no vendible) o Parcela con Certificado Parcelario.'
                : 'Confirm whether it is Uso Común (cannot be sold) or a Parcela with a Certificado Parcelario.'}
            </span>
          </div>
          <div className="playbook-step">
            <strong>2. {es ? 'Asamblea + Dominio Pleno' : 'Asamblea + Dominio Pleno'}</strong>
            <span>
              {es
                ? 'La Asamblea Ejidal debe aprobar el Dominio Pleno para convertir la parcela en Propiedad Privada.'
                : 'The Ejido Assembly must vote Dominio Pleno to convert the parcel into private property.'}
            </span>
          </div>
          <div className="playbook-step">
            <strong>3. {es ? 'Derecho del Tanto (30 días)' : '30-Day Derecho del Tanto'}</strong>
            <span>
              {es
                ? 'Familiares y ejidatarios tienen 30 días por ley para igualar la oferta. Saltarlo anula la venta.'
                : 'Family & fellow ejidatarios have 30 days by law to match the price. Skipping this voids the sale.'}
            </span>
          </div>
          <div className="playbook-step">
            <strong>4. {es ? 'Título en RAN + RPP / ICRESON' : 'Register at RAN + State RPP'}</strong>
            <span>
              {es
                ? 'El ejidatario tramita el Título de Propiedad ante RAN y se inscribe en el Registro Público estatal (ICRESON en Sonora).'
                : 'Seller obtains Título de Propiedad from RAN and registers it at the State Public Registry (ICRESON in Sonora).'}
            </span>
          </div>
          <div className="playbook-step">
            <strong>5. {es ? 'Zona Restringida (<50 km mar)' : 'Restricted Zone (<50 km coast)'}</strong>
            <span>
              {es
                ? 'Extranjeros compran vía Fideicomiso (residencial) o Sociedad Mexicana (Airbnb/granja). Un cónyuge mexicano puede escriturar directo.'
                : 'Foreigners buy via Fideicomiso (residential) or Mexican Corp (Airbnb/farm). A Mexican citizen spouse can hold direct deed.'}
            </span>
          </div>
          <div className="playbook-step">
            <strong>6. {es ? 'Agua (CONAGUA) + Notario Público' : 'Water (CONAGUA) + Notario Closing'}</strong>
            <span>
              {es
                ? 'Revisa concesiones de pozo en REPDA antes de planear cultivo, y firma escritura final únicamente ante Notario Público.'
                : 'Check well concessions on CONAGUA REPDA before farming plans, and sign final deed only before a Notario Público.'}
            </span>
          </div>
        </div>

        <div className="chip-row" style={{ marginTop: 14, marginBottom: 0 }}>
          <a
            className="chip-btn"
            href="https://phina.ran.gob.mx/"
            target="_blank"
            rel="noopener noreferrer"
          >
            PHINA / RAN (Ejido Lookup) ↗
          </a>
          <a
            className="chip-btn"
            href="https://app.conagua.gob.mx/consultarepda.aspx"
            target="_blank"
            rel="noopener noreferrer"
          >
            CONAGUA REPDA (Water Wells) ↗
          </a>
          <a
            className="chip-btn"
            href="https://icreson.sonora.gob.mx/"
            target="_blank"
            rel="noopener noreferrer"
          >
            ICRESON Sonora (Title Registry) ↗
          </a>
        </div>
      </section>
    </div>
  );
}
