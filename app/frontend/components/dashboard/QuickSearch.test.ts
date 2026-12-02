import { afterEach, describe, expect, it, vi } from 'vitest'
import { flushPromises, mount } from '@vue/test-utils'
import QuickSearch from './QuickSearch.vue'
import { useNotificationLink } from '@/composables/useNotificationLink'

afterEach(() => {
  vi.useRealTimers()
  vi.unstubAllGlobals()
})

const results = {
  agents: [],
  pullRequests: [{ id: 'acme/app#7', title: 'Add caption uploads', meta: 'app#7 · dana', link: '/github?pr=acme%2Fapp%237' }],
  tickets: [{ id: 'APP-1', title: 'Video player freezes', meta: 'APP-1 · To Do', link: '/jira?ticket=APP-1' }],
}

describe('QuickSearch', () => {
  it('searches as you type, groups the results and opens the chosen one in a drawer', async () => {
    vi.useFakeTimers()
    const fetch = vi.fn(async () => new Response(JSON.stringify(results), { status: 200 }))
    vi.stubGlobal('fetch', fetch)
    const search = mount(QuickSearch, { attachTo: document.body })

    await search.find('input').setValue('caption')
    await vi.advanceTimersByTimeAsync(250)
    await flushPromises()

    expect(fetch).toHaveBeenCalledWith('/api/search?q=caption', expect.anything())
    expect(search.findAll('[role="listbox"] h4').map((h) => h.text())).toEqual(['Pull requests', 'Tickets'])

    await search.find('input').trigger('keydown', { key: 'ArrowDown' })
    await search.find('input').trigger('keydown', { key: 'Enter' })
    expect(useNotificationLink().linked.value).toEqual({ type: 'ticket', key: 'APP-1', notificationId: undefined })
    search.unmount()
  })

  it("doesn't search a single character", async () => {
    vi.useFakeTimers()
    const fetch = vi.fn()
    vi.stubGlobal('fetch', fetch)
    const search = mount(QuickSearch)

    await search.find('input').setValue('c')
    await vi.advanceTimersByTimeAsync(250)

    expect(fetch).not.toHaveBeenCalled()
  })
})
