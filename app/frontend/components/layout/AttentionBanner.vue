<script setup lang="ts">
import { ref } from 'vue'
import { PhCheck, PhCopy, PhWarningCircle } from '@phosphor-icons/vue'
import type { ShellProps } from '@/types/dashboard'

defineProps<{ items: NonNullable<ShellProps['attention']> }>()

const copied = ref<string | null>(null)
async function copy(command: string) {
  await navigator.clipboard.writeText(command)
  copied.value = command
  setTimeout(() => (copied.value = null), 1500)
}
</script>

<template>
  <section v-for="item in items" :key="item.id" role="alert" class="mb-5 flex flex-wrap items-center gap-x-3 gap-y-2 rounded-xl border border-warn/40 bg-warn-soft px-4 py-3">
    <PhWarningCircle :size="18" weight="duotone" class="text-warn" />
    <p class="min-w-0 flex-1 text-[13.5px]">
      <strong class="font-semibold">{{ item.title }}.</strong>
      {{ item.message }}
    </p>
    <button v-if="item.command" type="button" class="flex items-center gap-1.5 rounded-md border border-line bg-surface px-2 py-1 font-mono text-[12px] hover:bg-subtle" :aria-label="`Copy ${item.command}`" @click="copy(item.command)">
      {{ item.command }}
      <component :is="copied === item.command ? PhCheck : PhCopy" :size="13" />
    </button>
  </section>
</template>
