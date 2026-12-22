export interface User {
  id: string;
  name: string;
}

export interface UdiLiveData {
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

export interface Category {
  id: string;
  name: string;
  nameEs: string;
  amount: number;
  targetAmount?: number;
  icon: string;
  color: string;
}

export interface Transaction {
  id: string;
  categoryId: string;
  userId: string;
  userName: string;
  amount: number;
  type: 'deposit' | 'withdrawal';
  note: string;
  date: string;
}

export interface Occasion {
  id: string;
  title: string;
  eventDate: string;
  targetAmount: number;
  savedAmount: number;
  envelopeId: string;
  kind: 'birthday' | 'anniversary' | 'bill' | 'goal';
}

export interface FamilyLoan {
  id: string;
  title: string;
  principal: number;
  repaid: number;
  selfInterestPct: number;
  monthlyCashflowEst: number;
  status: 'active' | 'repaid';
}

export interface JevMeta {
  intent: string;
  tier: string;
  recommendedModel: string;
  confidence: number;
  source: string;
  latencyMs: number;
}

export interface ComposioStatus {
  configured: boolean;
  connections: { appSlug: string; status: string; connectedAt: string }[];
  availableApps: { slug: string; label: string; desc: string }[];
}

export interface StatementAudit {
  detectedBank?: string;
  currency?: string;
  parsedCount: number;
  total: number;
  potentialMonthlySave?: number;
  breakdown: { food: number; subscriptions: number; transport: number; bills?: number; other: number };
  quickWin: string;
}

export type LandTitleType =
  | 'propiedad_privada'
  | 'ejido_dominio_pleno'
  | 'ejido_certificado'
  | 'ejido_uso_comun'
  | 'posesion_irregular';

export interface LandParcel {
  id: string;
  name: string;
  location: string;
  areaSqm: number;
  priceUsd: number;
  titleType: LandTitleType;
  distCoastKm: number;
  waterSource: string;
  useCase: string;
  listingUrl: string;
  notes: string;
  checklist: Record<string, boolean>;
}

async function request(url: string, options?: RequestInit) {
  const res = await fetch(url, {
    ...options,
    headers: { 'Content-Type': 'application/json', ...options?.headers },
    credentials: 'same-origin',
  });
  if (res.status === 401) {
    throw new Error('UNAUTHORIZED');
  }
  if (!res.ok) {
    const data = await res.json().catch(() => ({}));
    throw new Error(data.error || `Request failed: ${res.status}`);
  }
  return res.json();
}

export const api = {
  authConfig: (): Promise<{
    noAuthPreview: boolean;
    supabaseOAuthReady: boolean;
    mercuryReady: boolean;
    jevReady: boolean;
    composioReady: boolean;
  }> => request('/api/auth/config'),

  guestLogin: (): Promise<{ user: User }> =>
    request('/api/auth/guest', { method: 'POST' }),

  verifyPin: (pin: string) =>
    request('/api/auth/verify-pin', { method: 'POST', body: JSON.stringify({ pin }) }),

  login: (pin: string, name: string, inviteCode?: string): Promise<{ user: User }> =>
    request('/api/auth/login', { method: 'POST', body: JSON.stringify({ pin, name, inviteCode }) }),

  oauthLogin: (accessToken: string, fallbackName?: string): Promise<{ user: User }> =>
    request('/api/auth/oauth', { method: 'POST', body: JSON.stringify({ accessToken, fallbackName }) }),

  logout: () => request('/api/auth/logout', { method: 'POST' }),

  me: (): Promise<{ user: User }> => request('/api/auth/me'),

  createInvite: (inviteeName: string): Promise<{ code: string; inviteeName: string; expiresAt: string }> =>
    request('/api/invites', { method: 'POST', body: JSON.stringify({ inviteeName }) }),

  getInvite: (code: string): Promise<{ code: string; inviteeName: string; expiresAt: string }> =>
    request(`/api/invites/${encodeURIComponent(code)}`),

  getCategories: (): Promise<Category[]> => request('/api/categories'),

  getTransactions: (): Promise<Transaction[]> => request('/api/transactions'),

  addTransaction: (
    categoryId: string,
    amount: number,
    type: 'deposit' | 'withdrawal',
    note: string
  ): Promise<{ transaction: Transaction; newAmount: number }> =>
    request('/api/transactions', {
      method: 'POST',
      body: JSON.stringify({ categoryId, amount, type, note }),
    }),

  changePin: (currentPin: string, newPin: string) =>
    request('/api/auth/change-pin', {
      method: 'POST',
      body: JSON.stringify({ currentPin, newPin }),
    }),

  getOccasions: (): Promise<Occasion[]> => request('/api/occasions'),

  createOccasion: (data: {
    title: string;
    eventDate: string;
    targetAmount: number;
    envelopeId: string;
    kind: Occasion['kind'];
  }): Promise<Occasion> =>
    request('/api/occasions', { method: 'POST', body: JSON.stringify(data) }),

  fundOccasion: (id: string, amount: number): Promise<{ id: string; savedAmount: number }> =>
    request(`/api/occasions/${encodeURIComponent(id)}/fund`, {
      method: 'POST',
      body: JSON.stringify({ amount }),
    }),

  deleteOccasion: (id: string) =>
    request(`/api/occasions/${encodeURIComponent(id)}`, { method: 'DELETE' }),

  getLoans: (): Promise<FamilyLoan[]> => request('/api/loans'),

  createLoan: (data: {
    title: string;
    principal: number;
    selfInterestPct: number;
    monthlyCashflowEst: number;
  }): Promise<FamilyLoan> =>
    request('/api/loans', { method: 'POST', body: JSON.stringify(data) }),

  repayLoan: (id: string, amount: number): Promise<{ id: string; repaid: number; status: string }> =>
    request(`/api/loans/${encodeURIComponent(id)}/repay`, {
      method: 'POST',
      body: JSON.stringify({ amount }),
    }),

  getOnboarding: (): Promise<{ onboarded: boolean; profile: Record<string, string> }> =>
    request('/api/onboarding'),

  saveOnboarding: (profile: Record<string, string>): Promise<{ ok: boolean; onboarded: boolean }> =>
    request('/api/onboarding', { method: 'POST', body: JSON.stringify({ profile }) }),

  getComposioStatus: (): Promise<ComposioStatus> => request('/api/composio/status'),

  connectComposio: (appSlug: string): Promise<{ appSlug: string; configured: boolean; message: string }> =>
    request('/api/composio/connect', { method: 'POST', body: JSON.stringify({ appSlug }) }),

  analyzeStatement: (statementText: string, bankHint = 'auto'): Promise<StatementAudit> =>
    request('/api/composio/analyze', { method: 'POST', body: JSON.stringify({ statementText, bankHint }) }),

  getLand: (): Promise<LandParcel[]> => request('/api/land'),

  getLiveUdi: (refresh = false): Promise<UdiLiveData> =>
    request(`/api/udi${refresh ? '?refresh=1' : ''}`),

  createLand: (data: {
    name: string;
    location: string;
    areaSqm: number;
    priceUsd: number;
    titleType: LandTitleType;
    distCoastKm: number;
    waterSource: string;
    useCase: string;
    listingUrl?: string;
    notes?: string;
  }): Promise<LandParcel> => request('/api/land', { method: 'POST', body: JSON.stringify(data) }),

  updateLand: (
    id: string,
    data: { titleType?: LandTitleType; notes?: string; checklist?: Record<string, boolean> }
  ): Promise<{ id: string; titleType: LandTitleType; notes: string; checklist: Record<string, boolean> }> =>
    request(`/api/land/${encodeURIComponent(id)}`, { method: 'PATCH', body: JSON.stringify(data) }),

  deleteLand: (id: string) =>
    request(`/api/land/${encodeURIComponent(id)}`, { method: 'DELETE' }),

  async streamAdvisor(
    message: string,
    lang: 'en' | 'es',
    handlers: {
      onMeta?: (jev: JevMeta) => void;
      onDelta: (chunk: string) => void;
      onDone?: (info: { provider: string; model: string }) => void;
    }
  ) {
    const res = await fetch('/api/advisor/chat', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      credentials: 'same-origin',
      body: JSON.stringify({ message, lang }),
    });
    if (!res.ok || !res.body) {
      throw new Error(`Advisor stream failed: ${res.status}`);
    }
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
        try {
          const ev = JSON.parse(trimmed.slice(5).trim());
          if (ev.type === 'meta' && ev.jev) handlers.onMeta?.(ev.jev);
          else if (ev.type === 'delta' && ev.content) handlers.onDelta(ev.content);
          else if (ev.type === 'done') handlers.onDone?.({ provider: ev.provider, model: ev.model });
        } catch {
          // skip partial event
        }
      }
    }
  },
};
