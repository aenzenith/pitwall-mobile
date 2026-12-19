<script setup lang="ts">
import Icon from "@pw/components/Icon.vue";
import DeltaMark from "@pw/window/assistant/DeltaMark.vue";
import { t } from "../lib/i18n";
defineProps<{ on: string }>();
defineEmits<{ (e: "go", to: "home" | "projects" | "terminal" | "board" | "delta"): void }>();
</script>
<template>
  <nav class="nav" data-h="seg" data-cut="8">
    <button type="button" :class="{ on: on === 'home' }" :aria-pressed="on === 'home'" @click="$emit('go', 'home')"><Icon name="gauge" :size="20" />{{ t("nav.home") }}</button>
    <button type="button" :class="{ on: on === 'projects' }" :aria-pressed="on === 'projects'" @click="$emit('go', 'projects')"><Icon name="server" :size="20" />{{ t("nav.projects") }}</button>
    <button type="button" :class="{ on: on === 'terminal' }" :aria-pressed="on === 'terminal'" @click="$emit('go', 'terminal')"><Icon name="terminal" :size="20" />{{ t("nav.terminal") }}</button>
    <button type="button" :class="{ on: on === 'board' }" :aria-pressed="on === 'board'" @click="$emit('go', 'board')"><Icon name="board" :size="20" />{{ t("nav.board") }}</button>
    <button type="button" :class="{ on: on === 'delta' }" :aria-pressed="on === 'delta'" @click="$emit('go', 'delta')"><DeltaMark :size="20" />{{ t("nav.delta") }}</button>
  </nav>
</template>
