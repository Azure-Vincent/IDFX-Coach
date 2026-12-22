import type { Settings } from '../core/types'

export function SettingsView({ settings, version, onChange }: { settings: Settings; version: string; onChange: (s: Settings) => void }) {
  return <div className="page"><h1>Settings</h1>
    <fieldset className="chips"><legend>Theme</legend>{([['system', 'Match Windows'], ['light', 'Light'], ['dark', 'Dark']] as const).map(([v, l]) =>
      <label key={v}><input type="radio" name="theme" checked={settings.theme === v} onChange={() => onChange({ ...settings, theme: v })} />{l}</label>)}</fieldset>
    <p><label htmlFor="size">Text size </label><select id="size" value={settings.textScale} onChange={e => onChange({ ...settings, textScale: Number(e.target.value) })}>
      {[[0.9, 'Smaller'], [1, 'Standard'], [1.2, 'Large'], [1.4, 'Larger'], [1.6, 'Largest']].map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select></p>
    <p className="soft">Version {version}. IDFX Coach works offline and sends nothing. It is not affiliated with CIDQ, and its questions are original, not real exam items.</p></div>
}
