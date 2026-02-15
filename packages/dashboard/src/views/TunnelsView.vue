<script setup lang="ts">
import { ref, computed } from "vue";
import type { TunnelInfo, RequestLog, ReplayResult } from "../stores/tunnels";
import RequestInspector from "../components/RequestInspector.vue";

const props = defineProps<{
  tunnels: TunnelInfo[];
  selectedSubdomain: string | null;
  logs: RequestLog[];
  selectedRequest: RequestLog | null;
  replayResult: ReplayResult | null;
  replayLoading: boolean;
}>();

const emit = defineEmits<{
  selectTunnel: [subdomain: string];
  inspectRequest: [requestId: string];
  replayRequest: [requestId: string];
  closeInspector: [];
}>();

const search = ref("");

const filteredTunnels = computed(() => {
  if (!search.value) return props.tunnels;
  const q = search.value.toLowerCase();
  return props.tunnels.filter(
    (t) =>
      t.subdomain.includes(q) ||
      t.url.includes(q) ||
      t.clientIp.includes(q)
  );
});

const selectedTunnel = computed(() =>
  props.tunnels.find((t) => t.subdomain === props.selectedSubdomain)
);

const colors = ["#a855f7", "#f59e0b", "#10b981", "#06b6d4", "#f43f5e", "#8b5cf6"];
function tunnelColor(i: number): string {
  return colors[i % colors.length];
}

function formatDuration(dateStr: string): string {
  const diff = Date.now() - new Date(dateStr).getTime();
  const secs = Math.floor(diff / 1000);
  const h = Math.floor(secs / 3600);
  const m = Math.floor((secs % 3600) / 60);
  const s = secs % 60;
  if (h > 0) return `${h}h ${m}m ${s}s`;
  if (m > 0) return `${m}m ${s}s`;
  return `${s}s`;
}

function formatTime(dateStr: string): string {
  return new Date(dateStr).toLocaleString();
}

function statusClass(code: number): string {
  if (code < 300) return "badge-green";
  if (code < 400) return "badge-purple";
  if (code < 500) return "badge-gold";
  return "badge-red";
}

function methodBg(method: string): string {
  switch (method) {
    case "GET": return "bg-emerald-500/10 text-emerald-400";
    case "POST": return "bg-blue-500/10 text-blue-400";
    case "PUT": return "bg-accent-gold/10 text-accent-gold";
    case "PATCH": return "bg-accent-purple/10 text-accent-purple-light";
    case "DELETE": return "bg-red-500/10 text-red-400";
    default: return "bg-surface-700 text-surface-500";
  }
}
</script>

