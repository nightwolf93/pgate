import { ref } from "vue";

export interface TunnelInfo {
  tunnelId: string;
  subdomain: string;
  localPort: number;
  mode: "http" | "tcp";
  url: string;
  tcpPort?: number;
  activeConnections?: number;
  connectedAt: string;
  clientIp: string;
}

export interface RequestLog {
  requestId: string;
  tunnelId: string;
  subdomain: string;
  method: string;
  path: string;
  statusCode: number;
  duration: number;
  timestamp: string;
  requestHeaders: Record<string, string>;
  requestBody: string;
  requestBodySize: number;
  responseHeaders: Record<string, string>;
  responseBody: string;
  responseBodySize: number;
  clientIp: string;
  truncated: boolean;
}

export interface ReplayResult {
  statusCode: number;
  headers: Record<string, string>;
  body: string;
  duration: number;
}

export interface Stats {
  activeTunnels: number;
  activeHttpTunnels: number;
  activeTcpTunnels: number;
  totalRequests: number;
  totalConnections: number;
  bandwidthIn: number;
  bandwidthOut: number;
  uptime: number;
  blockedRequests: number;
  bandwidthHistory: { label: string; value: number }[];
}

export interface IpRule {
  id: string;
  ip: string;
  action: "allow" | "deny";
  note?: string;
  createdAt: string;
}

export interface TunnelFilterConfig {
  mode: "allowlist" | "denylist";
  rules: IpRule[];
}

export interface IpFilterState {
  mode: "allowlist" | "denylist";
  rules: IpRule[];
  tunnelRules: Record<string, TunnelFilterConfig>;
}

const tunnels = ref<TunnelInfo[]>([]);
const selectedSubdomain = ref<string | null>(null);
const logs = ref<RequestLog[]>([]);
const allLogs = ref<RequestLog[]>([]);
const stats = ref<Stats>({
  activeTunnels: 0,
  activeHttpTunnels: 0,
  activeTcpTunnels: 0,
  totalRequests: 0,
  totalConnections: 0,
  bandwidthIn: 0,
  bandwidthOut: 0,
  uptime: 0,
  blockedRequests: 0,
  bandwidthHistory: [],
});
const ipFilter = ref<IpFilterState>({
  mode: "denylist",
  rules: [],
  tunnelRules: {},
});

const selectedRequest = ref<RequestLog | null>(null);
const replayResult = ref<ReplayResult | null>(null);
const replayLoading = ref(false);

// ── Auth state ──────────────────────────────────────────────
const AUTH_KEY_STORAGE = "pgate_auth_key";
const authRequired = ref(false);
const authValid = ref(false);
const authKey = ref(localStorage.getItem(AUTH_KEY_STORAGE) || "");
const authChecked = ref(false);

const API_BASE = "/_api";

/** Wrapper around fetch that injects the auth Bearer header */
function apiFetch(url: string, init?: RequestInit): Promise<Response> {
  const headers = new Headers(init?.headers);
  if (authKey.value) {
    headers.set("Authorization", `Bearer ${authKey.value}`);
  }
  return fetch(url, { ...init, headers });
}

