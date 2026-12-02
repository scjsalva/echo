<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { PhMagnifyingGlass } from '@phosphor-icons/vue'
import SourceBadge from '@/components/ui/SourceBadge.vue'
import { useNotificationLink } from '@/composables/useNotificationLink'
import { request } from '@/lib/api'
import type { JiraTicket } from '@/types/dashboard'

interface Result { id: string; title: string; meta: string; link: string; summary?: string; expected?: string; ticket?: JiraTicket }
interface Results { agents: Result[]; pullRequests: Result[]; tickets: Result[]; work: Result[] }

const DEBOUNCE_MS = 200
const MIN_LENGTH = 2

const open = ref(false)
const query = ref('')
const results = ref<Results | null>(null)
const picks = ref<Result[]>([])
// A live search of all of Jira, for what isn't synced; asked for per query.
const jira = ref<{ query: string; rows: Result[] | null; error?: string } | null>(null)
const SEARCH_JIRA: Result = { id: 'search-jira', title: '', meta: '', link: '' }
const active = ref(0)
const input = ref<HTMLInputElement>()
const { linked, openLink } = useNotificationLink()

const groups = computed(() =>
  (results.value
    ? [
        { label: 'Agents', badge: 'Agent', tone: 'default' as const, rows: results.value.agents },
        { label: 'Pull requests', badge: 'PR', tone: 'default' as const, rows: results.value.pullRequests },
        { label: 'Tickets', badge: 'Jira', tone: 'jira' as const, rows: results.value.tickets },
        { label: 'Find me work', badge: 'Jira', tone: 'jira' as const, rows: results.value.work },
        { label: 'From all of Jira', badge: 'Jira', tone: 'jira' as const, rows: jira.value?.rows ?? [] },
      ]
    : [{ label: 'Pick up next', badge: 'Jira', tone: 'jira' as const, rows: picks.value }]
  ).filter((group) => group.rows.length),
)
const offerJira = computed(() => Boolean(results.value) && !jira.value)
const rows = computed(() => [...groups.value.flatMap((group) => group.rows), ...(offerJira.value ? [SEARCH_JIRA] : [])])

let timer: ReturnType<typeof setTimeout> | undefined
let latest = 0
watch(query, (value) => {
  clearTimeout(timer)
  jira.value = null
  if (value.trim().length < MIN_LENGTH) {
    latest++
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
  }, DEBOUNCE_MS)
})
onBeforeUnmount(() => clearTimeout(timer))

// Before you type, Find me work's top picks, fresh each time it opens.
async function loadPicks() {
  const found = await request<Results>('GET', '/api/search?q=').catch(() => null)
  picks.value = found?.work ?? []
  if (!results.value) active.value = 0
}

async function show() {
  open.value = true
  loadPicks()
  await nextTick()
  input.value?.focus()
}

// What you searched stays for next time, e.g. to try another result after opening one.
function close() {
  open.value = false
}

// ⌘K (Ctrl+K off a Mac) opens it from anywhere on the page, and closes it again.
const MAC = /Mac|iPhone|iPad/.test(navigator.platform)
const SHORTCUT = MAC ? '⌘K' : 'Ctrl K'
function shortcut(event: KeyboardEvent) {
  if (event.key.toLowerCase() !== 'k' || !(MAC ? event.metaKey : event.ctrlKey)) return
  event.preventDefault()
  if (open.value) close()
  else show()
}
onMounted(() => document.addEventListener('keydown', shortcut))
onBeforeUnmount(() => document.removeEventListener('keydown', shortcut))

async function searchJira() {
  const asked = query.value.trim()
  jira.value = { query: asked, rows: null }
  try {
    const { items } = await request<{ items: JiraTicket[] }>('GET', `/api/jira/search?${new URLSearchParams({ q: asked })}`)
    if (jira.value?.query !== asked) return
    jira.value = {
      query: asked,
      rows: items.map((t) => ({ id: `jira-${t.key}`, title: t.title, meta: [t.key, t.status].filter(Boolean).join(' · '), link: '', ticket: t })),
    }
    active.value = Math.max(rows.value.findIndex((row) => row.ticket), 0)
  } catch (error) {
    if (jira.value?.query !== asked) return
    jira.value = { query: asked, rows: [], error: error instanceof Error ? error.message : String(error) }
  }
}

// Tickets from Jira's search aren't synced, so the drawer is handed the ticket itself.
function choose(row: Result) {
  if (row === SEARCH_JIRA) return searchJira()
  close()
  if (row.ticket) linked.value = { type: 'ticket', key: row.ticket.key, ticket: row.ticket }
  else openLink(row.link)
}

function move(step: number) {
  if (rows.value.length) active.value = (active.value + step + rows.value.length) % rows.value.length
}
</script>

