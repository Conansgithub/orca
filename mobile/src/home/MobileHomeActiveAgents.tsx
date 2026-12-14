import { Fragment, memo, useState } from 'react'
import { Text, View } from 'react-native'
import { agentStatusGroup, type AgentListRow } from '../agents/agent-list-rows'
import { MobileAgentListRows, type AgentListRowHandlers } from '../agents/MobileAgentListRows'
import { ArrivalFade } from '../components/motion/ArrivalFade'
import { AutoHeight } from '../components/motion/AutoHeight'
import { useMobileTranslation } from '../i18n/use-mobile-translation'
import type { HostProfile } from '../host-catalog/host-profile'
import { useReduceMotion } from '../platform/accessibility/use-reduced-motion'
import { type } from '../theme/mobile-theme'
import { useThemedStyles } from '../theme/themed-styles'
import { areStructurallyEqual } from '../worktree/catalog/structural-equality'
import { homeListStylesSheet } from './home-list-styles'
import { MobileHomeSectionHeading } from './MobileHomeSectionHeading'

// Enough to act on without pushing Desktops off the first screen; the Agents tab has the rest.
const ACTIVE_ROWS_SHOWN = 3
// Everything that waits on the user is shown: hiding one is how it gets missed.
const NEEDS_YOU_ROWS_SHOWN = 10
// One per row Active may show: the room a row that hasn't arrived yet keeps.
const RESTING_SLOTS = ['first', 'second', 'third'] as const
// An agent row's text box: its top and bottom padding and the gap between its lines.
const restingRowStyle = { paddingTop: 9, paddingBottom: 10, gap: 3 }
/**
 * Room for one agent row: its three lines (title, one preview line, place) drawn empty in the row's own
 * type, so the room scales with the reader's text size as the row that fills it does. Hidden from
 * screen readers.
 */
function RestingRow() {
  return (
    <View
      style={restingRowStyle}
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
    >
      <Text style={type.rowTitle}> </Text>
      <Text style={type.rowSubtitle}> </Text>
      <Text style={type.meta}> </Text>
    </View>
  )
}

/**
 * Feed's agents, grouped by what they want from the user (fork, Conansgithub/orca): Needs you, Working, then
 * Just done (finished in the last two hours). Each group hides when empty. Before a computer's first read
 * it keeps quiet room under Active for the rows its stored counts expect, so Computers never move when
 * they land; a different count eases the section to size.
 */
export const MobileHomeActiveAgents = memo(function MobileHomeActiveAgents(props: {
  handlers: AgentListRowHandlers
  rows: readonly AgentListRow[]
  doneRows: readonly AgentListRow[]
  /** Rows still expected from computers that haven't read yet. */
  expected: number
  hosts: readonly HostProfile[]
  now: number
  /** No section sits above it. */
  first: boolean
  onSeeAll: () => void
}) {
  const t = useMobileTranslation()
  const styles = useThemedStyles(homeListStylesSheet)
  const reduceMotion = useReduceMotion()
  const needsYou = props.rows.filter((row) => agentStatusGroup(row.dotState) === 'needs-you')
  const working = props.rows.filter((row) => agentStatusGroup(row.dotState) !== 'needs-you')
  const groups = [
    {
      key: 'needs-you',
      title: t('home.activeAgents.needsYou', 'Needs you'),
      rows: needsYou,
      shown: NEEDS_YOU_ROWS_SHOWN
    },
    {
      key: 'working',
      title: t('home.activeAgents.working', 'Working'),
      rows: working,
      shown: ACTIVE_ROWS_SHOWN
    },
    {
      key: 'done',
      title: t('home.activeAgents.justDone', 'Just done'),
      rows: props.doneRows,
      shown: ACTIVE_ROWS_SHOWN
    }
  ].filter((group) => group.rows.length > 0)
  const restingSlots = props.rows.length === 0 ? Math.min(ACTIVE_ROWS_SHOWN, props.expected) : 0
  // Rows that land in kept room fade in; rows Home already had at launch just draw.
  const [arriving] = useState(props.rows.length === 0 && restingSlots > 0)
  // Feed's section wrapper fades the section in and glides its neighbours; this only eases its height.
  return (
    <AutoHeight>
      {restingSlots > 0 ? (
        <>
          <MobileHomeSectionHeading
            flush
            title={t('home.activeAgents.heading', 'Active')}
            aside={t('home.activeAgents.seeAll', 'See all agents')}
            onAsidePress={props.onSeeAll}
            first={props.first}
          />
          <View style={styles.group}>
            {RESTING_SLOTS.slice(0, restingSlots).map((slot) => (
              <Fragment key={slot}>
                {slot !== RESTING_SLOTS[0] ? <View style={styles.separator} /> : null}
                <RestingRow />
              </Fragment>
            ))}
          </View>
        </>
      ) : null}
      {groups.map(({ key, ...group }, index) => (
        <AgentGroup
          key={key}
          {...props}
          {...group}
          first={props.first && restingSlots === 0 && index === 0}
          seeAll={restingSlots === 0 && index === 0}
          animate={arriving && !reduceMotion}
        />
      ))}
    </AutoHeight>
  )
}, areStructurallyEqual)

function AgentGroup(props: {
  title: string
  rows: readonly AgentListRow[]
  shown: number
  // The way to the full list stays on the top group only.
  seeAll: boolean
  animate: boolean
  handlers: AgentListRowHandlers
  hosts: readonly HostProfile[]
  now: number
  /** No section sits above it. */
  first: boolean
  onSeeAll: () => void
}) {
  const t = useMobileTranslation()
  const styles = useThemedStyles(homeListStylesSheet)
  return (
    <>
      <MobileHomeSectionHeading
        flush
        title={props.title}
        count={props.rows.length}
        aside={props.seeAll ? t('home.activeAgents.seeAll', 'See all agents') : undefined}
        onAsidePress={props.seeAll ? props.onSeeAll : undefined}
        first={props.first}
      />
      <View style={styles.group}>
        <ArrivalFade animate={props.animate}>
          <MobileAgentListRows
            rows={props.rows.slice(0, props.shown)}
            footer="workspace"
            nameDesktop={props.hosts.length > 1}
            hosts={props.hosts}
            now={props.now}
            handlers={props.handlers}
            staleStateEmpty
          />
        </ArrivalFade>
      </View>
    </>
  )
}
