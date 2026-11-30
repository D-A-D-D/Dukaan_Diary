export class ApiError extends Error {
  constructor(status, body) {
    super(body?.error || `HTTP ${status}`);
    this.status = status;
    this.fields = body?.fields || {};
    this.index = body?.index;
  }
}

async function req(method, url, body, attempt = 0) {
  let res;
  try {
    res = await fetch(url, {
    method,
    headers: body ? { 'Content-Type': 'application/json' } : undefined,
    body: body ? JSON.stringify(body) : undefined,
    });
  } catch (e) {
    if (attempt < 3) { await new Promise((r) => setTimeout(r, 600)); return req(method, url, body, attempt + 1); }
    throw e;
  }
  // API server may still be starting in dev (proxy returns 502) — retry reads briefly.
  if (res.status === 502 && method === 'GET' && attempt < 5) { await new Promise((r) => setTimeout(r, 600)); return req(method, url, body, attempt + 1); }
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new ApiError(res.status, data);
  return data;
}

const qs = (o) => {
  const p = new URLSearchParams();
  for (const [k, v] of Object.entries(o || {})) if (v !== undefined && v !== null && v !== '') p.set(k, v);
  const s = p.toString();
  return s ? `?${s}` : '';
};

export const api = {
  status: () => req('GET', '/api/status'),
  dashboard: () => req('GET', '/api/dashboard'),
  transactions: (f) => req('GET', `/api/transactions${qs(f)}`),
  createTx: (tx) => req('POST', '/api/transactions', tx),
  updateTx: (id, tx) => req('PUT', `/api/transactions/${id}`, tx),
  deleteTx: (id) => req('DELETE', `/api/transactions/${id}`),
  customers: (q) => req('GET', `/api/customers${qs({ q })}`),
  customer: (id) => req('GET', `/api/customers/${id}`),
  createCustomer: (c) => req('POST', '/api/customers', c),
  updateCustomer: (id, c) => req('PUT', `/api/customers/${id}`, c),
  deleteCustomer: (id) => req('DELETE', `/api/customers/${id}`),
  parse: (text) => req('POST', '/api/parse', { text }),
  reports: (range, date) => req('GET', `/api/reports${qs({ range, date })}`),
  resetDemo: () => req('POST', '/api/demo/reset'),
};
