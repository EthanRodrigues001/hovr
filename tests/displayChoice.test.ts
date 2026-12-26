import { describe, expect, it } from 'vitest'
import { planDisplayChoice, type DisplayInfo } from '../electron/main/geometry'

const wa = (x: number): DisplayInfo['workArea'] => ({ x, y: 0, width: 1920, height: 1080 })
const primary: DisplayInfo = { id: 1, workArea: wa(0), scaleFactor: 1, isPrimary: true }
const second: DisplayInfo = { id: 2, workArea: wa(1920), scaleFactor: 1 }
const saved = { savedId: 2, savedWorkArea: wa(1920), savedScaleFactor: 1 }

describe('planDisplayChoice', () => {
  it('keeps the saved choice when the chosen monitor is temporarily gone (falls back to primary)', () => {
    const plan = planDisplayChoice([primary], saved, primary)
    expect(plan).toEqual({ fellBack: true }) // nothing to persist: the choice survives
  })

  it('does nothing once the monitor is back', () => {
    expect(planDisplayChoice([primary, second], saved, second)).toEqual({ fellBack: false })
  })

  it('re-saves the fingerprint when the id was renumbered but the geometry matches', () => {
    const renumbered: DisplayInfo = { ...second, id: 7 }
    const plan = planDisplayChoice([primary, renumbered], saved, renumbered)
    expect(plan.persist).toMatchObject({ stickDisplayId: 7 })
    expect(plan.fellBack).toBe(false)
  })

  it('fills in a missing fingerprint for an existing choice', () => {
    const plan = planDisplayChoice([primary, second], { savedId: 2 }, second)
    expect(plan.persist).toMatchObject({ stickDisplayId: 2, stickDisplayScaleFactor: 1 })
  })

  it('ignores a notch with no saved choice', () => {
    expect(planDisplayChoice([primary], {}, primary)).toEqual({ fellBack: false })
  })
})
