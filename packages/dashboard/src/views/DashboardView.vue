<script setup lang="ts">
import type { TunnelInfo, RequestLog, Stats } from "../stores/tunnels";
import StatsCards from "../components/Stats.vue";
import DataChart from "../components/DataChart.vue";
import TunnelList from "../components/TunnelList.vue";
import RequestLogTable from "../components/RequestLog.vue";

defineProps<{
  tunnels: TunnelInfo[];
  selectedSubdomain: string | null;
  logs: RequestLog[];
  stats: Stats;
}>();

const emit = defineEmits<{
  selectTunnel: [subdomain: string];
}>();
</script>

<template>
  <div>
    <!-- Stats row -->
    <StatsCards
      :active-tunnels="stats.activeTunnels"
      :active-http-tunnels="stats.activeHttpTunnels"
      :active-tcp-tunnels="stats.activeTcpTunnels"
      :total-requests="stats.totalRequests"
      :total-connections="stats.totalConnections"
      :bandwidth-in="stats.bandwidthIn"
      :bandwidth-out="stats.bandwidthOut"
      :uptime="stats.uptime"
    />

    <!-- Chart -->
    <div class="mb-6">
      <DataChart :data="stats.bandwidthHistory" title="Data Transfer" />
    </div>

    <!-- Two-column layout -->
    <div class="grid grid-cols-1 xl:grid-cols-5 gap-6">
      <div class="xl:col-span-3">
        <TunnelList
          :tunnels="tunnels"
          :selected="selectedSubdomain"
          @select="emit('selectTunnel', $event)"
        />
      </div>
      <div class="xl:col-span-2">
        <RequestLogTable :logs="logs" :subdomain="selectedSubdomain" />
      </div>
    </div>
  </div>
</template>
