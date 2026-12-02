import { afterEach, describe, expect, it, vi } from 'vitest'
import { flushPromises, mount } from '@vue/test-utils'
import QuickSearch from './QuickSearch.vue'
import { useNotificationLink } from '@/composables/useNotificationLink'

afterEach(() => {
  vi.useRealTimers()
  vi.unstubAllGlobals()
  document.body.innerHTML = ''
})

const results = {
  agents: [],
  pullRequests: [{ id: 'acme/app#7', title: 'Add caption uploads', meta: 'app#7 · dana', link: '/github?pr=acme%2Fapp%237' }],
  tickets: [{ id: 'APP-1', title: 'Video player freezes', meta: 'APP-1 · To Do', link: '/jira?ticket=APP-1' }],
  work: [],
}
const picks = {
  agents: [],
  pullRequests: [],
  tickets: [],
  work: [
    { id: 'APP-3', title: 'Renewals stuck', meta: 'APP-3 · Size S · High', summary: 'Learners never asked to renew', expected: 'Run the one-off', link: '/jira?ticket=APP-3' },
  ],
}

async function openSearch() {
  const search = mount(QuickSearch, { attachTo: document.body })
  await search.find('button').trigger('click')
  await flushPromises()
  const input = document.querySelector<HTMLInputElement>('[role="dialog"] input')!
  return { search, input }
}

async function type(input: HTMLInputElement, text: string) {
  input.value = text
  input.dispatchEvent(new Event('input'))
  await vi.advanceTimersByTimeAsync(250)
  await flushPromises()
}

describe('QuickSearch', () => {
  it('opens as a modal, searches as you type and opens the chosen result in a drawer', async () => {
    vi.useFakeTimers()
    const fetch = vi.fn(async () => new Response(JSON.stringify(results), { status: 200 }))
    vi.stubGlobal('fetch', fetch)
    const { search, input } = await openSearch()
    expect(document.activeElement).toBe(input)

    await type(input, 'caption')

    expect(fetch).toHaveBeenCalledWith('/api/search?q=caption', expect.anything())
    expect([...document.querySelectorAll('[role="listbox"] h4')].map((h) => h.textContent)).toEqual(['Pull requests', 'Tickets'])

    input.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowDown' }))
    input.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter' }))
    await flushPromises()
    expect(useNotificationLink().linked.value).toEqual({ type: 'ticket', key: 'APP-1', notificationId: undefined })
    search.unmount()
  })

  it('opens with the shortcut, and keeps what you searched for next time', async () => {
    vi.useFakeTimers()
    vi.stubGlobal('fetch', vi.fn(async () => new Response(JSON.stringify(results), { status: 200 })))
    const search = mount(QuickSearch, { attachTo: document.body })

    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'k', metaKey: true, ctrlKey: true }))
    await flushPromises()
    const input = document.querySelector<HTMLInputElement>('[role="dialog"] input')!
    await type(input, 'caption')
    document.querySelector<HTMLButtonElement>('[role="option"]')!.click()
    await flushPromises()

    await search.find('button').trigger('click')
    await flushPromises()
    expect(document.querySelector<HTMLInputElement>('[role="dialog"] input')!.value).toBe('caption')
    expect(document.querySelectorAll('[role="option"]')).toHaveLength(3)
    search.unmount()
  })

  it("doesn't search a single character", async () => {
    vi.useFakeTimers()
    const fetch = vi.fn()
    vi.stubGlobal('fetch', fetch)
    const { search, input } = await openSearch()

    await type(input, 'c')

    expect(fetch).not.toHaveBeenCalledWith('/api/search?q=c', expect.anything())
    search.unmount()
  })

  it("searches all of Jira for what isn't synced, and opens it in a drawer", async () => {
    vi.useFakeTimers()
    const ticket = { key: 'APP-9', url: 'https://jira/browse/APP-9', title: 'Old caption bug', type: 'Bug', status: 'Done', category: 'done' }
    const fetch = vi.fn(async (url: string) =>
      new Response(JSON.stringify(url.startsWith('/api/jira/search') ? { items: [ticket], more: false } : { ...results, pullRequests: [], tickets: [] }), { status: 200 }),
    )
    vi.stubGlobal('fetch', fetch)
    const { search, input } = await openSearch()

    await type(input, 'APP-9')
    expect(document.querySelector('[role="listbox"]')!.textContent).toContain('No matches among what Echo has synced.')
    input.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter' }))
    await flushPromises()

    expect(fetch).toHaveBeenCalledWith('/api/jira/search?q=APP-9', expect.anything())
    expect([...document.querySelectorAll('[role="listbox"] h4')].map((h) => h.textContent)).toEqual(['From all of Jira'])
    input.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter' }))
    await flushPromises()
    expect(useNotificationLink().linked.value).toEqual({ type: 'ticket', key: 'APP-9', ticket })
    search.unmount()
  })

  it("offers Find me work's top picks before you type, with what you'd do", async () => {
    vi.stubGlobal('fetch', vi.fn(async () => new Response(JSON.stringify(picks), { status: 200 })))
    const { search, input } = await openSearch()

    expect(document.querySelector('[role="listbox"] h4')!.textContent).toBe('Pick up next')
    expect(document.querySelector('[role="option"]')!.textContent).toContain('Next: Run the one-off')
    expect(document.querySelector('a[href="/jira/work"]')).not.toBeNull()

    input.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter' }))
    await flushPromises()
    expect(useNotificationLink().linked.value).toEqual({ type: 'ticket', key: 'APP-3', notificationId: undefined })
    search.unmount()
  })
})
