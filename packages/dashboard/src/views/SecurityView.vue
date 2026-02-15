<script setup lang="ts">
import { ref, computed } from "vue";
import type { IpFilterState, IpRule, TunnelInfo } from "../stores/tunnels";

const props = defineProps<{
  ipFilter: IpFilterState;
  tunnels: TunnelInfo[];
  blockedCount: number;
}>();

const emit = defineEmits<{
  setMode: [mode: "allowlist" | "denylist"];
  addRule: [ip: string, action: "allow" | "deny", note?: string];
  removeRule: [id: string];
  setTunnelMode: [subdomain: string, mode: "allowlist" | "denylist"];
  addTunnelRule: [subdomain: string, ip: string, action: "allow" | "deny", note?: string];
  removeTunnelRule: [subdomain: string, id: string];
  removeTunnelFilter: [subdomain: string];
}>();

// Global rule form
const newIp = ref("");
const newAction = ref<"allow" | "deny">("deny");
const newNote = ref("");

// Per-tunnel
const selectedTunnel = ref<string>("");
const tunnelNewIp = ref("");
const tunnelNewAction = ref<"allow" | "deny">("deny");
const tunnelNewNote = ref("");

const selectedTunnelConfig = computed(() => {
  if (!selectedTunnel.value) return null;
  return props.ipFilter.tunnelRules[selectedTunnel.value] || null;
});

const tunnelsWithRules = computed(() => {
  return Object.keys(props.ipFilter.tunnelRules);
});

function handleAddRule() {
  const ip = newIp.value.trim();
  if (!ip) return;
  emit("addRule", ip, newAction.value, newNote.value.trim() || undefined);
  newIp.value = "";
  newNote.value = "";
}

function handleAddTunnelRule() {
  const ip = tunnelNewIp.value.trim();
  if (!ip || !selectedTunnel.value) return;
  emit("addTunnelRule", selectedTunnel.value, ip, tunnelNewAction.value, tunnelNewNote.value.trim() || undefined);
  tunnelNewIp.value = "";
  tunnelNewNote.value = "";
}

function actionBadge(action: string): string {
  return action === "allow"
    ? "bg-emerald-500/10 text-emerald-400 ring-1 ring-emerald-500/20"
    : "bg-red-500/10 text-red-400 ring-1 ring-red-500/20";
}

function formatDate(dateStr: string): string {
  return new Date(dateStr).toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}
</script>

