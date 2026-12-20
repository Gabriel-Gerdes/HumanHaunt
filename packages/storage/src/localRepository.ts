import { z } from 'zod';

import type { SqlDriver } from './driver';

/** Device-local settings. Never synced over the mesh. */
export type SettingKey = 'local_user_id' | 'active_game_id' | 'selected_team_id' | 'display_name';

export interface LocalUser {
  readonly id: string;
  readonly name: string;
  readonly createdAt: number;
}

export interface PeerSyncRecord {
  readonly peerId: string;
  readonly peerName: string;
  readonly lastSeenAt: number;
  readonly lastEventCount: number;
  readonly lastHandshakeAt: number | null;
}

const SettingRow = z.object({ value: z.string() });
const UserRow = z.object({ id: z.string(), name: z.string(), created_at: z.number() });
const PeerRow = z.object({
  peer_id: z.string(),
  peer_name: z.string(),
  last_seen_at: z.number(),
  last_event_count: z.number(),
  last_handshake_at: z.number().nullable(),
});
const LatestHandshakeRow = z.object({ latest: z.number().nullable() });

export class LocalRepository {
  constructor(private readonly driver: SqlDriver) {}

  async getSetting(key: SettingKey): Promise<string | null> {
    const [row] = await this.driver.all('SELECT value FROM settings WHERE key = ?', [key]);
    return row === undefined ? null : SettingRow.parse(row).value;
  }

  async setSetting(key: SettingKey, value: string | null): Promise<void> {
    await (value === null
      ? this.driver.run('DELETE FROM settings WHERE key = ?', [key])
      : this.driver.run(
          'INSERT INTO settings (key, value) VALUES (?, ?) ON CONFLICT (key) DO UPDATE SET value = excluded.value',
          [key, value],
        ));
  }

  /** Returns the device's user, creating it on first launch. */
  async ensureLocalUser(candidate: LocalUser): Promise<LocalUser> {
    const existingId = await this.getSetting('local_user_id');
    if (existingId !== null) {
      const [row] = await this.driver.all('SELECT id, name, created_at FROM users WHERE id = ?', [
        existingId,
      ]);
      if (row !== undefined) {
        const user = UserRow.parse(row);
        return { id: user.id, name: user.name, createdAt: user.created_at };
      }
    }
    await this.driver.transaction(async () => {
      await this.driver.run(
        'INSERT OR REPLACE INTO users (id, name, created_at, last_seen_at) VALUES (?, ?, ?, ?)',
        [candidate.id, candidate.name, candidate.createdAt, candidate.createdAt],
      );
      await this.setSetting('local_user_id', candidate.id);
    });
    return candidate;
  }

  async renameLocalUser(userId: string, name: string): Promise<void> {
    await this.driver.run('UPDATE users SET name = ? WHERE id = ?', [name, userId]);
  }

  async recordPeer(record: PeerSyncRecord): Promise<void> {
    await this.driver.run(
      `INSERT INTO sync_state (peer_id, peer_name, last_seen_at, last_event_count, last_handshake_at)
       VALUES (?, ?, ?, ?, ?)
       ON CONFLICT (peer_id) DO UPDATE SET
         peer_name = excluded.peer_name,
         last_seen_at = excluded.last_seen_at,
         last_event_count = excluded.last_event_count,
         last_handshake_at = COALESCE(excluded.last_handshake_at, sync_state.last_handshake_at)`,
      [
        record.peerId,
        record.peerName,
        record.lastSeenAt,
        record.lastEventCount,
        record.lastHandshakeAt,
      ],
    );
  }

  async listPeers(): Promise<PeerSyncRecord[]> {
    const rows = await this.driver.all('SELECT * FROM sync_state ORDER BY last_seen_at DESC');
    return rows.map((row) => {
      const peer = PeerRow.parse(row);
      return {
        peerId: peer.peer_id,
        peerName: peer.peer_name,
        lastSeenAt: peer.last_seen_at,
        lastEventCount: peer.last_event_count,
        lastHandshakeAt: peer.last_handshake_at,
      };
    });
  }

  /** Last time this device completed a handshake with anyone (shown in the player UI). */
  async lastHandshakeAt(): Promise<number | null> {
    const [row] = await this.driver.all('SELECT MAX(last_handshake_at) AS latest FROM sync_state');
    return LatestHandshakeRow.parse(row).latest;
  }
}
