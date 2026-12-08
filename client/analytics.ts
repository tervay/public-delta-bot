import { createAnalytics } from '@tervay/analytics'

type Events = {
  filter_toggle: { kind: string; value: string; on: boolean }
  team_search: { found: boolean }
  day_jump: undefined
}

export const analytics = createAnalytics<Events>({
  site: 'frc-registration-changes',
  endpoint: 'https://a.reca.lc/api/e',
})

document.addEventListener('click', (e) => {
  if (!(e.target instanceof Element)) return
  const chip = e.target.closest<HTMLButtonElement>('.chips button')
  if (chip) {
    const [kind, value] = chip.dataset.filter!.split(':')
    analytics.track('filter_toggle', { kind, value, on: chip.getAttribute('aria-pressed') === 'true' })
  }
  if (e.target.closest('.cal a')) analytics.track('day_jump')
})

document.addEventListener('change', (e) => {
  if (!(e.target instanceof HTMLInputElement) || e.target.id !== 'team' || !e.target.value.trim()) return
  analytics.track('team_search', { found: !!document.querySelector('main section:not([hidden])') })
})
