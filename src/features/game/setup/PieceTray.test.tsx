import { describe, expect, it, vi } from 'vitest'
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'

import { ARMY_COMPOSITION, RANK_LABEL } from '@/game/constants'
import type { PieceRank } from '@/game/types'
import { PieceTray, TRAY_ORDER } from './PieceTray'

/** A full tray: nothing placed yet. */
function fullCounts(): Record<PieceRank, number> {
  const counts = {} as Record<PieceRank, number>
  for (const rank of TRAY_ORDER) counts[rank] = ARMY_COMPOSITION[rank]
  return counts
}

function renderTray(overrides: Partial<Parameters<typeof PieceTray>[0]> = {}) {
  const onPick = vi.fn()
  render(
    <PieceTray
      color="RED"
      counts={fullCounts()}
      brush={null}
      interactive
      onPick={onPick}
      {...overrides}
    />,
  )
  return { onPick }
}

/** Ranks are found by their accessible name, which carries the count. */
function trayButton(rank: PieceRank): HTMLElement {
  return screen.getByRole('button', { name: new RegExp(`^${RANK_LABEL[rank]},`) })
}

describe('PieceTray', () => {
  it('offers exactly the ranks the ruleset defines', () => {
    renderTray()
    expect(screen.getAllByRole('button')).toHaveLength(Object.keys(ARMY_COMPOSITION).length)
  })

  it('announces how many of a rank are left', () => {
    renderTray()
    // Six privates and one flag: the composition, not a hardcoded guess.
    expect(trayButton('PRIVATE')).toHaveAccessibleName(
      `Private, ${ARMY_COMPOSITION.PRIVATE} of ${ARMY_COMPOSITION.PRIVATE} left to place`,
    )
    expect(trayButton('FLAG')).toHaveAccessibleName('Flag, 1 of 1 left to place')
  })

  it('picks a rank up', async () => {
    const { onPick } = renderTray()
    await userEvent.click(trayButton('SPY'))
    expect(onPick).toHaveBeenCalledWith('SPY')
  })

  it('disables a rank once none are left', async () => {
    const counts = fullCounts()
    counts.FLAG = 0
    const { onPick } = renderTray({ counts })

    const flag = trayButton('FLAG')
    expect(flag).toBeDisabled()

    await userEvent.click(flag)
    expect(onPick).not.toHaveBeenCalled()
  })

  it('marks the held rank as pressed', () => {
    renderTray({ brush: 'MAJOR' })
    expect(trayButton('MAJOR')).toHaveAttribute('aria-pressed', 'true')
    expect(trayButton('CAPTAIN')).toHaveAttribute('aria-pressed', 'false')
  })

  it('locks every rank once the player is no longer editing', () => {
    renderTray({ interactive: false })
    for (const button of screen.getAllByRole('button')) {
      expect(button).toBeDisabled()
    }
  })

  it('reports how much of the army is still unplaced', () => {
    const counts = fullCounts()
    counts.PRIVATE = 0
    renderTray({ counts })
    expect(screen.getByText(`${21 - ARMY_COMPOSITION.PRIVATE} left to place`)).toBeInTheDocument()
  })
})
