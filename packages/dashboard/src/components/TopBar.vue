<script setup lang="ts">
import { computed } from "vue";

const props = defineProps<{
  activeTab: string;
  activeTunnels: number;
  domain: string;
  authEnabled?: boolean;
}>();

const emit = defineEmits<{
  logout: [];
}>();

const tabLabels: Record<string, string> = {
  dashboard: "Dashboard",
  tunnels: "Tunnels",
  logs: "Request Logs",
  security: "Security",
  settings: "Settings",
};

const title = computed(() => tabLabels[props.activeTab] || "Dashboard");
</script>

<template>
  <header class="h-16 border-b border-surface-700/50 flex items-center justify-between px-6 bg-surface-950/80 backdrop-blur-sm sticky top-0 z-40">
    <!-- Left: Title + breadcrumb -->
    <div class="flex items-center gap-3">
      <h1 class="text-lg font-semibold text-white tracking-tight">{{ title }}</h1>
      <span class="text-surface-600 text-sm">/</span>
      <span class="text-sm text-surface-500">{{ domain }}</span>
    </div>

    <!-- Center: Quick stats -->
    <div class="flex items-center gap-3">
      <!-- Tunnel status chip -->
      <div class="flex items-center gap-2 bg-surface-800 rounded-full px-4 py-1.5 border border-surface-700/50">
        <div class="flex -space-x-1.5">
          <div
            v-for="i in Math.min(activeTunnels, 4)"
            :key="i"
            class="w-6 h-6 rounded-full border-2 border-surface-800 flex items-center justify-center text-[9px] font-bold"
            :class="[
              i === 1 ? 'bg-accent-purple text-white' : '',
              i === 2 ? 'bg-accent-gold text-black' : '',
              i === 3 ? 'bg-emerald-500 text-white' : '',
              i === 4 ? 'bg-rose-500 text-white' : '',
            ]"
          >
            {{ i }}
          </div>
        </div>
        <span class="text-sm">
          <span class="text-white font-medium">{{ activeTunnels }}</span>
          <span class="text-surface-500"> active</span>
        </span>
      </div>

      <!-- Status pill -->
      <div class="flex items-center gap-1.5 bg-emerald-500/10 text-emerald-400 rounded-full px-3 py-1.5 ring-1 ring-emerald-500/20">
        <div class="w-1.5 h-1.5 rounded-full bg-emerald-400 dot-pulse"></div>
        <span class="text-xs font-medium">Online</span>
      </div>
    </div>

    <!-- Right: auth + avatar -->
    <div class="flex items-center gap-3">
      <button
        v-if="props.authEnabled"
        class="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium text-surface-500 hover:text-white hover:bg-surface-800 transition-colors"
        title="Lock dashboard"
        @click="emit('logout')"
      >
        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
          <rect x="3" y="11" width="18" height="11" rx="2" ry="2" />
          <path d="M7 11V7a5 5 0 0 1 10 0v4" />
        </svg>
        Lock
      </button>
      <div class="w-9 h-9 rounded-xl bg-gradient-purple flex items-center justify-center text-white text-sm font-semibold shadow-glow">
        P
      </div>
    </div>
  </header>
</template>
