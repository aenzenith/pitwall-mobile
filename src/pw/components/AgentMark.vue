<script setup lang="ts">
// An agent's mark (`<AgentMark :agent :size>`): Claude's exactly as ClaudeLogo draws it everywhere
// today, Codex's the OpenAI mark, Antigravity's its own; an agent this app doesn't know yet a plain
// dot. `color` goes to any; without it each keeps its own.
import AntigravityLogo from "./AntigravityLogo.vue";
import ClaudeLogo from "./ClaudeLogo.vue";
import OpenAILogo from "./OpenAILogo.vue";
import type { Agent } from "../lib/types";

defineProps<{ agent: Agent; size?: number; color?: string }>();
</script>

<template>
  <OpenAILogo v-if="agent === 'codex'" :size="size ?? 16" v-bind="color ? { color } : {}" />
  <AntigravityLogo v-else-if="agent === 'antigravity'" :size="size ?? 16" v-bind="color ? { color } : {}" />
  <ClaudeLogo v-else-if="agent === 'claude'" :size="size ?? 16" v-bind="color ? { color } : {}" />
  <svg v-else :width="size ?? 16" :height="size ?? 16" viewBox="0 0 16 16" aria-hidden="true"><circle cx="8" cy="8" r="4" :fill="color ?? 'currentColor'" /></svg>
</template>
