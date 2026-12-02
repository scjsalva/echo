import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { HELP_EVENT, installShortcuts } from './shortcuts'

let uninstall: () => void
const press = (key: string, target: EventTarget = document.body, extra: KeyboardEventInit = {}) =>
  target.dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true, ...extra }))

beforeEach(() => {
  // jsdom lays nothing out, so everything counts as visible.
  vi.spyOn(Element.prototype, 'getClientRects').mockReturnValue([{}] as unknown as DOMRectList)
  Element.prototype.scrollIntoView = vi.fn()
  uninstall = installShortcuts()
})
afterEach(() => {
  uninstall()
  vi.restoreAllMocks()
  document.body.innerHTML = ''
})

describe('shortcuts', () => {
  it('moves through rows with j and k, starting at the first', () => {
    document.body.innerHTML = '<button data-nav-row id="a"></button><button data-nav-row id="b"></button>'

    press('j')
    expect(document.activeElement?.id).toBe('a')
    press('j')
    press('j')
    expect(document.activeElement?.id).toBe('b')
    press('k')
    expect(document.activeElement?.id).toBe('a')
  })

  it('presses the element marked with the key, preferring an open drawer over the page', () => {
    const page = vi.fn()
    const drawer = vi.fn()
    document.body.innerHTML = '<button data-shortcut="f" id="page"></button><div aria-modal="true"><button data-shortcut="f" id="drawer"></button></div>'
    document.getElementById('page')!.onclick = page
    document.getElementById('drawer')!.onclick = drawer

    press('f')

    expect(drawer).toHaveBeenCalled()
    expect(page).not.toHaveBeenCalled()
  })

  it('in a drawer opened from a list, j and k open the next and previous item', () => {
    document.body.innerHTML = '<button data-nav-row id="a"></button><button data-nav-row id="b"></button><div role="dialog" aria-modal="true"><button id="inside"></button></div>'
    const b = vi.fn()
    document.getElementById('b')!.onclick = b
    document.getElementById('a')!.click()
    document.getElementById('inside')!.focus()

    press('j')

    expect(b).toHaveBeenCalled()
  })

  it("a drawer keeps its keys to itself, while a menu lets the page have the rest", () => {
    const page = vi.fn()
    document.body.innerHTML = '<button data-shortcut="f" id="page"></button><div role="dialog" aria-modal="true"><button id="inside"></button></div>'
    document.getElementById('page')!.onclick = page
    document.getElementById('inside')!.focus()

    press('f')

    expect(page).not.toHaveBeenCalled()
  })

  it("a row's own keys only act on the row you've moved to", () => {
    document.body.innerHTML =
      '<article data-nav-row tabindex="0" id="one"><button data-shortcut="d" data-shortcut-row id="d1"></button></article>' +
      '<article data-nav-row tabindex="0" id="two"><button data-shortcut="d" data-shortcut-row id="d2"></button></article>'
    const [first, second] = [vi.fn(), vi.fn()]
    document.getElementById('d1')!.onclick = first
    document.getElementById('d2')!.onclick = second

    press('d')
    expect(second).not.toHaveBeenCalled()

    press('j')
    press('d')
    expect(first).toHaveBeenCalled()
    expect(second).not.toHaveBeenCalled()
  })

  it('switches tabs with numbers', () => {
    document.body.innerHTML = '<div data-shortcut-tabs><button role="radio" id="one"></button><button role="radio" id="two"></button></div>'
    const second = vi.fn()
    document.getElementById('two')!.onclick = second

    press('2')

    expect(second).toHaveBeenCalled()
  })

  it('goes to a page with g then a letter', () => {
    const assign = vi.fn()
    vi.stubGlobal('location', { ...location, assign })

    press('g')
    press('h')

    expect(assign).toHaveBeenCalledWith('/github')
    vi.unstubAllGlobals()
  })

  it('shows the cheat sheet with ?', () => {
    const shown = vi.fn()
    window.addEventListener(HELP_EVENT, shown)

    press('?', document.body, { shiftKey: true })

    expect(shown).toHaveBeenCalled()
    window.removeEventListener(HELP_EVENT, shown)
  })

  it("ignores keys while you type, or with ⌘, Ctrl or Alt", () => {
    document.body.innerHTML = '<input id="field"><button data-shortcut="f" id="filters"></button>'
    const filters = vi.fn()
    document.getElementById('filters')!.onclick = filters

    press('f', document.getElementById('field')!)
    press('f', document.body, { metaKey: true })

    expect(filters).not.toHaveBeenCalled()
  })
})
