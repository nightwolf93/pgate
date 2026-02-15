<script setup lang="ts">
import { ref, computed } from "vue";
import type { RequestLog, ReplayResult } from "../stores/tunnels";
import RequestInspector from "../components/RequestInspector.vue";

const props = defineProps<{
  allLogs: RequestLog[];
  selectedRequest: RequestLog | null;
  replayResult: ReplayResult | null;
  replayLoading: boolean;
}>();

const emit = defineEmits<{
  inspectRequest: [requestId: string];
  replayRequest: [requestId: string];
  closeInspector: [];
}>();

const search = ref("");
const methodFilter = ref<string | null>(null);
const statusFilter = ref<string | null>(null);

const methods = ["GET", "POST", "PUT", "PATCH", "DELETE"];
const statusGroups = [
  { label: "2xx", min: 200, max: 299, color: "bg-emerald-500/10 text-emerald-400 ring-emerald-500/20" },
  { label: "3xx", min: 300, max: 399, color: "bg-cyan-500/10 text-cyan-400 ring-cyan-500/20" },
  { label: "4xx", min: 400, max: 499, color: "bg-accent-gold/10 text-accent-gold ring-accent-gold/20" },
  { label: "5xx", min: 500, max: 599, color: "bg-red-500/10 text-red-400 ring-red-500/20" },
];

const filteredLogs = computed(() => {
  let result = [...props.allLogs].reverse();

  if (search.value) {
    const q = search.value.toLowerCase();
    result = result.filter(
      (l) =>
        l.path.toLowerCase().includes(q) ||
        l.subdomain.toLowerCase().includes(q) ||
        l.method.toLowerCase().includes(q)
    );
  }

  if (methodFilter.value) {
    result = result.filter((l) => l.method === methodFilter.value);
  }

  if (statusFilter.value) {
    const group = statusGroups.find((g) => g.label === statusFilter.value);
    if (group) {
      result = result.filter((l) => l.statusCode >= group.min && l.statusCode <= group.max);
    }
  }

  return result;
});

function toggleMethod(m: string) {
  methodFilter.value = methodFilter.value === m ? null : m;
}

function toggleStatus(label: string) {
  statusFilter.value = statusFilter.value === label ? null : label;
}

