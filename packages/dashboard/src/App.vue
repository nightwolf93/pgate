<script setup lang="ts">
import { ref, onMounted, onUnmounted } from "vue";
import { useTunnels } from "./stores/tunnels";
import Sidebar from "./components/Sidebar.vue";
import TopBar from "./components/TopBar.vue";
import DashboardView from "./views/DashboardView.vue";
import TunnelsView from "./views/TunnelsView.vue";
import LogsView from "./views/LogsView.vue";
import SettingsView from "./views/SettingsView.vue";
import SecurityView from "./views/SecurityView.vue";

const activeTab = ref("dashboard");
const {
  tunnels, selectedSubdomain, logs, allLogs, stats, ipFilter,
  fetchLogs, setFilterMode, addRule, removeRule,
  setTunnelFilterMode, addTunnelRule, removeTunnelRule, removeTunnelFilter,
  selectedRequest, replayResult, replayLoading,
  fetchRequestDetail, replayRequest, clearSelectedRequest,
  authRequired, authValid, authChecked,
  checkAuth, login, logout,
  refresh,
} = useTunnels();

const loginKey = ref("");
const loginError = ref(false);

let pollInterval: ReturnType<typeof setInterval>;

onMounted(async () => {
  await checkAuth();
  if (authValid.value) {
    refresh();
    pollInterval = setInterval(refresh, 3000);
  }
});

onUnmounted(() => {
  clearInterval(pollInterval);
});

async function handleLogin() {
  loginError.value = false;
  await login(loginKey.value);
  if (authValid.value) {
    refresh();
    pollInterval = setInterval(refresh, 3000);
  } else {
    loginError.value = true;
  }
}

function handleLogout() {
  clearInterval(pollInterval);
  logout();
}

function onSelectTunnel(subdomain: string) {
  fetchLogs(subdomain);
  clearSelectedRequest();
}

function onInspectRequest(requestId: string) {
  fetchRequestDetail(requestId);
}

function onReplayRequest(requestId: string) {
  replayRequest(requestId);
}
</script>

<template>
  <!-- Loading state -->
  <div v-if="!authChecked" class="min-h-screen bg-surface-950 flex items-center justify-center">
    <div class="flex items-center gap-3 text-surface-500">
      <svg class="animate-spin" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
        <path d="M21 12a9 9 0 1 1-6.219-8.56" />
      </svg>
      <span class="text-sm">Connecting...</span>
    </div>
  </div>

  <!-- Login screen -->
  <div v-else-if="authRequired && !authValid" class="min-h-screen bg-surface-950 flex items-center justify-center">
    <div class="w-full max-w-sm">
      <div class="card p-8">
        <!-- Logo -->
        <div class="flex justify-center mb-6">
          <div class="w-14 h-14 rounded-2xl bg-gradient-purple flex items-center justify-center shadow-glow">
            <svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="white" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round">
              <path d="M12 2L2 7l10 5 10-5-10-5z" />
              <path d="M2 17l10 5 10-5" />
              <path d="M2 12l10 5 10-5" />
            </svg>
          </div>
        </div>

        <h1 class="text-xl font-bold text-white text-center mb-1">pgate</h1>
        <p class="text-sm text-surface-500 text-center mb-6">Enter your auth key to access the dashboard</p>

        <form @submit.prevent="handleLogin">
          <div class="mb-4">
            <label class="block text-xs font-medium text-surface-500 mb-1.5">Auth Key</label>
            <input
              v-model="loginKey"
              type="password"
              placeholder="Enter your private key..."
              autocomplete="off"
              class="w-full bg-surface-850 border rounded-lg px-4 py-2.5 text-sm text-white placeholder-surface-600 focus:outline-none focus:ring-1 transition-colors"
              :class="loginError
                ? 'border-red-500/50 focus:border-red-500/50 focus:ring-red-500/20'
                : 'border-surface-700/50 focus:border-accent-purple/50 focus:ring-accent-purple/20'"
            />
            <p v-if="loginError" class="text-xs text-red-400 mt-1.5">Invalid auth key. Please try again.</p>
          </div>

          <button
            type="submit"
            class="w-full py-2.5 rounded-lg text-sm font-medium transition-all bg-gradient-purple text-white hover:shadow-glow"
          >
            Unlock Dashboard
          </button>
        </form>

        <p class="text-[11px] text-surface-600 text-center mt-5">
          Set with <code class="text-surface-500 bg-surface-800 px-1 py-0.5 rounded">--auth-key</code> or <code class="text-surface-500 bg-surface-800 px-1 py-0.5 rounded">PGATE_AUTH_KEY</code>
        </p>
      </div>
    </div>
  </div>

  <!-- Main app -->
  <div v-else class="flex min-h-screen bg-surface-950">
    <Sidebar v-model:activeTab="activeTab" />

    <div class="flex-1 ml-[68px] flex flex-col">
      <TopBar
        :active-tab="activeTab"
        :active-tunnels="stats.activeTunnels"
        domain="pgate"
        :auth-enabled="authRequired"
        @logout="handleLogout"
      />

      <main class="flex-1 p-6 overflow-auto">
        <DashboardView
          v-if="activeTab === 'dashboard'"
          :tunnels="tunnels"
          :selected-subdomain="selectedSubdomain"
          :logs="logs"
          :stats="stats"
          @select-tunnel="onSelectTunnel"
        />

        <TunnelsView
          v-else-if="activeTab === 'tunnels'"
          :tunnels="tunnels"
          :selected-subdomain="selectedSubdomain"
          :logs="logs"
          :selected-request="selectedRequest"
          :replay-result="replayResult"
          :replay-loading="replayLoading"
          @select-tunnel="onSelectTunnel"
          @inspect-request="onInspectRequest"
          @replay-request="onReplayRequest"
          @close-inspector="clearSelectedRequest"
        />

        <LogsView
          v-else-if="activeTab === 'logs'"
          :all-logs="allLogs"
          :selected-request="selectedRequest"
          :replay-result="replayResult"
          :replay-loading="replayLoading"
          @inspect-request="onInspectRequest"
          @replay-request="onReplayRequest"
          @close-inspector="clearSelectedRequest"
        />

        <SecurityView
          v-else-if="activeTab === 'security'"
          :ip-filter="ipFilter"
          :tunnels="tunnels"
          :blocked-count="stats.blockedRequests"
          @set-mode="setFilterMode"
          @add-rule="(ip, action, note) => addRule(ip, action, note)"
          @remove-rule="removeRule"
          @set-tunnel-mode="(sub, mode) => setTunnelFilterMode(sub, mode)"
          @add-tunnel-rule="(sub, ip, action, note) => addTunnelRule(sub, ip, action, note)"
          @remove-tunnel-rule="(sub, id) => removeTunnelRule(sub, id)"
          @remove-tunnel-filter="removeTunnelFilter"
        />

        <SettingsView
          v-else-if="activeTab === 'settings'"
          :stats="stats"
          domain="pgate"
        />
      </main>
    </div>
  </div>
</template>
