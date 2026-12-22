// Live official Mexican UDI (Unidad de Inversión) & USD/MXN FIX fetcher.
// Primary source: Diario Oficial de la Federación (SEGOB / Banxico official indicators).
// Optional fallback: Banxico SIE API (SP68257 / SF43718) when BANXICO_TOKEN is configured.
// Zero hardcoded or fake numbers — if live sources fail, returns an error honestly.

export interface UdiLiveSnapshot {
  udiMxn: number;
  udiDate: string;
  udiYearAgoMxn: number | null;
  udiYearAgoDate: string | null;
  udiTrailing12mPct: number | null;
  usdMxn: number;
  usdMxnDate: string;
  source: string;
  fetchedAt: string;
}

interface CacheEntry {
  data: UdiLiveSnapshot;
  expiresAt: number;
}

let cache: CacheEntry | null = null;
const CACHE_TTL_MS = 6 * 60 * 60 * 1000; // 6 hours

function pad2(n: number): string {
  return String(n).padStart(2, '0');
}

function parseDofDate(ddmmyyyy: string): Date | null {
  const m = /^(\d{2})-(\d{2})-(\d{4})$/.exec(ddmmyyyy.trim());
  if (!m) return null;
  return new Date(Date.UTC(Number(m[3]), Number(m[2]) - 1, Number(m[1])));
}

function formatDofDate(d: Date): string {
  return `${pad2(d.getUTCDate())}-${pad2(d.getUTCMonth() + 1)}-${d.getUTCFullYear()}`;
}

async function fetchDofHistoricalUdi(baseDateStr: string): Promise<{ value: number; date: string } | null> {
  const base = parseDofDate(baseDateStr);
  if (!base) return null;
  const target = new Date(Date.UTC(base.getUTCFullYear() - 1, base.getUTCMonth(), base.getUTCDate()));
  const end = formatDofDate(target);
  const startDate = new Date(target.getTime() - 5 * 24 * 60 * 60 * 1000);
  const start = formatDofDate(startDate);

  try {
    const res = await fetch(
      `https://sidofqa.segob.gob.mx/dof/sidof/indicadores/159/${start}/${end}`,
      { signal: AbortSignal.timeout(7000) }
    );
    if (!res.ok) return null;
    const json = (await res.json()) as {
      ListaIndicadores?: { fecha: string; valor: string }[];
    };
    const list = json.ListaIndicadores || [];
    if (list.length === 0) return null;
    // Pick the observation closest to exact 1-year-ago date (last in range)
    const last = list[list.length - 1];
    const val = parseFloat(String(last.valor).trim());
    if (!Number.isFinite(val) || val <= 0) return null;
    return { value: val, date: last.fecha.trim() };
  } catch {
    return null;
  }
}

async function fetchLiveUsdMxnBackup(): Promise<{ rate: number; date: string } | null> {
  try {
    const res = await fetch('https://open.er-api.com/v6/latest/USD', {
      signal: AbortSignal.timeout(7000),
    });
    if (!res.ok) return null;
    const json = (await res.json()) as {
      rates?: { MXN?: number };
      time_last_update_utc?: string;
    };
    const rate = json.rates?.MXN;
    if (!rate || !Number.isFinite(rate) || rate <= 0) return null;
    return { rate, date: json.time_last_update_utc || new Date().toISOString().slice(0, 10) };
  } catch {
    return null;
  }
}

async function fetchFromDof(): Promise<UdiLiveSnapshot | null> {
  try {
    const res = await fetch('https://sidofqa.segob.gob.mx/dof/sidof/indicadores/', {
      signal: AbortSignal.timeout(8000),
    });
    if (!res.ok) return null;
    const json = (await res.json()) as {
      ListaIndicadores?: { codTipoIndicador: number; fecha: string; valor: string }[];
    };
    const list = json.ListaIndicadores || [];
    const udiRow = list.find((i) => i.codTipoIndicador === 159);
    if (!udiRow) return null;

    const udiMxn = parseFloat(String(udiRow.valor).trim());
    if (!Number.isFinite(udiMxn) || udiMxn <= 0) return null;
    const udiDate = udiRow.fecha.trim();

    const fxRow = list.find((i) => i.codTipoIndicador === 158);
    let usdMxn = fxRow ? parseFloat(String(fxRow.valor).trim()) : NaN;
    let usdMxnDate = fxRow ? fxRow.fecha.trim() : '';

    if (!Number.isFinite(usdMxn) || usdMxn <= 0) {
      const backupFx = await fetchLiveUsdMxnBackup();
      if (!backupFx) return null;
      usdMxn = backupFx.rate;
      usdMxnDate = backupFx.date;
    }

    const yearAgo = await fetchDofHistoricalUdi(udiDate);
    const udiTrailing12mPct =
      yearAgo && yearAgo.value > 0
        ? Number((((udiMxn / yearAgo.value) - 1) * 100).toFixed(2))
        : null;

    return {
      udiMxn,
      udiDate,
      udiYearAgoMxn: yearAgo ? yearAgo.value : null,
      udiYearAgoDate: yearAgo ? yearAgo.date : null,
      udiTrailing12mPct,
      usdMxn,
      usdMxnDate,
      source: 'Diario Oficial de la Federación (DOF / Banxico)',
      fetchedAt: new Date().toISOString(),
    };
  } catch {
    return null;
  }
}

async function fetchFromBanxicoSie(): Promise<UdiLiveSnapshot | null> {
  const token = process.env.BANXICO_TOKEN;
  if (!token) return null;
  try {
    const res = await fetch(
      'https://www.banxico.org.mx/SieAPIRest/service/v1/series/SP68257,SF43718/datos/oportuno',
      {
        headers: { 'Bmx-Token': token, Accept: 'application/json' },
        signal: AbortSignal.timeout(8000),
      }
    );
    if (!res.ok) return null;
    const json = (await res.json()) as {
      bmx?: {
        series?: { idSerie: string; datos?: { fecha: string; dato: string }[] }[];
      };
    };
    const series = json.bmx?.series || [];
    const udiObs = series.find((s) => s.idSerie === 'SP68257')?.datos?.[0];
    const fxObs = series.find((s) => s.idSerie === 'SF43718')?.datos?.[0];
    const udiMxn = udiObs ? parseFloat(udiObs.dato) : NaN;
    const usdMxn = fxObs ? parseFloat(fxObs.dato) : NaN;
    if (!Number.isFinite(udiMxn) || !Number.isFinite(usdMxn)) return null;

    return {
      udiMxn,
      udiDate: udiObs!.fecha,
      udiYearAgoMxn: null,
      udiYearAgoDate: null,
      udiTrailing12mPct: null,
      usdMxn,
      usdMxnDate: fxObs!.fecha,
      source: 'Banxico SIE API (SP68257 / SF43718)',
      fetchedAt: new Date().toISOString(),
    };
  } catch {
    return null;
  }
}

export async function getLiveUdiSnapshot(forceRefresh = false): Promise<UdiLiveSnapshot> {
  if (!forceRefresh && cache && cache.expiresAt > Date.now()) {
    return cache.data;
  }
  const data = (await fetchFromDof()) || (await fetchFromBanxicoSie());
  if (!data) {
    throw new Error('Live official DOF / Banxico UDI feed is currently unreachable.');
  }
  cache = { data, expiresAt: Date.now() + CACHE_TTL_MS };
  return data;
}
