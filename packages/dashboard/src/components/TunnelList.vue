<script setup lang="ts">
import type { TunnelInfo } from "../stores/tunnels";

defineProps<{
  tunnels: TunnelInfo[];
  selected: string | null;
}>();

const emit = defineEmits<{
  select: [subdomain: string];
}>();

const colors = ["#a855f7", "#f59e0b", "#10b981", "#06b6d4", "#f43f5e", "#8b5cf6"];

function tunnelColor(index: number): string {
  return colors[index % colors.length];
}

function timeAgo(dateStr: string): string {
  const diff = Date.now() - new Date(dateStr).getTime();
  const mins = Math.floor(diff / 60000);
  if (mins < 1) return "just now";
  if (mins < 60) return `${mins}m ago`;
  const hours = Math.floor(mins / 60);
  if (hours < 24) return `${hours}h ago`;
  return `${Math.floor(hours / 24)}d ago`;
}

function formatDuration(dateStr: string): string {
  const diff = Date.now() - new Date(dateStr).getTime();
  const secs = Math.floor(diff / 1000);
  const h = Math.floor(secs / 3600);
  const m = Math.floor((secs % 3600) / 60);
  const s = secs % 60;
  if (h > 0) return `${h}h ${m}m`;
  if (m > 0) return `${m}m ${s}s`;
  return `${s}s`;
}
</script>

<template>
  <div class="mb-6">
    <div class="flex items-center justify-between mb-4">
      <h2 class="text-lg font-semibold text-white">Active Tunnels</h2>
      <span class="text-xs text-surface-500">{{ tunnels.length }} connected</span>
    </div>

    <!-- Empty state -->
    <div v-if="tunnels.length === 0" class="card p-8 text-center">
      <div class="w-14 h-14 mx-auto mb-3 rounded-2xl bg-surface-800 flex items-center justify-center">
        <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="#3a3a48" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round">
          <path d="M4 14a1 1 0 0 1-.78-1.63l9.9-10.2a.5.5 0 0 1 .86.46l-1.92 6.02A1 1 0 0 0 13 10h7a1 1 0 0 1 .78 1.63l-9.9 10.2a.5.5 0 0 1-.86-.46l1.92-6.02A1 1 0 0 0 11 14z" />
        </svg>
      </div>
      <p class="text-surface-500 text-sm">No active tunnels</p>
      <p class="text-surface-600 text-xs mt-1">Run <code class="text-accent-purple-light bg-surface-800 px-1.5 py-0.5 rounded">pgate http 3000</code> to start one</p>
    </div>

    <!-- Tunnel grid -->
    <div v-else class="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
      <div
        v-for="(t, index) in tunnels"
        :key="t.tunnelId"
        class="card-hover p-4 cursor-pointer"
        :class="selected === t.subdomain ? 'ring-1 ring-accent-purple/40 border-accent-purple/30' : ''"
        @click="emit('select', t.subdomain)"
      >
        <!-- Header -->
        <div class="flex items-center gap-3 mb-3">
          <div
            class="w-9 h-9 rounded-xl flex items-center justify-center text-white text-sm font-bold"
            :style="{ backgroundColor: tunnelColor(index) + '20', color: tunnelColor(index) }"
          >
            {{ t.subdomain[0].toUpperCase() }}
          </div>
          <div class="flex-1 min-w-0">
            <div class="flex items-center gap-2">
              <span class="font-semibold text-white text-sm truncate">{{ t.subdomain }}</span>
              <span
                class="text-[10px] font-bold uppercase px-1.5 py-0.5 rounded"
                :class="t.mode === 'tcp' ? 'bg-cyan-500/10 text-cyan-400 ring-1 ring-cyan-500/20' : 'bg-accent-purple/10 text-accent-purple-light ring-1 ring-accent-purple/20'"
              >{{ t.mode || 'http' }}</span>
            </div>
            <div class="text-xs text-surface-500">
              :{{ t.localPort }}
              <template v-if="t.mode === 'tcp' && t.activeConnections != null"> &middot; {{ t.activeConnections }} conn</template>
            </div>
          </div>
          <div class="flex items-center gap-1.5">
            <div class="w-1.5 h-1.5 rounded-full bg-emerald-400 dot-pulse"></div>
            <span class="text-xs text-emerald-400 font-medium">Live</span>
          </div>
        </div>

        <!-- Info -->
        <div class="flex items-center gap-4 text-xs mb-3">
          <div class="flex items-center gap-1.5 text-surface-500">
            <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
              <circle cx="12" cy="12" r="10" /><polyline points="12 6 12 12 16 14" />
            </svg>
            {{ formatDuration(t.connectedAt) }}
          </div>
          <div class="flex items-center gap-1.5 text-surface-500">
            <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
              <path d="M21 10c0 7-9 13-9 13s-9-6-9-13a9 9 0 0 1 18 0z" /><circle cx="12" cy="10" r="3" />
            </svg>
            {{ t.clientIp }}
          </div>
        </div>

        <!-- URL bar -->
        <div class="bg-surface-850 rounded-lg px-3 py-2 flex items-center gap-2">
          <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="#3a3a48" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
            <path d="M10 13a5 5 0 0 0 7.54.54l3-3a5 5 0 0 0-7.07-7.07l-1.72 1.71" />
            <path d="M14 11a5 5 0 0 0-7.54-.54l-3 3a5 5 0 0 0 7.07 7.07l1.71-1.71" />
          </svg>
          <span class="text-xs font-mono text-surface-500 truncate flex-1">{{ t.url }}</span>
        </div>
      </div>
    </div>
  </div>
</template>
