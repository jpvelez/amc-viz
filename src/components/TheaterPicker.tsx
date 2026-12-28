import type { Theater } from '../model.ts'

type Props = { theaters: Theater[]; selected: string[]; onChange: (ids: string[]) => void }

// The page title doubles as the picker. Tapping a name goes to that theater; "Compare" adds it to the ones showing.
export function TheaterPicker({ theaters, selected, onChange }: Props) {
  const names = theaters.filter((t) => selected.includes(t.id)).map((t) => t.name)
  const all = selected.length === theaters.length
  const title = all ? 'All theaters' : names.length > 2 ? `${names.length} theaters` : names.join(' + ')
  const close = () => document.getElementById('theater-menu')?.hidePopover()

  return (
    <>
      <h1>
        <button className="theater-title" popoverTarget="theater-menu">
          {title}
          <svg width="12" height="8" viewBox="0 0 12 8" aria-hidden="true"><path d="M1 1.5l5 5 5-5" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" /></svg>
        </button>
      </h1>
      <div id="theater-menu" popover="auto">
        {theaters.map((t) => {
          const on = selected.includes(t.id)
          const only = on && selected.length === 1
          return (
            <div key={t.id} className={`theater-row ${on ? 'on' : ''}`}>
              <button className="go" aria-current={on} onClick={() => { onChange([t.id]); close() }}>
                <strong>{t.name}</strong>
                <small>{t.area}</small>
              </button>
              {only ? (
                <span className="showing">Showing</span>
              ) : (
                <button className="compare" aria-label={`${on ? 'Remove' : 'Compare'} ${t.name}`} onClick={() => onChange(on ? selected.filter((id) => id !== t.id) : [...selected, t.id])}>
                  {on ? 'Remove' : '+ Compare'}
                </button>
              )}
            </div>
          )
        })}
        {!all && <button className="compare-all" onClick={() => { onChange(theaters.map((t) => t.id)); close() }}>Compare all theaters</button>}
      </div>
    </>
  )
}
