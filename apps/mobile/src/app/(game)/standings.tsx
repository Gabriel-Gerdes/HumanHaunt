import { Notice } from '@/components/Notice';
import { Screen } from '@/components/Screen';
import { StandingsRow } from '@/components/StandingsRow';
import { selectStandingsFor, useAppSnapshot } from '@/state';

import type { ReactNode } from 'react';

export default function StandingsScreen(): ReactNode {
  const snapshot = useAppSnapshot();
  const rows = selectStandingsFor(snapshot);
  const hasHiddenScores = rows.some((row) => row.score === null);
  return (
    <Screen>
      {hasHiddenScores ? (
        <Notice message="The host is keeping exact scores hidden. Rankings still update live." />
      ) : null}
      {rows.map((row) => (
        <StandingsRow
          key={row.teamId}
          claimedTaskCount={row.claimedTaskCount}
          color={row.color}
          isOwnTeam={row.teamId === snapshot.selectedTeamId}
          name={row.name}
          rank={row.rank}
          score={row.score}
        />
      ))}
    </Screen>
  );
}
