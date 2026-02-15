<script setup lang="ts">
import { ref, computed } from "vue";
import type { RequestLog, ReplayResult } from "../stores/tunnels";

const props = defineProps<{
  request: RequestLog;
  replayResult: ReplayResult | null;
  replayLoading: boolean;
}>();

const emit = defineEmits<{
  close: [];
  replay: [requestId: string];
}>();

const activeTab = ref<"request" | "response">("request");

// Decode base64 body to string
function decodeBody(b64: string): string {
  if (!b64) return "";
  try {
    return atob(b64);
  } catch {
    return "(binary data)";
  }
}

// Try to format as JSON
function formatBody(b64: string, headers: Record<string, string>): { text: string; lang: string } {
  const raw = decodeBody(b64);
  if (!raw) return { text: "(empty)", lang: "text" };

  const ct = (headers["content-type"] || headers["Content-Type"] || "").toLowerCase();

  if (ct.includes("json") || (raw.startsWith("{") || raw.startsWith("["))) {
    try {
      const parsed = JSON.parse(raw);
      return { text: JSON.stringify(parsed, null, 2), lang: "json" };
    } catch {
      // not valid JSON
    }
  }

  if (ct.includes("form-urlencoded")) {
    return { text: raw, lang: "form" };
  }

  if (ct.includes("xml") || ct.includes("html")) {
    return { text: raw, lang: "xml" };
  }

  return { text: raw, lang: "text" };
}

const requestBody = computed(() => formatBody(props.request.requestBody, props.request.requestHeaders));
const responseBody = computed(() => formatBody(props.request.responseBody, props.request.responseHeaders));

const replayBody = computed(() => {
  if (!props.replayResult) return null;
  return formatBody(props.replayResult.body, props.replayResult.headers);
});

function formatSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

