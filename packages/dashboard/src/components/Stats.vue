<script setup lang="ts">
defineProps<{
  activeTunnels: number;
  activeHttpTunnels?: number;
  activeTcpTunnels?: number;
  totalRequests: number;
  totalConnections?: number;
  bandwidthIn: number;
  bandwidthOut: number;
  uptime: number;
}>();

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  if (bytes < 1024 * 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
  return `${(bytes / (1024 * 1024 * 1024)).toFixed(2)} GB`;
}

function formatUptime(seconds: number): string {
  if (seconds < 60) return `${seconds}s`;
  if (seconds < 3600) return `${Math.floor(seconds / 60)}m`;
  if (seconds < 86400) return `${Math.floor(seconds / 3600)}h ${Math.floor((seconds % 3600) / 60)}m`;
  return `${Math.floor(seconds / 86400)}d ${Math.floor((seconds % 86400) / 3600)}h`;
}
</script>

<template>
  <div class="grid grid-cols-2 lg:grid-cols-4 gap-4 mb-6">
    <!-- Active Tunnels -->
    <div class="card p-4 relative overflow-hidden group">
      <div class="absolute top-0 right-0 w-20 h-20 bg-accent-purple/5 rounded-full -translate-y-1/2 translate-x-1/2 group-hover:bg-accent-purple/10 transition-colors"></div>
      <div class="flex items-center gap-3 mb-3">
        <div class="w-9 h-9 rounded-xl bg-accent-purple/10 flex items-center justify-center">
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#a855f7" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
            <path d="M4 14a1 1 0 0 1-.78-1.63l9.9-10.2a.5.5 0 0 1 .86.46l-1.92 6.02A1 1 0 0 0 13 10h7a1 1 0 0 1 .78 1.63l-9.9 10.2a.5.5 0 0 1-.86-.46l1.92-6.02A1 1 0 0 0 11 14z" />
          </svg>
        </div>
        <span class="text-xs font-medium text-surface-500 uppercase tracking-wider">Tunnels</span>
      </div>
      <div class="stat-value text-white">{{ activeTunnels }}</div>
      <div class="flex items-center gap-2 mt-1">
        <span v-if="activeHttpTunnels" class="text-xs text-accent-purple-light">{{ activeHttpTunnels }} HTTP</span>
        <span v-if="activeTcpTunnels" class="text-xs text-cyan-400">{{ activeTcpTunnels }} TCP</span>
        <span v-if="!activeHttpTunnels && !activeTcpTunnels" class="text-xs text-surface-500">active connections</span>
      </div>
    </div>

    <!-- Total Requests -->
    <div class="card p-4 relative overflow-hidden group">
      <div class="absolute top-0 right-0 w-20 h-20 bg-emerald-500/5 rounded-full -translate-y-1/2 translate-x-1/2 group-hover:bg-emerald-500/10 transition-colors"></div>
      <div class="flex items-center gap-3 mb-3">
        <div class="w-9 h-9 rounded-xl bg-emerald-500/10 flex items-center justify-center">
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#10b981" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
            <polyline points="22 12 18 12 15 21 9 3 6 12 2 12" />
          </svg>
        </div>
        <span class="text-xs font-medium text-surface-500 uppercase tracking-wider">Requests</span>
      </div>
      <div class="stat-value text-white">{{ totalRequests.toLocaleString() }}</div>
      <div class="text-xs text-surface-500 mt-1">total processed</div>
    </div>

    <!-- Bandwidth -->
    <div class="card p-4 relative overflow-hidden group">
      <div class="absolute top-0 right-0 w-20 h-20 bg-accent-gold/5 rounded-full -translate-y-1/2 translate-x-1/2 group-hover:bg-accent-gold/10 transition-colors"></div>
      <div class="flex items-center gap-3 mb-3">
        <div class="w-9 h-9 rounded-xl bg-accent-gold/10 flex items-center justify-center">
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#f59e0b" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
            <path d="M12 20V10" /><path d="m18 20-6-6-6 6" />
            <path d="M12 4v10" /><path d="m6 4 6 6 6-6" />
          </svg>
        </div>
        <span class="text-xs font-medium text-surface-500 uppercase tracking-wider">Bandwidth</span>
      </div>
      <div class="stat-value text-white">{{ formatBytes(bandwidthIn + bandwidthOut) }}</div>
      <div class="flex items-center gap-2 mt-1">
        <span class="text-xs text-emerald-400">&#8593; {{ formatBytes(bandwidthOut) }}</span>
        <span class="text-xs text-accent-purple-light">&#8595; {{ formatBytes(bandwidthIn) }}</span>
      </div>
    </div>

    <!-- Uptime -->
    <div class="card p-4 relative overflow-hidden group">
      <div class="absolute top-0 right-0 w-20 h-20 bg-cyan-500/5 rounded-full -translate-y-1/2 translate-x-1/2 group-hover:bg-cyan-500/10 transition-colors"></div>
      <div class="flex items-center gap-3 mb-3">
        <div class="w-9 h-9 rounded-xl bg-cyan-500/10 flex items-center justify-center">
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#06b6d4" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
            <circle cx="12" cy="12" r="10" />
            <polyline points="12 6 12 12 16 14" />
          </svg>
        </div>
        <span class="text-xs font-medium text-surface-500 uppercase tracking-wider">Uptime</span>
      </div>
      <div class="stat-value text-white">{{ formatUptime(uptime) }}</div>
      <div class="text-xs text-surface-500 mt-1">server running</div>
    </div>
  </div>
</template>