export function useTunnels() {
  async function checkAuth(): Promise<void> {
    try {
      const res = await apiFetch(`${API_BASE}/auth/check`);
      const data = await res.json();
      authRequired.value = data.required ?? false;
      authValid.value = data.valid ?? false;
      authChecked.value = true;

      // If no auth required, mark as valid
      if (!authRequired.value) {
        authValid.value = true;
      }
    } catch {
      // Server unreachable or no auth endpoint → assume no auth required
      authRequired.value = false;
      authValid.value = true;
      authChecked.value = true;
    }
  }

  function login(key: string): Promise<void> {
    authKey.value = key;
    localStorage.setItem(AUTH_KEY_STORAGE, key);
    return checkAuth();
  }

  function logout() {
    authKey.value = "";
    authValid.value = false;
    localStorage.removeItem(AUTH_KEY_STORAGE);
  }

  async function fetchTunnels() {
    try {
      const res = await apiFetch(`${API_BASE}/tunnels`);
      if (res.status === 401) return;
      tunnels.value = await res.json();
    } catch {
      // server unreachable
    }
  }

  async function fetchLogs(subdomain: string) {
    selectedSubdomain.value = subdomain;
    try {
      const res = await apiFetch(`${API_BASE}/tunnels/${subdomain}/logs`);
      if (res.status === 401) return;
      logs.value = await res.json();
    } catch {
      // server unreachable
    }
  }

  async function fetchAllLogs() {
    try {
      const res = await apiFetch(`${API_BASE}/logs`);
      if (res.status === 401) return;
      allLogs.value = await res.json();
    } catch {
      // server unreachable
    }
  }

  async function fetchStats() {
    try {
      const res = await apiFetch(`${API_BASE}/stats`);
      if (res.status === 401) return;
      stats.value = await res.json();
    } catch {
      // server unreachable
    }
  }

  async function fetchIpFilter() {
    try {
      const res = await apiFetch(`${API_BASE}/ip-filter`);
      if (res.status === 401) return;
      ipFilter.value = await res.json();
    } catch {
      // server unreachable
    }
  }

  async function setFilterMode(mode: "allowlist" | "denylist") {
    try {
      await apiFetch(`${API_BASE}/ip-filter/mode`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ mode }),
      });
      ipFilter.value.mode = mode;
    } catch {
      // server unreachable
    }
  }

  async function addRule(ip: string, action: "allow" | "deny", note?: string): Promise<IpRule | null> {
    try {
      const res = await apiFetch(`${API_BASE}/ip-filter/rules`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ip, action, note }),
      });
      const rule = await res.json();
      ipFilter.value.rules.push(rule);
      return rule;
    } catch {
      return null;
    }
  }

  async function removeRule(id: string) {
    try {
      await apiFetch(`${API_BASE}/ip-filter/rules/${id}`, { method: "DELETE" });
      ipFilter.value.rules = ipFilter.value.rules.filter((r) => r.id !== id);
    } catch {
      // server unreachable
    }
  }

  async function setTunnelFilterMode(subdomain: string, mode: "allowlist" | "denylist") {
    try {
      await apiFetch(`${API_BASE}/ip-filter/tunnels/${subdomain}/mode`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ mode }),
      });
      if (!ipFilter.value.tunnelRules[subdomain]) {
        ipFilter.value.tunnelRules[subdomain] = { mode, rules: [] };
      } else {
        ipFilter.value.tunnelRules[subdomain].mode = mode;
      }
    } catch {
      // server unreachable
    }
  }

  async function addTunnelRule(subdomain: string, ip: string, action: "allow" | "deny", note?: string): Promise<IpRule | null> {
    try {
      const res = await apiFetch(`${API_BASE}/ip-filter/tunnels/${subdomain}/rules`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ip, action, note }),
      });
      const rule = await res.json();
      if (!ipFilter.value.tunnelRules[subdomain]) {
        ipFilter.value.tunnelRules[subdomain] = { mode: "denylist", rules: [] };
      }
      ipFilter.value.tunnelRules[subdomain].rules.push(rule);
      return rule;
    } catch {
      return null;
    }
  }

  async function removeTunnelRule(subdomain: string, id: string) {
    try {
      await apiFetch(`${API_BASE}/ip-filter/tunnels/${subdomain}/rules/${id}`, { method: "DELETE" });
      const cfg = ipFilter.value.tunnelRules[subdomain];
      if (cfg) {
        cfg.rules = cfg.rules.filter((r) => r.id !== id);
      }
    } catch {
      // server unreachable
    }
  }

  async function removeTunnelFilter(subdomain: string) {
    try {
      await apiFetch(`${API_BASE}/ip-filter/tunnels/${subdomain}`, { method: "DELETE" });
      delete ipFilter.value.tunnelRules[subdomain];
    } catch {
      // server unreachable
    }
  }

  async function fetchRequestDetail(requestId: string) {
    try {
      const res = await apiFetch(`${API_BASE}/logs/${requestId}`);
      if (!res.ok) {
        selectedRequest.value = null;
        return;
      }
      selectedRequest.value = await res.json();
      replayResult.value = null;
    } catch {
      selectedRequest.value = null;
    }
  }

  async function replayRequest(requestId: string) {
    replayLoading.value = true;
    replayResult.value = null;
    try {
      const res = await apiFetch(`${API_BASE}/logs/${requestId}/replay`, { method: "POST" });
      if (!res.ok) {
        const err = await res.json();
        replayResult.value = { statusCode: res.status, headers: {}, body: err.error || "Replay failed", duration: 0 };
        return;
      }
      replayResult.value = await res.json();
    } catch {
      replayResult.value = { statusCode: 0, headers: {}, body: "Network error", duration: 0 };
    } finally {
      replayLoading.value = false;
    }
  }

  function clearSelectedRequest() {
    selectedRequest.value = null;
    replayResult.value = null;
  }

  async function refresh() {
    await Promise.all([fetchTunnels(), fetchStats(), fetchAllLogs(), fetchIpFilter()]);
    if (selectedSubdomain.value) {
      await fetchLogs(selectedSubdomain.value);
    }
  }

  return {
    tunnels,
    selectedSubdomain,
    logs,
    allLogs,
    stats,
    ipFilter,
    fetchTunnels,
    fetchLogs,
    fetchAllLogs,
    fetchStats,
    fetchIpFilter,
    setFilterMode,
    addRule,
    removeRule,
    setTunnelFilterMode,
    addTunnelRule,
    removeTunnelRule,
    removeTunnelFilter,
    selectedRequest,
    replayResult,
    replayLoading,
    fetchRequestDetail,
    replayRequest,
    clearSelectedRequest,
    authRequired,
    authValid,
    authChecked,
    authKey,
    checkAuth,
    login,
    logout,
    refresh,
  };
}
