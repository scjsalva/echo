/**
 * Echo's single-key shortcuts, one listener for the whole page. Elements say
 * which key presses them (data-shortcut="f"; data-shortcut-focus to focus
 * rather than click), list rows are data-nav-row for j/k, and a page's tabs are
 * data-shortcut-tabs for 1–9. A key marked data-shortcut-row only acts on the
 * row you've moved to, e.g. a review comment's Commit. Keys are ignored while you type, and the topmost
 * layer wins: an open drawer or menu before the page under it. In a drawer
 * opened from a list, j/k open the next or previous item in that list.
 */
export const PAGES: Record<string, { href: string; label: string }> = {
  o: { href: '/', label: 'Overview' },
  i: { href: '/inbox', label: 'Notifications' },
  h: { href: '/github', label: 'GitHub' },
  j: { href: '/jira', label: 'Jira' },
  a: { href: '/agents', label: 'Agents' },
  l: { href: '/loops', label: 'Loops' },
  w: { href: '/jira/work', label: 'Find me work' },
  s: { href: '/settings', label: 'Settings' },
}

export const HELP_EVENT = 'echo:shortcuts-help'
const SEQUENCE_MS = 1500

const typing = (target: EventTarget | null) =>
  target instanceof HTMLElement && (target.isContentEditable || ['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName))

const visible = (el: Element) => el.getClientRects().length > 0

// Where keys apply: the menu holding focus, else the topmost open drawer or dialog, else the page.
// A drawer or dialog keeps them to itself; a menu lets the page have what it doesn't use.
function layers(): ParentNode[] {
  const popup = document.activeElement?.closest('[role="dialog"]')
  if (popup) return popup.getAttribute('aria-modal') === 'true' ? [popup] : [popup, document]
  const modal = [...document.querySelectorAll('[aria-modal="true"]')].filter(visible).at(-1)
  return modal ? [modal] : [document]
}

function find(selector: string) {
  for (const layer of layers()) {
    const found = [...layer.querySelectorAll<HTMLElement>(selector)].filter(visible)
    if (found.length) return found
  }
  return []
}

// The row that last opened something, by click or Enter, so a drawer it opened can step to its neighbours.
let openedFrom: HTMLElement | null = null
function track(event: Event) {
  const target = event.target instanceof Element ? event.target : null
  if (event.type === 'click') openedFrom = target?.closest<HTMLElement>('[data-nav-row]') ?? null
  else if (typing(target)) openedFrom = null
}

function stepBehind(step: 1 | -1) {
  if (!openedFrom?.isConnected) return false
  const rows = [...document.querySelectorAll<HTMLElement>('[data-nav-row]')].filter((row) => visible(row) && !row.closest('[aria-modal="true"]'))
  const next = rows[rows.indexOf(openedFrom) + step]
  if (!next) return false
  next.click()
  return true
}

// j/k: the next or previous row from the one you're on, or from wherever focus is.
function moveRow(step: 1 | -1) {
  const rows = find('[data-nav-row]')
  if (!rows.length) return stepBehind(step)
  const active = document.activeElement
  const current = rows.findIndex((row) => row === active || row.contains(active))
  let next: number
  if (current >= 0) next = Math.min(Math.max(current + step, 0), rows.length - 1)
  else {
    const after = active && active !== document.body ? rows.findIndex((row) => active.compareDocumentPosition(row) & Node.DOCUMENT_POSITION_FOLLOWING) : 0
    next = after >= 0 ? after : rows.length - 1
  }
  rows[next].focus()
  rows[next].scrollIntoView({ block: 'nearest' })
  return true
}

function pressTab(index: number) {
  const tabs = find('[data-shortcut-tabs]')[0]
  const tab = tabs?.querySelectorAll<HTMLElement>('[role="radio"]')[index]
  tab?.click()
  return Boolean(tab)
}

function press(key: string) {
  const selector = `[data-shortcut=${JSON.stringify(key)}]`
  const row = document.activeElement?.closest('[data-nav-row]')
  const inRow = row ? [...row.querySelectorAll<HTMLElement>(selector)].filter(visible).at(-1) : undefined
  const target = inRow ?? find(selector).filter((el) => !el.hasAttribute('data-shortcut-row')).at(-1)
  if (!target) return false
  if (target.hasAttribute('data-shortcut-focus')) target.focus()
  else target.click()
  return true
}

let waitingForPage = false
let waitTimer: ReturnType<typeof setTimeout> | undefined

function onKey(event: KeyboardEvent) {
  if (event.defaultPrevented || event.metaKey || event.ctrlKey || event.altKey || typing(event.target)) return
  const { key } = event

  if (waitingForPage) {
    waitingForPage = false
    clearTimeout(waitTimer)
    const page = PAGES[key]
    if (page) {
      event.preventDefault()
      location.assign(page.href)
    }
    return
  }

  let handled = true
  if (key === 'g') {
    waitingForPage = true
    waitTimer = setTimeout(() => (waitingForPage = false), SEQUENCE_MS)
  } else if (key === '?') window.dispatchEvent(new Event(HELP_EVENT))
  else if (key === 'j') handled = moveRow(1)
  else if (key === 'k') handled = moveRow(-1)
  else if (/^[1-9]$/.test(key)) handled = pressTab(Number(key) - 1)
  else handled = press(key)
  if (handled) event.preventDefault()
}

let installed = 0
/** Listens for shortcuts while any page shell is mounted; returns how to stop. */
export function installShortcuts() {
  if (installed++ === 0) {
    document.addEventListener('keydown', onKey)
    document.addEventListener('click', track, true)
    document.addEventListener('focusin', track, true)
  }
  return () => {
    if (--installed > 0) return
    document.removeEventListener('keydown', onKey)
    document.removeEventListener('click', track, true)
    document.removeEventListener('focusin', track, true)
    openedFrom = null
  }
}