<template>
  <div>
    <!-- Header -->
    <div class="flex items-center justify-between mb-6">
      <div>
        <h2 class="text-xl font-bold text-white">Tunnels</h2>
        <p class="text-sm text-surface-500 mt-0.5">Manage and inspect active tunnel connections</p>
      </div>
      <div class="flex items-center gap-3">
        <!-- Search -->
        <div class="relative">
          <svg class="absolute left-3 top-1/2 -translate-y-1/2 text-surface-500" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
            <circle cx="11" cy="11" r="8" /><line x1="21" y1="21" x2="16.65" y2="16.65" />
          </svg>
          <input
            v-model="search"
            type="text"
            placeholder="Search tunnels..."
            class="bg-surface-800 border border-surface-700/50 rounded-xl pl-9 pr-4 py-2 text-sm text-white placeholder-surface-500 focus:outline-none focus:border-accent-purple/50 focus:ring-1 focus:ring-accent-purple/20 w-64 transition-colors"
          />
        </div>
        <div class="badge-purple">{{ tunnels.length }} active</div>
      </div>
    </div>

    <!-- Two-panel layout -->
    <div class="grid grid-cols-1 xl:grid-cols-3 gap-6">
      <!-- Tunnel list panel -->
      <div class="xl:col-span-1 space-y-2">
        <!-- Empty state -->
        <div v-if="filteredTunnels.length === 0" class="card p-8 text-center">
          <svg class="mx-auto mb-3 text-surface-600" width="32" height="32" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5">
            <path d="M4 14a1 1 0 0 1-.78-1.63l9.9-10.2a.5.5 0 0 1 .86.46l-1.92 6.02A1 1 0 0 0 13 10h7a1 1 0 0 1 .78 1.63l-9.9 10.2a.5.5 0 0 1-.86-.46l1.92-6.02A1 1 0 0 0 11 14z" />
          </svg>
          <p class="text-surface-500 text-sm" v-if="search">No tunnels matching "{{ search }}"</p>
          <p class="text-surface-500 text-sm" v-else>No active tunnels</p>
          <p class="text-surface-600 text-xs mt-1" v-if="!search">Run <code class="text-accent-purple-light bg-surface-800 px-1.5 py-0.5 rounded">pgate http 3000</code> to start</p>
        </div>

        <!-- Tunnel items -->
        <div
          v-for="(t, index) in filteredTunnels"
          :key="t.tunnelId"
          class="card-hover p-3.5 cursor-pointer"
          :class="selectedSubdomain === t.subdomain ? 'ring-1 ring-accent-purple/40 border-accent-purple/30' : ''"
          @click="emit('selectTunnel', t.subdomain)"
        >
          <div class="flex items-center gap-3">
            <div
              class="w-9 h-9 rounded-xl flex items-center justify-center text-sm font-bold shrink-0"
              :style="{ backgroundColor: tunnelColor(index) + '20', color: tunnelColor(index) }"
            >
              {{ t.subdomain[0].toUpperCase() }}
            </div>
            <div class="flex-1 min-w-0">
              <div class="flex items-center gap-1.5">
                <span class="font-semibold text-white text-sm truncate">{{ t.subdomain }}</span>
                <span
                  class="text-[9px] font-bold uppercase px-1 py-0.5 rounded leading-none"
                  :class="t.mode === 'tcp' ? 'bg-cyan-500/10 text-cyan-400' : 'bg-accent-purple/10 text-accent-purple-light'"
                >{{ t.mode || 'http' }}</span>
              </div>
              <div class="text-xs text-surface-500 truncate">:{{ t.localPort }} &middot; {{ t.clientIp }}</div>
            </div>
            <div class="flex items-center gap-1.5 shrink-0">
              <div class="w-1.5 h-1.5 rounded-full bg-emerald-400 dot-pulse"></div>
            </div>
          </div>
        </div>
      </div>

      <!-- Detail panel -->
      <div class="xl:col-span-2">
        <!-- No selection -->
        <div v-if="!selectedTunnel" class="card p-12 text-center">
          <svg class="mx-auto mb-4 text-surface-600" width="48" height="48" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1">
            <path d="M4 14a1 1 0 0 1-.78-1.63l9.9-10.2a.5.5 0 0 1 .86.46l-1.92 6.02A1 1 0 0 0 13 10h7a1 1 0 0 1 .78 1.63l-9.9 10.2a.5.5 0 0 1-.86-.46l1.92-6.02A1 1 0 0 0 11 14z" />
          </svg>
          <p class="text-surface-500">Select a tunnel to view details</p>
        </div>

        <!-- Selected tunnel detail -->
        <div v-else>
          <!-- Tunnel info card -->
          <div class="card p-5 mb-4">
            <div class="flex items-center justify-between mb-4">
              <div class="flex items-center gap-3">
                <div class="w-11 h-11 rounded-xl bg-accent-purple/10 flex items-center justify-center text-accent-purple text-lg font-bold">
                  {{ selectedTunnel.subdomain[0].toUpperCase() }}
                </div>
                <div>
                  <div class="flex items-center gap-2">
                    <h3 class="text-lg font-bold text-white">{{ selectedTunnel.subdomain }}</h3>
                    <span
                      class="text-[10px] font-bold uppercase px-1.5 py-0.5 rounded"
                      :class="selectedTunnel.mode === 'tcp' ? 'bg-cyan-500/10 text-cyan-400 ring-1 ring-cyan-500/20' : 'bg-accent-purple/10 text-accent-purple-light ring-1 ring-accent-purple/20'"
                    >{{ selectedTunnel.mode || 'http' }}</span>
                  </div>
                  <p class="text-xs text-surface-500">Tunnel ID: {{ selectedTunnel.tunnelId }}</p>
                </div>
              </div>
              <div class="flex items-center gap-1.5 bg-emerald-500/10 text-emerald-400 rounded-full px-3 py-1.5 ring-1 ring-emerald-500/20">
                <div class="w-1.5 h-1.5 rounded-full bg-emerald-400 dot-pulse"></div>
                <span class="text-xs font-medium">Connected</span>
              </div>
            </div>

            <!-- Info grid -->
            <div class="grid grid-cols-2 lg:grid-cols-4 gap-4">
              <div class="bg-surface-850 rounded-xl p-3">
                <div class="text-xs text-surface-500 mb-1">Public URL</div>
                <div class="text-sm font-mono text-accent-purple-light truncate">{{ selectedTunnel.url }}</div>
              </div>
              <div class="bg-surface-850 rounded-xl p-3">
                <div class="text-xs text-surface-500 mb-1">Local port</div>
                <div class="text-sm font-mono text-white">localhost:{{ selectedTunnel.localPort }}</div>
              </div>
              <div class="bg-surface-850 rounded-xl p-3">
                <div class="text-xs text-surface-500 mb-1">Client IP</div>
                <div class="text-sm font-mono text-white">{{ selectedTunnel.clientIp }}</div>
              </div>
              <div class="bg-surface-850 rounded-xl p-3">
                <div class="text-xs text-surface-500 mb-1">Connected</div>
                <div class="text-sm text-white">{{ formatTime(selectedTunnel.connectedAt) }}</div>
              </div>
            </div>

            <div class="mt-3 flex items-center gap-2">
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="#3a3a48" stroke-width="2"><circle cx="12" cy="12" r="10" /><polyline points="12 6 12 12 16 14" /></svg>
              <span class="text-xs text-surface-500">Uptime: {{ formatDuration(selectedTunnel.connectedAt) }}</span>
              <span class="text-xs text-surface-600 mx-1">&middot;</span>
              <span v-if="selectedTunnel.mode === 'tcp'" class="text-xs text-surface-500">{{ selectedTunnel.activeConnections ?? 0 }} active connections</span>
              <span v-else class="text-xs text-surface-500">{{ logs.length }} requests</span>
            </div>
          </div>

          <!-- TCP tunnel info -->
          <div v-if="selectedTunnel.mode === 'tcp'" class="card p-5">
            <h4 class="text-sm font-semibold text-white mb-3">TCP Connections</h4>
            <div class="grid grid-cols-2 gap-4">
              <div class="bg-surface-850 rounded-xl p-3">
                <div class="text-xs text-surface-500 mb-1">Active Connections</div>
                <div class="text-2xl font-bold text-cyan-400">{{ selectedTunnel.activeConnections ?? 0 }}</div>
              </div>
              <div class="bg-surface-850 rounded-xl p-3">
                <div class="text-xs text-surface-500 mb-1">TCP Port</div>
                <div class="text-2xl font-bold text-white">{{ selectedTunnel.tcpPort ?? '—' }}</div>
              </div>
            </div>
            <p class="text-xs text-surface-500 mt-3">TCP tunnels forward raw connections. HTTP request logs are not available for TCP tunnels.</p>
          </div>

          <!-- HTTP: Request log + Inspector -->
          <template v-else>
            <div class="grid gap-4" :class="selectedRequest ? 'grid-cols-1 xl:grid-cols-2' : 'grid-cols-1'">
              <!-- Request log table -->
              <div class="card overflow-hidden">
                <div class="flex items-center justify-between px-5 py-3 border-b border-surface-700/50">
                  <h4 class="text-sm font-semibold text-white">Recent Requests</h4>
                  <span class="text-xs text-surface-500">{{ logs.length }} total</span>
                </div>

                <div v-if="logs.length === 0" class="px-5 py-10 text-center">
                  <p class="text-surface-500 text-sm">No requests yet</p>
                  <div class="flex justify-center gap-1 mt-3">
                    <div class="w-1.5 h-1.5 rounded-full bg-accent-purple dot-pulse" style="animation-delay: 0s"></div>
                    <div class="w-1.5 h-1.5 rounded-full bg-accent-purple dot-pulse" style="animation-delay: 0.3s"></div>
                    <div class="w-1.5 h-1.5 rounded-full bg-accent-purple dot-pulse" style="animation-delay: 0.6s"></div>
                  </div>
                </div>

                <div v-else class="overflow-auto max-h-[420px]">
                  <table class="w-full">
                    <thead class="sticky top-0 bg-surface-900 z-10">
                      <tr class="text-left">
                        <th class="px-5 py-2 text-xs font-medium text-surface-500 uppercase tracking-wider">Time</th>
                        <th class="px-3 py-2 text-xs font-medium text-surface-500 uppercase tracking-wider">Method</th>
                        <th class="px-3 py-2 text-xs font-medium text-surface-500 uppercase tracking-wider">Path</th>
                        <th class="px-3 py-2 text-xs font-medium text-surface-500 uppercase tracking-wider">Status</th>
                        <th class="px-3 py-2 text-xs font-medium text-surface-500 uppercase tracking-wider text-right pr-5">Duration</th>
                      </tr>
                    </thead>
                    <tbody>
                      <tr
                        v-for="log in [...logs].reverse()"
                        :key="log.requestId"
                        class="border-t border-surface-800/50 hover:bg-surface-850/50 transition-colors cursor-pointer"
                        :class="selectedRequest?.requestId === log.requestId ? 'bg-accent-purple/5 ring-1 ring-inset ring-accent-purple/20' : ''"
                        @click="emit('inspectRequest', log.requestId)"
                      >
                        <td class="px-5 py-2"><span class="text-xs font-mono text-surface-500">{{ new Date(log.timestamp).toLocaleTimeString("en-US", { hour12: false }) }}</span></td>
                        <td class="px-3 py-2"><span class="inline-flex items-center px-2 py-0.5 rounded text-xs font-mono font-medium" :class="methodBg(log.method)">{{ log.method }}</span></td>
                        <td class="px-3 py-2"><span class="text-sm font-mono text-gray-300 truncate block" :class="selectedRequest ? 'max-w-[150px]' : 'max-w-[300px]'">{{ log.path }}</span></td>
                        <td class="px-3 py-2"><span :class="statusClass(log.statusCode)">{{ log.statusCode }}</span></td>
                        <td class="px-3 py-2 text-right pr-5"><span class="text-xs font-mono" :class="log.duration < 100 ? 'text-emerald-400' : log.duration < 500 ? 'text-accent-gold' : 'text-red-400'">{{ log.duration }}ms</span></td>
                      </tr>
                    </tbody>
                  </table>
                </div>
              </div>

              <!-- Inspector panel -->
              <div v-if="selectedRequest" class="card overflow-hidden">
                <RequestInspector
                  :request="selectedRequest"
                  :replay-result="replayResult"
                  :replay-loading="replayLoading"
                  @close="emit('closeInspector')"
                  @replay="emit('replayRequest', $event)"
                />
              </div>
            </div>
          </template>
        </div>
      </div>
    </div>
  </div>
</template>
