<script setup lang="ts">
import { ref, computed, onMounted, onUnmounted, watch } from "vue";

export interface DataPoint {
  label: string;
  value: number;
}

const props = defineProps<{
  data: DataPoint[];
  title?: string;
}>();

const periods = ["Hours", "Days", "Weeks"] as const;
const activePeriod = ref<(typeof periods)[number]>("Hours");

const svgWidth = 800;
const svgHeight = 220;
const padding = { top: 20, right: 20, bottom: 30, left: 50 };
const chartW = svgWidth - padding.left - padding.right;
const chartH = svgHeight - padding.top - padding.bottom;

const hoveredIndex = ref<number | null>(null);
const tooltipX = ref(0);
const tooltipY = ref(0);

const maxValue = computed(() => {
  const max = Math.max(...props.data.map((d) => d.value), 1);
  return Math.ceil(max * 1.15);
});

const yTicks = computed(() => {
  const max = maxValue.value;
  const step = max / 4;
  return [0, step, step * 2, step * 3, max].map((v) => Math.round(v));
});

const points = computed(() => {
  const len = props.data.length;
  if (len === 0) return [];
  return props.data.map((d, i) => ({
    x: padding.left + (i / Math.max(len - 1, 1)) * chartW,
    y: padding.top + chartH - (d.value / maxValue.value) * chartH,
    ...d,
  }));
});

const linePath = computed(() => {
  if (points.value.length === 0) return "";
  return points.value
    .map((p, i) => {
      if (i === 0) return `M ${p.x} ${p.y}`;
      const prev = points.value[i - 1];
      const cpx1 = prev.x + (p.x - prev.x) * 0.4;
      const cpx2 = prev.x + (p.x - prev.x) * 0.6;
      return `C ${cpx1} ${prev.y}, ${cpx2} ${p.y}, ${p.x} ${p.y}`;
    })
    .join(" ");
});

const areaPath = computed(() => {
  if (points.value.length === 0) return "";
  const bottom = padding.top + chartH;
  const first = points.value[0];
  const last = points.value[points.value.length - 1];
  return `${linePath.value} L ${last.x} ${bottom} L ${first.x} ${bottom} Z`;
});

const dashedLinePath = computed(() => {
  if (points.value.length === 0) return "";
  // A secondary "projected" dashed line slightly offset
  return points.value
    .map((p, i) => {
      const offsetY = Math.sin(i * 0.8) * 12 - 15;
      const y = Math.max(padding.top, Math.min(padding.top + chartH, p.y + offsetY));
      if (i === 0) return `M ${p.x} ${y}`;
      const prev = points.value[i - 1];
      const prevOffsetY = Math.sin((i - 1) * 0.8) * 12 - 15;
      const prevY = Math.max(padding.top, Math.min(padding.top + chartH, prev.y + prevOffsetY));
      const cpx1 = prev.x + (p.x - prev.x) * 0.4;
      const cpx2 = prev.x + (p.x - prev.x) * 0.6;
      return `C ${cpx1} ${prevY}, ${cpx2} ${y}, ${p.x} ${y}`;
    })
    .join(" ");
});

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  if (bytes < 1024 * 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
  return `${(bytes / (1024 * 1024 * 1024)).toFixed(2)} GB`;
}

function formatTickValue(val: number): string {
  if (val === 0) return "0";
  if (val >= 1024 * 1024 * 1024) return `${(val / (1024 * 1024 * 1024)).toFixed(1)}G`;
  if (val >= 1024 * 1024) return `${(val / (1024 * 1024)).toFixed(0)}M`;
  if (val >= 1024) return `${(val / 1024).toFixed(0)}K`;
  return `${val}`;
}

function onPointHover(index: number, event: MouseEvent) {
  hoveredIndex.value = index;
  const rect = (event.currentTarget as SVGElement).closest("svg")?.getBoundingClientRect();
  if (rect) {
    tooltipX.value = event.clientX - rect.left;
    tooltipY.value = event.clientY - rect.top;
  }
}
</script>

