import { describe, expect, it, vi } from 'vitest'
import { mount } from '@vue/test-utils'
import AttentionBanner from './AttentionBanner.vue'

describe('AttentionBanner', () => {
  it('says what needs fixing and copies the command to run', async () => {
    const writeText = vi.fn(async () => undefined)
    Object.assign(navigator, { clipboard: { writeText } })
    const banner = mount(AttentionBanner, {
      props: { items: [
        { id: 'jira', title: 'Jira is signed out', message: 'Jira sync is failing because the sign-in expired.', command: 'acli jira auth login --web' },
        { id: 'restart', title: "Echo can't restart", message: 'A fresh copy of Echo didn’t start.', command: null },
      ] },
    })

    expect(banner.findAll('[role="alert"]').map((a) => a.text())).toEqual([
      'Jira is signed out. Jira sync is failing because the sign-in expired.acli jira auth login --web',
      "Echo can't restart. A fresh copy of Echo didn’t start.",
    ])
    await banner.find('button').trigger('click')
    expect(writeText).toHaveBeenCalledWith('acli jira auth login --web')
  })
})