function statusColor(code: number): string {
  if (code < 300) return "text-emerald-400";
  if (code < 400) return "text-cyan-400";
  if (code < 500) return "text-accent-gold";
  return "text-red-400";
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
  <div class="h-full flex flex-col">
    <!-- Header -->
    <div class="flex items-center justify-between px-5 py-3 border-b border-surface-700/50 shrink-0">
      <div class="flex items-center gap-3 min-w-0">
        <button
          class="text-surface-500 hover:text-white transition-colors shrink-0"
          title="Close inspector"
          @click="emit('close')"
        >
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
            <line x1="18" y1="6" x2="6" y2="18" /><line x1="6" y1="6" x2="18" y2="18" />
          </svg>
        </button>
        <div class="flex items-center gap-2 min-w-0">
          <span class="inline-flex items-center px-2 py-0.5 rounded text-xs font-mono font-medium shrink-0" :class="methodBg(request.method)">{{ request.method }}</span>
          <span class="text-sm font-mono text-white truncate">{{ request.path }}</span>
        </div>
      </div>
      <button
        class="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium transition-all shrink-0"
        :class="replayLoading
          ? 'bg-surface-700 text-surface-500 cursor-wait'
          : 'bg-accent-purple/10 text-accent-purple-light hover:bg-accent-purple/20 ring-1 ring-accent-purple/20'"
        :disabled="replayLoading"
        @click="emit('replay', request.requestId)"
      >
        <svg v-if="!replayLoading" width="12" height="12" viewBox="0 0 24 24" fill="currentColor">
          <polygon points="5 3 19 12 5 21 5 3" />
        </svg>
        <svg v-else class="animate-spin" width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
          <path d="M21 12a9 9 0 1 1-6.219-8.56" />
        </svg>
        {{ replayLoading ? 'Replaying...' : 'Replay' }}
      </button>
    </div>

    <!-- Status bar -->
    <div class="flex items-center gap-3 px-5 py-2 border-b border-surface-800/50 text-xs text-surface-500 shrink-0">
      <span v-if="request.statusCode" :class="statusColor(request.statusCode)" class="font-medium">{{ request.statusCode }}</span>
      <span v-if="request.duration">{{ request.duration }}ms</span>
      <span>{{ formatSize(request.requestBodySize) }} &rarr; {{ formatSize(request.responseBodySize) }}</span>
      <span>from {{ request.clientIp }}</span>
      <span class="text-surface-600">{{ request.subdomain }}</span>
      <span v-if="request.truncated" class="text-accent-gold">truncated</span>
    </div>

    <!-- Tabs -->
    <div class="flex gap-0 border-b border-surface-700/50 shrink-0">
      <button
        class="px-5 py-2.5 text-xs font-medium transition-colors relative"
        :class="activeTab === 'request' ? 'text-accent-purple-light' : 'text-surface-500 hover:text-surface-300'"
        @click="activeTab = 'request'"
      >
        Request
        <div v-if="activeTab === 'request'" class="absolute bottom-0 left-0 right-0 h-0.5 bg-accent-purple"></div>
      </button>
      <button
        class="px-5 py-2.5 text-xs font-medium transition-colors relative"
        :class="activeTab === 'response' ? 'text-accent-purple-light' : 'text-surface-500 hover:text-surface-300'"
        @click="activeTab = 'response'"
      >
        Response
        <div v-if="activeTab === 'response'" class="absolute bottom-0 left-0 right-0 h-0.5 bg-accent-purple"></div>
      </button>
    </div>

    <!-- Content -->
    <div class="flex-1 overflow-auto p-5 space-y-4">
      <!-- Request tab -->
      <template v-if="activeTab === 'request'">
        <!-- Headers -->
        <div>
          <h4 class="text-xs font-medium text-surface-500 uppercase tracking-wider mb-2">Headers</h4>
          <div class="bg-surface-850 rounded-lg overflow-hidden">
            <div
              v-for="(value, key) in request.requestHeaders"
              :key="key"
              class="flex px-3 py-1.5 border-b border-surface-800/50 last:border-0"
            >
              <span class="text-xs font-mono text-accent-purple-light w-48 shrink-0 truncate">{{ key }}</span>
              <span class="text-xs font-mono text-surface-300 truncate">{{ value }}</span>
            </div>
            <div v-if="!request.requestHeaders || Object.keys(request.requestHeaders).length === 0" class="px-3 py-3 text-xs text-surface-500">
              No headers
            </div>
          </div>
        </div>

        <!-- Body -->
        <div>
          <div class="flex items-center gap-2 mb-2">
            <h4 class="text-xs font-medium text-surface-500 uppercase tracking-wider">Body</h4>
            <span class="text-[10px] text-surface-600 font-mono">{{ requestBody.lang }} &middot; {{ formatSize(request.requestBodySize) }}</span>
          </div>
          <div class="bg-surface-850 rounded-lg p-3 overflow-auto max-h-[400px]">
            <pre class="text-xs font-mono text-surface-300 whitespace-pre-wrap break-all">{{ requestBody.text }}</pre>
          </div>
        </div>
      </template>

      <!-- Response tab -->
      <template v-if="activeTab === 'response'">
        <!-- Status -->
        <div class="flex items-center gap-3">
          <span class="text-lg font-bold" :class="statusColor(request.statusCode || 0)">{{ request.statusCode }}</span>
          <span class="text-sm text-surface-500">{{ request.duration }}ms</span>
        </div>

        <!-- Headers -->
        <div>
          <h4 class="text-xs font-medium text-surface-500 uppercase tracking-wider mb-2">Headers</h4>
          <div class="bg-surface-850 rounded-lg overflow-hidden">
            <div
              v-for="(value, key) in request.responseHeaders"
              :key="key"
              class="flex px-3 py-1.5 border-b border-surface-800/50 last:border-0"
            >
              <span class="text-xs font-mono text-accent-purple-light w-48 shrink-0 truncate">{{ key }}</span>
              <span class="text-xs font-mono text-surface-300 truncate">{{ value }}</span>
            </div>
            <div v-if="!request.responseHeaders || Object.keys(request.responseHeaders).length === 0" class="px-3 py-3 text-xs text-surface-500">
              No headers
            </div>
          </div>
        </div>

        <!-- Body -->
        <div>
          <div class="flex items-center gap-2 mb-2">
            <h4 class="text-xs font-medium text-surface-500 uppercase tracking-wider">Body</h4>
            <span class="text-[10px] text-surface-600 font-mono">{{ responseBody.lang }} &middot; {{ formatSize(request.responseBodySize) }}</span>
          </div>
          <div class="bg-surface-850 rounded-lg p-3 overflow-auto max-h-[400px]">
            <pre class="text-xs font-mono text-surface-300 whitespace-pre-wrap break-all">{{ responseBody.text }}</pre>
          </div>
        </div>
      </template>

      <!-- Replay result -->
      <div v-if="replayResult" class="mt-4 border-t border-surface-700/50 pt-4">
        <div class="flex items-center gap-2 mb-2">
          <h4 class="text-xs font-medium text-accent-purple-light uppercase tracking-wider">Replay Result</h4>
          <span class="text-xs font-mono" :class="statusColor(replayResult.statusCode)">{{ replayResult.statusCode }}</span>
          <span v-if="replayResult.duration" class="text-xs text-surface-500">{{ replayResult.duration }}ms</span>
        </div>
        <div v-if="replayBody" class="bg-surface-850 rounded-lg p-3 overflow-auto max-h-[300px]">
          <pre class="text-xs font-mono text-surface-300 whitespace-pre-wrap break-all">{{ replayBody.text }}</pre>
        </div>
      </div>
    </div>
  </div>
</template>