<template>
  <div class="card p-5">
    <!-- Header -->
    <div class="flex items-center justify-between mb-4">
      <h2 class="text-lg font-semibold text-white">{{ title || "Data Transfer" }}</h2>
      <div class="flex items-center bg-surface-800 rounded-lg p-0.5 border border-surface-700/50">
        <button
          v-for="period in periods"
          :key="period"
          class="px-3 py-1 rounded-md text-xs font-medium transition-all duration-200"
          :class="activePeriod === period
            ? 'bg-accent-purple/20 text-accent-purple-light shadow-sm'
            : 'text-surface-500 hover:text-gray-300'"
          @click="activePeriod = period"
        >
          {{ period }}
        </button>
      </div>
    </div>

    <!-- Chart -->
    <div class="relative">
      <svg :viewBox="`0 0 ${svgWidth} ${svgHeight}`" class="w-full h-auto" preserveAspectRatio="xMidYMid meet">
        <defs>
          <!-- Area gradient -->
          <linearGradient id="areaGradient" x1="0%" y1="0%" x2="0%" y2="100%">
            <stop offset="0%" stop-color="#a855f7" stop-opacity="0.3" />
            <stop offset="50%" stop-color="#a855f7" stop-opacity="0.1" />
            <stop offset="100%" stop-color="#a855f7" stop-opacity="0.02" />
          </linearGradient>

          <!-- Line gradient -->
          <linearGradient id="lineGradient" x1="0%" y1="0%" x2="100%" y2="0%">
            <stop offset="0%" stop-color="#7c3aed" />
            <stop offset="50%" stop-color="#a855f7" />
            <stop offset="100%" stop-color="#c084fc" />
          </linearGradient>

          <!-- Glow filter -->
          <filter id="glow">
            <feGaussianBlur stdDeviation="3" result="blur" />
            <feComposite in="SourceGraphic" in2="blur" operator="over" />
          </filter>
        </defs>

        <!-- Grid lines -->
        <g>
          <line
            v-for="tick in yTicks"
            :key="tick"
            :x1="padding.left"
            :y1="padding.top + chartH - (tick / maxValue) * chartH"
            :x2="padding.left + chartW"
            :y2="padding.top + chartH - (tick / maxValue) * chartH"
            stroke="#1c1c24"
            stroke-width="1"
          />
        </g>

        <!-- Y-axis labels -->
        <g>
          <text
            v-for="tick in yTicks"
            :key="'label-' + tick"
            :x="padding.left - 10"
            :y="padding.top + chartH - (tick / maxValue) * chartH + 4"
            text-anchor="end"
            fill="#3a3a48"
            font-size="11"
            font-family="Inter, sans-serif"
          >
            {{ formatTickValue(tick) }}
          </text>
        </g>

        <!-- X-axis labels -->
        <g>
          <text
            v-for="(point, i) in points"
            :key="'x-' + i"
            :x="point.x"
            :y="svgHeight - 5"
            text-anchor="middle"
            fill="#3a3a48"
            font-size="10"
            font-family="Inter, sans-serif"
            v-show="i % Math.max(1, Math.floor(points.length / 12)) === 0"
          >
            {{ point.label }}
          </text>
        </g>

        <!-- Area fill -->
        <path :d="areaPath" fill="url(#areaGradient)" />

        <!-- Dashed projected line -->
        <path
          :d="dashedLinePath"
          fill="none"
          stroke="#f59e0b"
          stroke-width="1.5"
          stroke-dasharray="6 4"
          opacity="0.5"
        />

        <!-- Main line with glow -->
        <path
          :d="linePath"
          fill="none"
          stroke="url(#lineGradient)"
          stroke-width="2.5"
          filter="url(#glow)"
        />

        <!-- Main line crisp -->
        <path
          :d="linePath"
          fill="none"
          stroke="url(#lineGradient)"
          stroke-width="2"
        />

        <!-- Hover points -->
        <g v-for="(point, i) in points" :key="'dot-' + i">
          <circle
            :cx="point.x"
            :cy="point.y"
            r="12"
            fill="transparent"
            class="cursor-pointer"
            @mouseenter="onPointHover(i, $event)"
            @mouseleave="hoveredIndex = null"
          />
          <circle
            v-show="hoveredIndex === i"
            :cx="point.x"
            :cy="point.y"
            r="5"
            fill="#a855f7"
            stroke="#08080a"
            stroke-width="2"
          />
          <!-- Hover vertical line -->
          <line
            v-show="hoveredIndex === i"
            :x1="point.x"
            :y1="padding.top"
            :x2="point.x"
            :y2="padding.top + chartH"
            stroke="#a855f7"
            stroke-width="1"
            stroke-dasharray="3 3"
            opacity="0.3"
          />
        </g>
      </svg>

      <!-- Tooltip -->
      <Transition name="fade">
        <div
          v-if="hoveredIndex !== null && points[hoveredIndex]"
          class="absolute pointer-events-none bg-surface-800 border border-surface-600 rounded-lg px-3 py-2 shadow-lg z-10"
          :style="{ left: tooltipX + 'px', top: (tooltipY - 60) + 'px', transform: 'translateX(-50%)' }"
        >
          <div class="text-xs text-surface-500">{{ points[hoveredIndex].label }}</div>
          <div class="text-sm font-semibold text-accent-purple-light">{{ formatBytes(points[hoveredIndex].value) }}</div>
        </div>
      </Transition>
    </div>
  </div>
</template>

<style scoped>
.fade-enter-active,
.fade-leave-active {
  transition: opacity 0.15s ease;
}
.fade-enter-from,
.fade-leave-to {
  opacity: 0;
}
</style>
