/** Settings > Dictation > Output: what happens to the words once you stop. */
import type { PasteMethod } from '../../../shared/dictation/settings'
import { Segmented, Switch } from '../ui'
import { useDictationSettings } from './dictationHooks'
import { Card, KRow, Page, Sec } from './kit'

export function DictationOutputTab() {
  const { d, set } = useDictationSettings()
  return (
    <Page title="Output" sub="What happens to the words once you stop.">
      <Sec>Pasting</Sec>
      <Card>
        <KRow title="Paste with" hint="Terminals use Ctrl+Shift+V. Auto picks the right one for the app in front.">
          <Segmented<PasteMethod>
            value={d.pasteMethod}
            onChange={(pasteMethod) => set({ pasteMethod })}
            options={[
              { value: 'auto', label: 'Auto' },
              { value: 'ctrl-v', label: 'Ctrl V' },
              { value: 'ctrl-shift-v', label: 'Ctrl Shift V' }
            ]}
          />
        </KRow>
        <KRow title="Restore my clipboard" hint="Puts back whatever you had copied once the text is pasted.">
          <Switch checked={d.restoreClipboard} onChange={(restoreClipboard) => set({ restoreClipboard })} label="Restore my clipboard" />
        </KRow>
        <KRow title="Keep in clipboard history" hint="Shows what you dictated in Win+V. It is not synced to the cloud.">
          <Switch checked={d.keepInHistory} onChange={(keepInHistory) => set({ keepInHistory })} label="Keep in clipboard history" />
        </KRow>
        <KRow title="Press Enter after pasting" hint="Sends the message in a chat box, for example.">
          <Switch checked={d.autoSubmit} onChange={(autoSubmit) => set({ autoSubmit })} label="Press Enter after pasting" />
        </KRow>
      </Card>

      <Sec>Text</Sec>
      <Card>
        <KRow title="Remove filler words" hint="Takes out “um” and “uh”. English models only.">
          <Switch checked={d.removeFillers} onChange={(removeFillers) => set({ removeFillers })} label="Remove filler words" />
        </KRow>
      </Card>

      <Sec>Pill</Sec>
      <Card>
        <KRow title="Show the pill" hint="The small bar near the bottom of the screen that shows your words as you speak.">
          <Switch checked={d.showPill} onChange={(showPill) => set({ showPill })} label="Show the pill" />
        </KRow>
      </Card>

      <Sec>Memory</Sec>
      <Card>
        <KRow title="Free the model after" hint="How long it stays loaded after you stop. Shorter frees memory sooner; longer starts faster.">
          <Segmented<number>
            value={d.idleUnloadMinutes}
            onChange={(idleUnloadMinutes) => set({ idleUnloadMinutes })}
            options={[
              { value: 1, label: '1 min' },
              { value: 2, label: '2 min' },
              { value: 5, label: '5 min' },
              { value: 15, label: '15 min' },
              { value: 60, label: '1 hour' }
            ]}
          />
        </KRow>
      </Card>
    </Page>
  )
}
