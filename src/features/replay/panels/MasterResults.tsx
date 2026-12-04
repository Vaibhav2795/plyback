import { ButtonLink } from '@/components/ui/Button';
import text from '@/components/ui/text.module.css';
import type { MasterGame, MasterPosition } from '@/lib/api/explorer';
import { ResultSplit } from './ResultSplit';
import styles from './Explorer.module.css';

const score = (winner?: string) => (winner === 'white' ? '1-0' : winner === 'black' ? '0-1' : '½-½');

function NotableGames({ games }: { games: MasterGame[] }) {
  if (!games.length) return null;
  return (
    <div>
      <p className={styles.section}>Notable games</p>
      <div className={styles.list}>
        {games.map((game) => (
          <ButtonLink key={game.id} className={styles.master} href={`https://lichess.org/${game.id}`} target="_blank" rel="noopener">
            {game.white.name} ({game.white.rating}) – {game.black.name} ({game.black.rating})
            <span style={{ marginLeft: 'auto' }} className={text.mute}>
              {score(game.winner ?? undefined)} · {game.year}
            </span>
          </ButtonLink>
        ))}
      </div>
    </div>
  );
}

export function MasterResults({ position, played }: { position: MasterPosition; played: string | undefined }) {
  const total = position.white + position.draws + position.black;
  return (
    <>
      {position.opening && (
        <p className={styles.note}>
          <b>
            {position.opening.eco} {position.opening.name}
          </b>
        </p>
      )}
      {total ? (
        <>
          <p className={styles.note}>{total.toLocaleString()} master games reached this position.</p>
          <table className={styles.table}>
            <thead>
              <tr>
                <th>Move</th>
                <th className={styles.number}>Games</th>
                <th className={styles.number}>Avg</th>
                <th>White / Draw / Black</th>
              </tr>
            </thead>
            <tbody>
              {position.moves.map((move) => (
                <tr key={move.san} className={move.san === played ? styles.played : undefined}>
                  <td>
                    <b>{move.san}</b>
                  </td>
                  <td className={styles.number}>{(move.white + move.draws + move.black).toLocaleString()}</td>
                  <td className={styles.number}>{move.averageRating || ''}</td>
                  <td>
                    <ResultSplit white={move.white} draws={move.draws} black={move.black} />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          <NotableGames games={position.topGames} />
        </>
      ) : (
        <p className={text.small}>No master games reached this position. You are out of opening theory here.</p>
      )}
    </>
  );
}
