<script setup lang="ts">
const props = defineProps<{
  activeTab: string;
}>();

const emit = defineEmits<{
  "update:activeTab": [tab: string];
}>();

const navItems = [
  { id: "dashboard", icon: "grid", label: "Dashboard" },
  { id: "tunnels", icon: "tunnel", label: "Tunnels" },
  { id: "logs", icon: "list", label: "Logs" },
  { id: "security", icon: "shield", label: "Security" },
  { id: "settings", icon: "gear", label: "Settings" },
];
</script>

<template>
  <aside class="w-[68px] h-screen bg-surface-900 border-r border-surface-700/50 flex flex-col items-center py-5 fixed left-0 top-0 z-50">
    <!-- Logo -->
    <div class="mb-8">
      <button
        class="w-10 h-10 rounded-xl bg-gradient-purple flex items-center justify-center shadow-glow cursor-pointer"
        title="pgate"
        @click="emit('update:activeTab', 'dashboard')"
      >
        <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="white" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round">
          <path d="M12 2L2 7l10 5 10-5-10-5z" />
          <path d="M2 17l10 5 10-5" />
          <path d="M2 12l10 5 10-5" />
        </svg>
      </button>
    </div>

    <!-- Nav items -->
    <nav class="flex flex-col gap-2 flex-1">
      <button
        v-for="item in navItems"
        :key="item.id"
        :class="props.activeTab === item.id ? 'sidebar-icon-active' : 'sidebar-icon'"
        :title="item.label"
        @click="emit('update:activeTab', item.id)"
      >
        <!-- Dashboard / Grid icon -->
        <svg v-if="item.icon === 'grid'" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">
          <rect x="3" y="3" width="7" height="7" rx="1.5" />
          <rect x="14" y="3" width="7" height="7" rx="1.5" />
          <rect x="3" y="14" width="7" height="7" rx="1.5" />
          <rect x="14" y="14" width="7" height="7" rx="1.5" />
        </svg>

        <!-- Tunnel icon -->
        <svg v-if="item.icon === 'tunnel'" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">
          <path d="M4 14a1 1 0 0 1-.78-1.63l9.9-10.2a.5.5 0 0 1 .86.46l-1.92 6.02A1 1 0 0 0 13 10h7a1 1 0 0 1 .78 1.63l-9.9 10.2a.5.5 0 0 1-.86-.46l1.92-6.02A1 1 0 0 0 11 14z" />
        </svg>

        <!-- Logs / List icon -->
        <svg v-if="item.icon === 'list'" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">
          <line x1="8" y1="6" x2="21" y2="6" />
          <line x1="8" y1="12" x2="21" y2="12" />
          <line x1="8" y1="18" x2="21" y2="18" />
          <line x1="3" y1="6" x2="3.01" y2="6" />
          <line x1="3" y1="12" x2="3.01" y2="12" />
          <line x1="3" y1="18" x2="3.01" y2="18" />
        </svg>

        <!-- Security / Shield icon -->
        <svg v-if="item.icon === 'shield'" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">
          <path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z" />
        </svg>

        <!-- Settings / Gear icon -->
        <svg v-if="item.icon === 'gear'" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">
          <circle cx="12" cy="12" r="3" />
          <path d="M12 1v2M12 21v2M4.22 4.22l1.42 1.42M18.36 18.36l1.42 1.42M1 12h2M21 12h2M4.22 19.78l1.42-1.42M18.36 5.64l1.42-1.42" />
        </svg>
      </button>
    </nav>

    <!-- Bottom indicator -->
    <div class="mt-auto">
      <div class="w-2 h-2 rounded-full bg-emerald-400 dot-pulse" title="Server online"></div>
    </div>
  </aside>
</template>
