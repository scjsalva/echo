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
    expect(document.querySelectorAll('[role="option"]')).toHaveLength(2)
    search.unmount()
  })

  it("doesn't search a single character", async () => {
    vi.useFakeTimers()
    const fetch = vi.fn()
    vi.stubGlobal('fetch', fetch)
    const { search, input } = await openSearch()

    await type(input, 'c')

    expect(fetch).not.toHaveBeenCalled()
    search.unmount()
  })
})