function statusBadge(code: number): string {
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

function formatTime(ts: string): string {
  return new Date(ts).toLocaleTimeString("en-US", { hour12: false });
}

function formatDate(ts: string): string {
  return new Date(ts).toLocaleDateString("en-US", { month: "short", day: "numeric" });
}
</script>

<template>
  <div>
    <!-- Header -->
    <div class="flex items-center justify-between mb-6">
      <div>
        <h2 class="text-xl font-bold text-white">Request Logs</h2>
        <p class="text-sm text-surface-500 mt-0.5">All HTTP requests across every active tunnel</p>
      </div>
      <span class="text-xs text-surface-500">{{ allLogs.length }} total requests</span>
    </div>

    <!-- Filters bar -->
    <div class="card p-4 mb-4">
      <div class="flex items-center gap-4 flex-wrap">
        <!-- Search -->
        <div class="relative flex-1 min-w-[200px]">
          <svg class="absolute left-3 top-1/2 -translate-y-1/2 text-surface-500" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
            <circle cx="11" cy="11" r="8" /><line x1="21" y1="21" x2="16.65" y2="16.65" />
          </svg>
          <input
            v-model="search"
            type="text"
            placeholder="Filter by path, subdomain, method..."
            class="w-full bg-surface-850 border border-surface-700/50 rounded-lg pl-9 pr-4 py-2 text-sm text-white placeholder-surface-500 focus:outline-none focus:border-accent-purple/50 focus:ring-1 focus:ring-accent-purple/20 transition-colors"
          />
        </div>

        <!-- Method filters -->
        <div class="flex items-center gap-1.5">
          <span class="text-xs text-surface-500 mr-1">Method:</span>
          <button
            v-for="m in methods"
            :key="m"
            class="px-2 py-1 rounded text-xs font-mono font-medium transition-all"
            :class="methodFilter === m
              ? methodBg(m) + ' ring-1 ring-current/20'
              : 'text-surface-500 hover:text-gray-300 bg-surface-850'"
            @click="toggleMethod(m)"
          >
            {{ m }}
          </button>
        </div>

        <!-- Status filters -->
        <div class="flex items-center gap-1.5">
          <span class="text-xs text-surface-500 mr-1">Status:</span>
          <button
            v-for="group in statusGroups"
            :key="group.label"
            class="px-2 py-1 rounded text-xs font-medium transition-all ring-1"
            :class="statusFilter === group.label
              ? group.color
              : 'text-surface-500 hover:text-gray-300 bg-surface-850 ring-surface-700/50'"
            @click="toggleStatus(group.label)"
          >
            {{ group.label }}
          </button>
        </div>

        <!-- Clear filters -->
        <button
          v-if="search || methodFilter || statusFilter"
          class="text-xs text-surface-500 hover:text-accent-purple-light transition-colors"
          @click="search = ''; methodFilter = null; statusFilter = null"
        >
          Clear all
        </button>
      </div>
    </div>

    <!-- Two-panel layout: Table + Inspector -->
    <div class="grid gap-4" :class="selectedRequest ? 'grid-cols-1 xl:grid-cols-2' : 'grid-cols-1'">
      <!-- Table -->
      <div class="card overflow-hidden">
        <!-- Empty -->
        <div v-if="filteredLogs.length === 0" class="px-5 py-16 text-center">
          <svg class="mx-auto mb-3 text-surface-600" width="32" height="32" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5">
            <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" />
            <polyline points="14 2 14 8 20 8" />
            <line x1="16" y1="13" x2="8" y2="13" />
            <line x1="16" y1="17" x2="8" y2="17" />
          </svg>
          <p class="text-surface-500 text-sm" v-if="search || methodFilter || statusFilter">No requests match your filters</p>
          <p class="text-surface-500 text-sm" v-else>No requests recorded yet</p>
        </div>

        <div v-else class="overflow-auto" :class="selectedRequest ? 'max-h-[calc(100vh-320px)]' : 'max-h-[calc(100vh-320px)]'">
          <table class="w-full">
            <thead class="sticky top-0 bg-surface-900 z-10">
              <tr class="text-left">
                <th class="px-5 py-2.5 text-xs font-medium text-surface-500 uppercase tracking-wider">Time</th>
                <th class="px-3 py-2.5 text-xs font-medium text-surface-500 uppercase tracking-wider">Tunnel</th>
                <th class="px-3 py-2.5 text-xs font-medium text-surface-500 uppercase tracking-wider">Method</th>
                <th class="px-3 py-2.5 text-xs font-medium text-surface-500 uppercase tracking-wider">Path</th>
                <th class="px-3 py-2.5 text-xs font-medium text-surface-500 uppercase tracking-wider">Status</th>
                <th class="px-3 py-2.5 text-xs font-medium text-surface-500 uppercase tracking-wider text-right pr-5">Duration</th>
              </tr>
            </thead>
            <tbody>
              <tr
                v-for="log in filteredLogs"
                :key="log.requestId"
                class="border-t border-surface-800/50 hover:bg-surface-850/50 transition-colors cursor-pointer"
                :class="selectedRequest?.requestId === log.requestId ? 'bg-accent-purple/5 ring-1 ring-inset ring-accent-purple/20' : ''"
                @click="emit('inspectRequest', log.requestId)"
              >
                <td class="px-5 py-2.5">
                  <div class="text-xs font-mono text-surface-500">{{ formatTime(log.timestamp) }}</div>
                  <div class="text-[10px] text-surface-600">{{ formatDate(log.timestamp) }}</div>
                </td>
                <td class="px-3 py-2.5">
                  <span class="badge-purple">{{ log.subdomain }}</span>
                </td>
                <td class="px-3 py-2.5">
                  <span class="inline-flex items-center px-2 py-0.5 rounded text-xs font-mono font-medium" :class="methodBg(log.method)">{{ log.method }}</span>
                </td>
                <td class="px-3 py-2.5">
                  <span class="text-sm font-mono text-gray-300 truncate block" :class="selectedRequest ? 'max-w-[200px]' : 'max-w-[400px]'">{{ log.path }}</span>
                </td>
                <td class="px-3 py-2.5">
                  <span :class="statusBadge(log.statusCode)">{{ log.statusCode }}</span>
                </td>
                <td class="px-3 py-2.5 text-right pr-5">
                  <span class="text-xs font-mono" :class="log.duration < 100 ? 'text-emerald-400' : log.duration < 500 ? 'text-accent-gold' : 'text-red-400'">{{ log.duration }}ms</span>
                </td>
              </tr>
            </tbody>
          </table>
        </div>

        <!-- Footer -->
        <div v-if="filteredLogs.length > 0" class="px-5 py-2.5 border-t border-surface-700/50 flex items-center justify-between">
          <span class="text-xs text-surface-500">Showing {{ filteredLogs.length }} of {{ allLogs.length }} requests</span>
          <span class="text-xs text-surface-600">Click a row to inspect</span>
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
  </div>
</template>
