<script setup lang="ts">
import { computed, onBeforeUnmount, ref, watch } from 'vue'
import { PhMagnifyingGlass } from '@phosphor-icons/vue'
import SourceBadge from '@/components/ui/SourceBadge.vue'
import { useNotificationLink } from '@/composables/useNotificationLink'
import { request } from '@/lib/api'

interface Result { id: string; title: string; meta: string; link: string }
interface Results { agents: Result[]; pullRequests: Result[]; tickets: Result[] }

const DEBOUNCE_MS = 200
const MIN_LENGTH = 2

const query = ref('')
const results = ref<Results | null>(null)
const open = ref(false)
const active = ref(0)
const { openLink } = useNotificationLink()

const groups = computed(() =>
  results.value
    ? [
        { label: 'Agents', badge: 'Agent', tone: 'default' as const, rows: results.value.agents },
        { label: 'Pull requests', badge: 'PR', tone: 'default' as const, rows: results.value.pullRequests },
        { label: 'Tickets', badge: 'Jira', tone: 'jira' as const, rows: results.value.tickets },
      ].filter((group) => group.rows.length)
    : [],
)
const rows = computed(() => groups.value.flatMap((group) => group.rows))

let timer: ReturnType<typeof setTimeout> | undefined
let latest = 0
watch(query, (value) => {
  clearTimeout(timer)
  if (value.trim().length < MIN_LENGTH) {
    results.value = null
    return
  }
  timer = setTimeout(async () => {
    const asked = ++latest
    const found = await request<Results>('GET', `/api/search?${new URLSearchParams({ q: value })}`).catch(() => null)
    // A slower, older search finishing last doesn't replace the newer one.
    if (asked !== latest) return
    results.value = found
    active.value = 0
    open.value = true
  }, DEBOUNCE_MS)
})
onBeforeUnmount(() => clearTimeout(timer))

function choose(row: Result) {
  open.value = false
  openLink(row.link)
}

function move(step: number) {
  if (!rows.value.length) return
  open.value = true
  active.value = (active.value + step + rows.value.length) % rows.value.length
}
</script>

<template>
  <div class="relative" @focusout="open = false" @focusin="open = Boolean(results)">
    <label class="flex items-center gap-2 rounded-lg border border-line bg-surface px-3 py-2 focus-within:border-accent">
      <PhMagnifyingGlass :size="15" class="text-faint" />
      <input
        v-model="query"
        type="search"
        placeholder="Search agents, PRs and tickets"
        aria-label="Search agents, PRs and tickets"
        class="min-w-0 flex-1 bg-transparent text-[13.5px] outline-none placeholder:text-faint"
        @keydown.down.prevent="move(1)"
        @keydown.up.prevent="move(-1)"
        @keydown.enter.prevent="rows[active] && choose(rows[active])"
        @keydown.esc="open = false"
      />
    </label>
    <div v-if="open && results" role="listbox" aria-label="Search results" class="absolute inset-x-0 top-full z-30 mt-1 max-h-[60vh] overflow-y-auto rounded-lg border border-line bg-surface shadow-xl">
      <p v-if="!rows.length" class="px-4 py-3 text-[13px] text-faint">No matches.</p>
      <section v-for="group in groups" :key="group.label" :aria-label="group.label">
        <h4 class="border-b border-line-soft bg-subtle px-4 py-1.5 text-[11px] font-medium tracking-[0.07em] text-faint uppercase">{{ group.label }}</h4>
        <button
          v-for="row in group.rows"
          :key="row.id"
          type="button"
          role="option"
          :aria-selected="rows[active] === row"
          :class="['grid w-full grid-cols-[auto_minmax(0,1fr)] items-start gap-2.5 border-b border-line-soft px-4 py-2 text-left', rows[active] === row ? 'bg-subtle' : 'hover:bg-subtle']"
          @mousedown.prevent="choose(row)"
        >
          <SourceBadge :tone="group.tone">{{ group.badge }}</SourceBadge>
          <span class="grid min-w-0 gap-0.5">
            <span class="truncate text-[13px] font-medium">{{ row.title }}</span>
            <span class="truncate text-[12px] text-muted">{{ row.meta }}</span>
          </span>
        </button>
      </section>
    </div>
  </div>
</template>