<template>
  <div>
    <!-- Header -->
    <div class="flex items-center justify-between mb-6">
      <div>
        <h2 class="text-xl font-bold text-white">Security</h2>
        <p class="text-sm text-surface-500 mt-0.5">IP filtering and access control</p>
      </div>
      <div class="flex items-center gap-3">
        <div class="flex items-center gap-2 bg-red-500/10 text-red-400 rounded-full px-3 py-1.5 ring-1 ring-red-500/20" v-if="blockedCount > 0">
          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
            <path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z" />
          </svg>
          <span class="text-xs font-medium">{{ blockedCount }} blocked</span>
        </div>
        <div
          class="rounded-full px-3 py-1.5 text-xs font-medium ring-1"
          :class="ipFilter.mode === 'allowlist'
            ? 'bg-emerald-500/10 text-emerald-400 ring-emerald-500/20'
            : 'bg-accent-purple/10 text-accent-purple-light ring-accent-purple/20'"
        >
          {{ ipFilter.mode === 'allowlist' ? 'Allowlist mode' : 'Denylist mode' }}
        </div>
      </div>
    </div>

    <div class="grid grid-cols-1 xl:grid-cols-2 gap-6">
      <!-- Global Filter Rules -->
      <div class="card p-5">
        <div class="flex items-center justify-between mb-5">
          <div class="flex items-center gap-3">
            <div class="w-9 h-9 rounded-xl bg-accent-purple/10 flex items-center justify-center">
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#a855f7" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
                <path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z" />
              </svg>
            </div>
            <h3 class="text-base font-semibold text-white">Global Rules</h3>
          </div>
          <select
            class="bg-surface-800 border border-surface-700/50 rounded-lg px-3 py-1.5 text-xs text-white focus:outline-none focus:border-accent-purple/50"
            :value="ipFilter.mode"
            @change="emit('setMode', ($event.target as HTMLSelectElement).value as 'allowlist' | 'denylist')"
          >
            <option value="denylist">Denylist</option>
            <option value="allowlist">Allowlist</option>
          </select>
        </div>

        <div class="text-xs text-surface-500 mb-4">
          <template v-if="ipFilter.mode === 'denylist'">
            All IPs are allowed by default. Add rules to block specific IPs.
          </template>
          <template v-else>
            All IPs are blocked by default. Add rules to allow specific IPs.
          </template>
        </div>

        <!-- Rules list -->
        <div class="space-y-2 mb-4 max-h-[320px] overflow-auto" v-if="ipFilter.rules.length > 0">
          <div
            v-for="rule in ipFilter.rules"
            :key="rule.id"
            class="flex items-center gap-3 bg-surface-850 rounded-xl px-3 py-2.5 group"
          >
            <span
              class="text-[10px] font-bold uppercase px-1.5 py-0.5 rounded"
              :class="actionBadge(rule.action)"
            >{{ rule.action }}</span>
            <span class="text-sm font-mono text-white flex-1 truncate">{{ rule.ip }}</span>
            <span v-if="rule.note" class="text-xs text-surface-500 truncate max-w-[120px]" :title="rule.note">{{ rule.note }}</span>
            <span class="text-xs text-surface-600">{{ formatDate(rule.createdAt) }}</span>
            <button
              class="opacity-0 group-hover:opacity-100 transition-opacity text-surface-500 hover:text-red-400"
              @click="emit('removeRule', rule.id)"
              title="Remove rule"
            >
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
                <line x1="18" y1="6" x2="6" y2="18" /><line x1="6" y1="6" x2="18" y2="18" />
              </svg>
            </button>
          </div>
        </div>
        <div v-else class="text-center py-6 mb-4">
          <p class="text-surface-500 text-sm">No global rules configured</p>
          <p class="text-surface-600 text-xs mt-1">Add rules below to control access</p>
        </div>

        <!-- Add rule form -->
        <div class="border-t border-surface-700/30 pt-4">
          <div class="flex items-end gap-2">
            <div class="flex-1">
              <label class="text-xs text-surface-500 block mb-1.5">IP / CIDR</label>
              <input
                v-model="newIp"
                type="text"
                placeholder="192.168.1.0/24"
                class="bg-surface-800 border border-surface-700/50 rounded-lg px-3 py-2 text-sm text-white placeholder-surface-600 focus:outline-none focus:border-accent-purple/50 focus:ring-1 focus:ring-accent-purple/20 w-full transition-colors font-mono"
                @keyup.enter="handleAddRule"
              />
            </div>
            <div class="w-24">
              <label class="text-xs text-surface-500 block mb-1.5">Action</label>
              <select
                v-model="newAction"
                class="bg-surface-800 border border-surface-700/50 rounded-lg px-3 py-2 text-sm text-white focus:outline-none focus:border-accent-purple/50 w-full"
              >
                <option value="deny">Deny</option>
                <option value="allow">Allow</option>
              </select>
            </div>
            <div class="flex-1">
              <label class="text-xs text-surface-500 block mb-1.5">Note</label>
              <input
                v-model="newNote"
                type="text"
                placeholder="Optional description"
                class="bg-surface-800 border border-surface-700/50 rounded-lg px-3 py-2 text-sm text-white placeholder-surface-600 focus:outline-none focus:border-accent-purple/50 focus:ring-1 focus:ring-accent-purple/20 w-full transition-colors"
                @keyup.enter="handleAddRule"
              />
            </div>
            <button
              class="bg-accent-purple hover:bg-accent-purple/80 text-white rounded-lg px-4 py-2 text-sm font-medium transition-colors shrink-0"
              @click="handleAddRule"
              :disabled="!newIp.trim()"
            >
              Add
            </button>
          </div>
        </div>
      </div>

      <!-- Per-Tunnel Rules -->
      <div class="card p-5">
        <div class="flex items-center gap-3 mb-5">
          <div class="w-9 h-9 rounded-xl bg-cyan-500/10 flex items-center justify-center">
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#06b6d4" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
              <path d="M4 14a1 1 0 0 1-.78-1.63l9.9-10.2a.5.5 0 0 1 .86.46l-1.92 6.02A1 1 0 0 0 13 10h7a1 1 0 0 1 .78 1.63l-9.9 10.2a.5.5 0 0 1-.86-.46l1.92-6.02A1 1 0 0 0 11 14z" />
            </svg>
          </div>
          <h3 class="text-base font-semibold text-white">Per-Tunnel Rules</h3>
        </div>

        <div class="text-xs text-surface-500 mb-4">
          Override global rules for specific tunnels. Tunnel rules take priority over global rules.
        </div>

        <!-- Tunnel selector -->
        <div class="mb-4">
          <label class="text-xs text-surface-500 block mb-1.5">Select tunnel</label>
          <select
            v-model="selectedTunnel"
            class="bg-surface-800 border border-surface-700/50 rounded-lg px-3 py-2 text-sm text-white focus:outline-none focus:border-accent-purple/50 w-full"
          >
            <option value="">Choose a tunnel...</option>
            <option v-for="t in tunnels" :key="t.subdomain" :value="t.subdomain">
              {{ t.subdomain }} ({{ t.mode }})
            </option>
          </select>
        </div>

        <!-- Tunnels with existing rules -->
        <div v-if="tunnelsWithRules.length > 0 && !selectedTunnel" class="space-y-2 mb-4">
          <p class="text-xs text-surface-500 font-medium uppercase tracking-wider mb-2">Tunnels with custom rules</p>
          <div
            v-for="sub in tunnelsWithRules"
            :key="sub"
            class="flex items-center gap-3 bg-surface-850 rounded-xl px-3 py-2.5 cursor-pointer hover:bg-surface-800 transition-colors"
            @click="selectedTunnel = sub"
          >
            <span class="text-sm font-semibold text-white">{{ sub }}</span>
            <span
              class="text-[10px] font-bold uppercase px-1.5 py-0.5 rounded"
              :class="ipFilter.tunnelRules[sub].mode === 'allowlist'
                ? 'bg-emerald-500/10 text-emerald-400 ring-1 ring-emerald-500/20'
                : 'bg-accent-purple/10 text-accent-purple-light ring-1 ring-accent-purple/20'"
            >{{ ipFilter.tunnelRules[sub].mode }}</span>
            <span class="text-xs text-surface-500 ml-auto">{{ ipFilter.tunnelRules[sub].rules.length }} rules</span>
          </div>
        </div>

        <!-- Selected tunnel config -->
        <template v-if="selectedTunnel">
          <div class="flex items-center justify-between mb-3">
            <div class="flex items-center gap-2">
              <span class="text-sm font-semibold text-white">{{ selectedTunnel }}</span>
              <select
                class="bg-surface-800 border border-surface-700/50 rounded-lg px-2 py-1 text-xs text-white focus:outline-none focus:border-accent-purple/50"
                :value="selectedTunnelConfig?.mode || 'denylist'"
                @change="emit('setTunnelMode', selectedTunnel, ($event.target as HTMLSelectElement).value as 'allowlist' | 'denylist')"
              >
                <option value="denylist">Denylist</option>
                <option value="allowlist">Allowlist</option>
              </select>
            </div>
            <button
              v-if="selectedTunnelConfig"
              class="text-xs text-red-400 hover:text-red-300 transition-colors"
              @click="emit('removeTunnelFilter', selectedTunnel); selectedTunnel = ''"
            >
              Remove all rules
            </button>
          </div>

          <!-- Tunnel rules list -->
          <div class="space-y-2 mb-4 max-h-[200px] overflow-auto" v-if="selectedTunnelConfig && selectedTunnelConfig.rules.length > 0">
            <div
              v-for="rule in selectedTunnelConfig.rules"
              :key="rule.id"
              class="flex items-center gap-3 bg-surface-850 rounded-xl px-3 py-2.5 group"
            >
              <span
                class="text-[10px] font-bold uppercase px-1.5 py-0.5 rounded"
                :class="actionBadge(rule.action)"
              >{{ rule.action }}</span>
              <span class="text-sm font-mono text-white flex-1 truncate">{{ rule.ip }}</span>
              <span v-if="rule.note" class="text-xs text-surface-500 truncate max-w-[100px]" :title="rule.note">{{ rule.note }}</span>
              <button
                class="opacity-0 group-hover:opacity-100 transition-opacity text-surface-500 hover:text-red-400"
                @click="emit('removeTunnelRule', selectedTunnel, rule.id)"
                title="Remove rule"
              >
                <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
                  <line x1="18" y1="6" x2="6" y2="18" /><line x1="6" y1="6" x2="18" y2="18" />
                </svg>
              </button>
            </div>
          </div>
          <div v-else-if="selectedTunnelConfig?.rules.length === 0 || !selectedTunnelConfig" class="text-center py-4 mb-4">
            <p class="text-surface-500 text-sm">No rules for this tunnel</p>
            <p class="text-surface-600 text-xs mt-1">Global rules will apply</p>
          </div>

          <!-- Add tunnel rule form -->
          <div class="border-t border-surface-700/30 pt-4">
            <div class="flex items-end gap-2">
              <div class="flex-1">
                <label class="text-xs text-surface-500 block mb-1.5">IP / CIDR</label>
                <input
                  v-model="tunnelNewIp"
                  type="text"
                  placeholder="10.0.0.0/8"
                  class="bg-surface-800 border border-surface-700/50 rounded-lg px-3 py-2 text-sm text-white placeholder-surface-600 focus:outline-none focus:border-accent-purple/50 focus:ring-1 focus:ring-accent-purple/20 w-full transition-colors font-mono"
                  @keyup.enter="handleAddTunnelRule"
                />
              </div>
              <div class="w-24">
                <label class="text-xs text-surface-500 block mb-1.5">Action</label>
                <select
                  v-model="tunnelNewAction"
                  class="bg-surface-800 border border-surface-700/50 rounded-lg px-3 py-2 text-sm text-white focus:outline-none focus:border-accent-purple/50 w-full"
                >
                  <option value="deny">Deny</option>
                  <option value="allow">Allow</option>
                </select>
              </div>
              <div class="flex-1">
                <label class="text-xs text-surface-500 block mb-1.5">Note</label>
                <input
                  v-model="tunnelNewNote"
                  type="text"
                  placeholder="Optional"
                  class="bg-surface-800 border border-surface-700/50 rounded-lg px-3 py-2 text-sm text-white placeholder-surface-600 focus:outline-none focus:border-accent-purple/50 focus:ring-1 focus:ring-accent-purple/20 w-full transition-colors"
                  @keyup.enter="handleAddTunnelRule"
                />
              </div>
              <button
                class="bg-cyan-600 hover:bg-cyan-600/80 text-white rounded-lg px-4 py-2 text-sm font-medium transition-colors shrink-0"
                @click="handleAddTunnelRule"
                :disabled="!tunnelNewIp.trim()"
              >
                Add
              </button>
            </div>
          </div>
        </template>

        <!-- No tunnel selected -->
        <div v-if="!selectedTunnel && tunnelsWithRules.length === 0" class="text-center py-6">
          <p class="text-surface-500 text-sm">Select a tunnel to configure rules</p>
          <p class="text-surface-600 text-xs mt-1" v-if="tunnels.length === 0">No active tunnels</p>
        </div>
      </div>
    </div>

    <!-- Help section -->
    <div class="card p-5 mt-6">
      <div class="flex items-center gap-3 mb-4">
        <div class="w-9 h-9 rounded-xl bg-accent-gold/10 flex items-center justify-center">
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#f59e0b" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
            <circle cx="12" cy="12" r="10" /><line x1="12" y1="16" x2="12" y2="12" /><line x1="12" y1="8" x2="12.01" y2="8" />
          </svg>
        </div>
        <h3 class="text-base font-semibold text-white">IP Filter Reference</h3>
      </div>

      <div class="grid grid-cols-1 md:grid-cols-3 gap-4">
        <div class="bg-surface-850 rounded-xl p-4">
          <p class="text-xs text-surface-500 mb-2 font-medium uppercase tracking-wider">Exact IP</p>
          <code class="text-sm font-mono text-accent-purple-light">192.168.1.1</code>
          <p class="text-xs text-surface-600 mt-1.5">Matches a single IP address</p>
        </div>
        <div class="bg-surface-850 rounded-xl p-4">
          <p class="text-xs text-surface-500 mb-2 font-medium uppercase tracking-wider">CIDR Range</p>
          <code class="text-sm font-mono text-accent-purple-light">10.0.0.0/8</code>
          <p class="text-xs text-surface-600 mt-1.5">Matches all IPs in the network range</p>
        </div>
        <div class="bg-surface-850 rounded-xl p-4">
          <p class="text-xs text-surface-500 mb-2 font-medium uppercase tracking-wider">Wildcard</p>
          <code class="text-sm font-mono text-accent-purple-light">192.168.*.*</code>
          <p class="text-xs text-surface-600 mt-1.5">Use * to match any segment</p>
        </div>
      </div>

      <div class="mt-4 bg-surface-850 rounded-xl p-4">
        <p class="text-xs text-surface-500 mb-2 font-medium uppercase tracking-wider">Load from file</p>
        <code class="text-sm font-mono text-accent-purple-light">PGATE_IP_FILTER_FILE=./rules.json pnpm start</code>
        <p class="text-xs text-surface-600 mt-1.5">Load rules from a JSON configuration file on server startup</p>
      </div>
    </div>
  </div>
</template>
