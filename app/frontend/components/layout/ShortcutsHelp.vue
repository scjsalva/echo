<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref } from 'vue'
import { HELP_EVENT, PAGES } from '@/lib/shortcuts'

const open = ref(false)
const MAC = /Mac|iPhone|iPad/.test(navigator.platform)

const GROUPS = [
  {
    label: 'Anywhere',
    keys: [
      { keys: [MAC ? '⌘K' : 'Ctrl K', '/'], label: 'Search' },
      { keys: ['n'], label: 'Open notifications' },
      { keys: ['.'], label: 'Away, or back from it' },
      { keys: ['?'], label: 'These shortcuts' },
    ],
  },
  { label: 'Go to', keys: Object.entries(PAGES).map(([key, page]) => ({ keys: [`g ${key}`], label: page.label })) },
  {
    label: 'Lists',
    keys: [
      { keys: ['j', 'k'], label: 'Next and previous' },
      { keys: ['Enter'], label: 'Open' },
      { keys: ['1–9'], label: 'Switch tab' },
      { keys: ['f'], label: 'Filters' },
      { keys: ['Esc'], label: 'Close' },
    ],
  },
  {
    label: 'In a drawer',
    keys: [
      { keys: ['j', 'k'], label: 'Next and previous item in the list' },
      { keys: ['o'], label: 'Open on GitHub or in Jira' },
      { keys: ['r'], label: 'Review the PR' },
      { keys: ['t'], label: "Show the agent's terminal" },
    ],
  },
  {
    label: 'Reviewing a PR',
    keys: [
      { keys: ['j', 'k'], label: 'Next and previous comment' },
      { keys: ['c'], label: 'Commit or uncommit it' },
      { keys: ['e'], label: 'Edit it' },
      { keys: ['a'], label: 'Ask AI about it' },
      { keys: ['w'], label: 'Rewrite it in your words' },
      { keys: ['d'], label: 'Remove it' },
      { keys: ['s'], label: 'Send the review' },
      { keys: [MAC ? '⌘ Enter' : 'Ctrl Enter'], label: 'Save while editing' },
    ],
  },
]

const show = () => (open.value = true)
onMounted(() => window.addEventListener(HELP_EVENT, show))
onBeforeUnmount(() => window.removeEventListener(HELP_EVENT, show))
</script>

<template>
  <Teleport to="body">
    <Transition enter-active-class="transition-opacity duration-200 ease-out" enter-from-class="opacity-0" leave-active-class="transition-opacity duration-150 ease-in" leave-to-class="opacity-0">
      <div v-if="open" class="fixed inset-0 z-50 grid place-items-start bg-black/50 px-4 py-[6vh] backdrop-blur-sm" @click.self="open = false" @keydown.esc="open = false">
        <div role="dialog" aria-modal="true" aria-label="Keyboard shortcuts" tabindex="-1" class="mx-auto grid max-h-[88vh] w-full max-w-3xl gap-4 overflow-y-auto rounded-xl border border-line bg-surface p-5 shadow-2xl" :ref="(el) => (el as HTMLElement | null)?.focus()">
          <h2 class="text-base font-semibold">Keyboard shortcuts</h2>
          <div class="gap-x-10 sm:columns-2">
            <section v-for="group in GROUPS" :key="group.label" class="mb-5 grid break-inside-avoid gap-1.5 last:mb-0">
              <h3 class="font-mono text-[11px] tracking-[0.1em] text-faint uppercase">{{ group.label }}</h3>
              <p v-for="row in group.keys" :key="row.label" class="flex items-center justify-between gap-3 text-[13px]">
                {{ row.label }}
                <span class="flex gap-1">
                  <kbd v-for="key in row.keys" :key="key" class="rounded border border-line bg-subtle px-1.5 font-sans text-[11.5px]">{{ key }}</kbd>
                </span>
              </p>
            </section>
          </div>
        </div>
      </div>
    </Transition>
  </Teleport>
</template>
