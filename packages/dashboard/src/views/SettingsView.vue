<script setup lang="ts">
import type { Stats } from "../stores/tunnels";

defineProps<{
  stats: Stats;
  domain: string;
}>();

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  if (bytes < 1024 * 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
  return `${(bytes / (1024 * 1024 * 1024)).toFixed(2)} GB`;
}

function formatUptime(seconds: number): string {
  const d = Math.floor(seconds / 86400);
  const h = Math.floor((seconds % 86400) / 3600);
  const m = Math.floor((seconds % 3600) / 60);
  const s = seconds % 60;
  const parts = [];
  if (d > 0) parts.push(`${d}d`);
  if (h > 0) parts.push(`${h}h`);
  if (m > 0) parts.push(`${m}m`);
  parts.push(`${s}s`);
  return parts.join(" ");
}
</script>

<template>
  <div>
    <!-- Header -->
    <div class="mb-6">
      <h2 class="text-xl font-bold text-white">Settings</h2>
      <p class="text-sm text-surface-500 mt-0.5">Server information and configuration</p>
    </div>

    <div class="grid grid-cols-1 lg:grid-cols-2 gap-6">
      <!-- Server Info -->
      <div class="card p-5">
        <div class="flex items-center gap-3 mb-5">
          <div class="w-9 h-9 rounded-xl bg-accent-purple/10 flex items-center justify-center">
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#a855f7" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
              <rect x="2" y="2" width="20" height="8" rx="2" ry="2" />
              <rect x="2" y="14" width="20" height="8" rx="2" ry="2" />
              <line x1="6" y1="6" x2="6.01" y2="6" />
              <line x1="6" y1="18" x2="6.01" y2="18" />
            </svg>
          </div>
          <h3 class="text-base font-semibold text-white">Server Information</h3>
        </div>

        <div class="space-y-3">
          <div class="flex items-center justify-between py-2 border-b border-surface-700/30">
            <span class="text-sm text-surface-500">Version</span>
            <span class="text-sm font-mono text-white">0.1.0</span>
          </div>
          <div class="flex items-center justify-between py-2 border-b border-surface-700/30">
            <span class="text-sm text-surface-500">Domain</span>
            <span class="text-sm font-mono text-accent-purple-light">{{ domain }}</span>
          </div>
          <div class="flex items-center justify-between py-2 border-b border-surface-700/30">
            <span class="text-sm text-surface-500">Status</span>
            <div class="flex items-center gap-1.5">
              <div class="w-1.5 h-1.5 rounded-full bg-emerald-400 dot-pulse"></div>
              <span class="text-sm text-emerald-400">Online</span>
            </div>
          </div>
          <div class="flex items-center justify-between py-2 border-b border-surface-700/30">
            <span class="text-sm text-surface-500">Uptime</span>
            <span class="text-sm font-mono text-white">{{ formatUptime(stats.uptime) }}</span>
          </div>
          <div class="flex items-center justify-between py-2">
            <span class="text-sm text-surface-500">Node.js</span>
            <span class="text-sm font-mono text-surface-500">Runtime</span>
          </div>
        </div>
      </div>

      <!-- Usage stats -->
      <div class="card p-5">
        <div class="flex items-center gap-3 mb-5">
          <div class="w-9 h-9 rounded-xl bg-accent-gold/10 flex items-center justify-center">
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#f59e0b" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
              <path d="M21.21 15.89A10 10 0 1 1 8 2.83" /><path d="M22 12A10 10 0 0 0 12 2v10z" />
            </svg>
          </div>
          <h3 class="text-base font-semibold text-white">Usage Statistics</h3>
        </div>

        <div class="space-y-3">
          <div class="flex items-center justify-between py-2 border-b border-surface-700/30">
            <span class="text-sm text-surface-500">Active tunnels</span>
            <span class="text-sm font-mono text-white">{{ stats.activeTunnels }}</span>
          </div>
          <div class="flex items-center justify-between py-2 border-b border-surface-700/30">
            <span class="text-sm text-surface-500">Total requests</span>
            <span class="text-sm font-mono text-white">{{ stats.totalRequests.toLocaleString() }}</span>
          </div>
          <div class="flex items-center justify-between py-2 border-b border-surface-700/30">
            <span class="text-sm text-surface-500">Bandwidth in</span>
            <span class="text-sm font-mono text-accent-purple-light">{{ formatBytes(stats.bandwidthIn) }}</span>
          </div>
          <div class="flex items-center justify-between py-2 border-b border-surface-700/30">
            <span class="text-sm text-surface-500">Bandwidth out</span>
            <span class="text-sm font-mono text-emerald-400">{{ formatBytes(stats.bandwidthOut) }}</span>
          </div>
          <div class="flex items-center justify-between py-2">
            <span class="text-sm text-surface-500">Total transferred</span>
            <span class="text-sm font-mono text-white font-semibold">{{ formatBytes(stats.bandwidthIn + stats.bandwidthOut) }}</span>
          </div>
        </div>
      </div>

      <!-- Quick Start -->
      <div class="card p-5 lg:col-span-2">
        <div class="flex items-center gap-3 mb-5">
          <div class="w-9 h-9 rounded-xl bg-emerald-500/10 flex items-center justify-center">
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#10b981" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
              <polyline points="4 17 10 11 4 5" /><line x1="12" y1="19" x2="20" y2="19" />
            </svg>
          </div>
          <h3 class="text-base font-semibold text-white">Quick Start</h3>
        </div>

        <div class="space-y-3">
          <div class="bg-surface-850 rounded-xl p-4">
            <p class="text-xs text-surface-500 mb-2">Expose a local HTTP server:</p>
            <div class="flex items-center gap-2">
              <code class="text-sm font-mono text-accent-purple-light flex-1">pgate http 3000 --subdomain myapp</code>
            </div>
          </div>
          <div class="bg-surface-850 rounded-xl p-4">
            <p class="text-xs text-surface-500 mb-2">With a custom subdomain:</p>
            <code class="text-sm font-mono text-accent-purple-light">pgate http 8080 --subdomain api --server wss://{{ domain }}</code>
          </div>
          <div class="bg-surface-850 rounded-xl p-4">
            <p class="text-xs text-surface-500 mb-2">Configure the default server:</p>
            <code class="text-sm font-mono text-accent-purple-light">pgate config set server wss://{{ domain }}</code>
          </div>
        </div>
      </div>
    </div>
  </div>
</template>
