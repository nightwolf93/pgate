<script setup lang="ts">
import type { RequestLog } from "../stores/tunnels";

defineProps<{
  logs: RequestLog[];
  subdomain: string | null;
}>();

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

function formatTime(ts: string): string {
  return new Date(ts).toLocaleTimeString("en-US", { hour12: false });
}

function durationColor(ms: number): string {
  if (ms < 100) return "text-emerald-400";
  if (ms < 500) return "text-accent-gold";
  return "text-red-400";
}
</script>

<template>
  <div class="card overflow-hidden">
    <!-- Header -->
    <div class="flex items-center justify-between px-5 py-4 border-b border-surface-700/50">
      <div class="flex items-center gap-3">
        <h2 class="text-lg font-semibold text-white">Request Log</h2>
        <span v-if="subdomain" class="badge-purple">{{ subdomain }}</span>
      </div>
      <span v-if="logs.length > 0" class="text-xs text-surface-500">{{ logs.length }} requests</span>
    </div>

    <!-- Empty states -->
    <div v-if="!subdomain" class="px-5 py-12 text-center">
      <svg class="mx-auto mb-3 text-surface-600" width="32" height="32" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round">
        <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" />
        <polyline points="14 2 14 8 20 8" />
        <line x1="16" y1="13" x2="8" y2="13" />
        <line x1="16" y1="17" x2="8" y2="17" />
        <polyline points="10 9 9 9 8 9" />
      </svg>
      <p class="text-surface-500 text-sm">Select a tunnel to view request logs</p>
    </div>

    <div v-else-if="logs.length === 0" class="px-5 py-12 text-center">
      <p class="text-surface-500 text-sm">Waiting for requests...</p>
      <div class="flex justify-center gap-1 mt-3">
        <div class="w-1.5 h-1.5 rounded-full bg-accent-purple dot-pulse" style="animation-delay: 0s"></div>
        <div class="w-1.5 h-1.5 rounded-full bg-accent-purple dot-pulse" style="animation-delay: 0.3s"></div>
        <div class="w-1.5 h-1.5 rounded-full bg-accent-purple dot-pulse" style="animation-delay: 0.6s"></div>
      </div>
    </div>

    <!-- Table -->
    <div v-else class="overflow-auto max-h-[400px]">
      <table class="w-full">
        <thead class="sticky top-0 bg-surface-900 z-10">
          <tr class="text-left">
            <th class="px-5 py-2.5 text-xs font-medium text-surface-500 uppercase tracking-wider">Time</th>
            <th class="px-3 py-2.5 text-xs font-medium text-surface-500 uppercase tracking-wider">Method</th>
            <th class="px-3 py-2.5 text-xs font-medium text-surface-500 uppercase tracking-wider">Path</th>
            <th class="px-3 py-2.5 text-xs font-medium text-surface-500 uppercase tracking-wider">Status</th>
            <th class="px-3 py-2.5 text-xs font-medium text-surface-500 uppercase tracking-wider text-right pr-5">Duration</th>
          </tr>
        </thead>
        <tbody>
          <tr
            v-for="(log, i) in [...logs].reverse()"
            :key="log.requestId"
            class="border-t border-surface-800/50 hover:bg-surface-850/50 transition-colors"
          >
            <td class="px-5 py-2.5">
              <span class="text-xs font-mono text-surface-500">{{ formatTime(log.timestamp) }}</span>
            </td>
            <td class="px-3 py-2.5">
              <span class="inline-flex items-center px-2 py-0.5 rounded text-xs font-mono font-medium" :class="methodBg(log.method)">
                {{ log.method }}
              </span>
            </td>
            <td class="px-3 py-2.5">
              <span class="text-sm font-mono text-gray-300 truncate block max-w-[300px]">{{ log.path }}</span>
            </td>
            <td class="px-3 py-2.5">
              <span :class="statusClass(log.statusCode)">{{ log.statusCode }}</span>
            </td>
            <td class="px-3 py-2.5 text-right pr-5">
              <span class="text-xs font-mono" :class="durationColor(log.duration)">{{ log.duration }}ms</span>
            </td>
          </tr>
        </tbody>
      </table>
    </div>
  </div>
</template>
