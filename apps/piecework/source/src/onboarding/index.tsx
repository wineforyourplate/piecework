import { useEffect } from 'react'
import type { Page } from '@/lib/route'
import { loadPrefs } from './prefs'
import { Tour } from './Tour'
import { PieceReward } from './PieceReward'

// The first-day tour, mounted once in main.tsx. See pods/piecework/plan/onboarding.html.

export { useAskKey } from './ask'
export { FirstDay } from './FirstDay'
export { UpdatesSection, SkillsSection, TourReplay } from './UpdatesSettings'

export function Onboarding({ page, task }: { page: Page; task: string | null }) {
  useEffect(() => void loadPrefs(), [])
  return (
    <>
      <Tour page={page} task={task} />
      <PieceReward />
    </>
  )
}