<template>
  <div>
    <button
      type="button"
      class="flex h-9 items-center gap-2 rounded-lg border border-line bg-surface px-2.5 text-[12.5px] text-faint hover:border-accent/50 hover:text-muted sm:w-52"
      :aria-label="`Search agents, PRs and tickets (${SHORTCUT})`"
      aria-haspopup="dialog"
      data-shortcut="/"
      @click="show"
    >
      <PhMagnifyingGlass :size="14" />
      <span class="hidden flex-1 text-left sm:inline">Search</span>
      <kbd class="hidden rounded border border-line px-1 font-sans text-[11px] sm:inline">{{ SHORTCUT }}</kbd>
    </button>

    <Teleport to="body">
      <Transition enter-active-class="transition-opacity duration-200 ease-out" enter-from-class="opacity-0" leave-active-class="transition-opacity duration-150 ease-in" leave-to-class="opacity-0">
        <div v-if="open" class="fixed inset-0 z-50 bg-black/50 backdrop-blur-sm" @click="close" />
      </Transition>
      <Transition
        enter-active-class="transition duration-200 ease-out"
        enter-from-class="scale-95 opacity-0"
        leave-active-class="transition duration-150 ease-in"
        leave-to-class="scale-95 opacity-0"
      >
        <div
          v-if="open"
          role="dialog"
          aria-modal="true"
          aria-label="Search"
          class="fixed inset-x-4 top-[15vh] z-50 mx-auto max-w-xl overflow-hidden rounded-xl border border-line bg-surface shadow-2xl"
          @keydown.esc="close"
        >
          <label class="flex items-center gap-3 border-b border-line px-4 py-3.5">
            <PhMagnifyingGlass :size="18" class="text-faint" />
            <input
              ref="input"
              v-model="query"
              type="search"
              placeholder="Search agents, PRs and tickets…"
              aria-label="Search agents, PRs and tickets"
              class="min-w-0 flex-1 bg-transparent text-[15px] outline-none placeholder:text-faint [&::-webkit-search-cancel-button]:hidden"
              @keydown.down.prevent="move(1)"
              @keydown.up.prevent="move(-1)"
              @keydown.enter.prevent="rows[active] && choose(rows[active])"
            />
          </label>
          <div role="listbox" aria-label="Search results" class="max-h-[60vh] overflow-y-auto p-2">
            <p v-if="!results && !picks.length" class="px-3 py-3 text-[13px] text-faint">Agents by title and summary, PRs and tickets by title and description.</p>
            <p v-else-if="results && !groups.length && !jira?.rows?.length" class="px-3 py-3 text-[13px] text-faint">No matches among what Echo has synced.</p>
            <section v-for="group in groups" :key="group.label" :aria-label="group.label" class="mb-1">
              <h4 class="px-3 pt-2 pb-1.5 font-mono text-[11px] tracking-[0.1em] text-faint uppercase">{{ group.label }}</h4>
              <button
                v-for="row in group.rows"
                :key="row.id"
                type="button"
                role="option"
                :aria-selected="rows[active] === row"
                :class="['grid w-full grid-cols-[auto_minmax(0,1fr)] items-start gap-2.5 rounded-md px-3 py-2 text-left', rows[active] === row ? 'bg-subtle' : 'hover:bg-subtle']"
                @mouseenter="active = rows.indexOf(row)"
                @click="choose(row)"
              >
                <SourceBadge :tone="group.tone">{{ group.badge }}</SourceBadge>
                <span class="grid min-w-0 gap-0.5">
                  <span class="truncate text-[13.5px] font-medium">{{ row.title }}</span>
                  <span class="truncate text-[12px] text-muted">{{ row.meta }}</span>
                  <span v-if="row.summary" class="line-clamp-2 text-[12px] text-muted">{{ row.summary }}</span>
                  <span v-if="row.expected" class="truncate text-[12px] text-faint">Next: {{ row.expected }}</span>
                </span>
              </button>
            </section>
            <p v-if="jira && !jira.rows" class="px-3 py-2 text-[13px] text-faint">Searching Jira…</p>
            <p v-else-if="jira?.error" class="px-3 py-2 text-[13px] text-bad">Couldn't search Jira: {{ jira.error }}</p>
            <p v-else-if="jira && !jira.rows?.length" class="px-3 py-2 text-[13px] text-faint">Jira has nothing matching “{{ jira.query }}” either.</p>
            <button
              v-if="offerJira"
              type="button"
              role="option"
              :aria-selected="rows[active] === SEARCH_JIRA"
              :class="['flex w-full items-center gap-2.5 rounded-md px-3 py-2 text-left text-[13px] text-muted', rows[active] === SEARCH_JIRA ? 'bg-subtle' : 'hover:bg-subtle']"
              @mouseenter="active = rows.indexOf(SEARCH_JIRA)"
              @click="choose(SEARCH_JIRA)"
            >
              <PhMagnifyingGlass :size="14" /> Search all of Jira for “{{ query.trim() }}”
            </button>
            <a v-if="!results && picks.length" href="/jira/work" class="block px-3 pt-1 pb-2 text-[12.5px] text-accent hover:underline">See everything that's up for grabs →</a>
          </div>
        </div>
      </Transition>
    </Teleport>
  </div>
</template>
