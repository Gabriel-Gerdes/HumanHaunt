import {
  IdSchema,
  createAdminPackage,
  createClaim,
  createGamePackage,
  createJoinCode,
  fail,
  hashAdminPin,
  isCorrectAdminPin,
  isValidAdminPinFormat,
  normalizeJoinCode,
  ok,
} from '@humanhaunt/core';

import { toAdminDraft } from './adminCommands';
import { CLAIM_ERROR_MESSAGES, adminPackageErrorMessage } from './messages';
import { openSession } from './session';
import { INITIAL_SNAPSHOT } from './snapshot';
import { Store } from './store';

import type { AdminCommand } from './adminCommands';
import type { PlatformPorts } from './ports';
import type { Session } from './session';
import type { AppSnapshot } from './snapshot';
import type { EventContext, GameEvent, GameState, NewGameInput, Result } from '@humanhaunt/core';
import type { MeshGame, PeerSnapshot } from '@humanhaunt/mesh';

export type ActionResult = Result<undefined, string>;

export type HostGameInput = Omit<NewGameInput, 'adminPinHash'> & { readonly pin: string };

const JOIN_CODE_LENGTH = 6;
const DONE: ActionResult = ok(undefined);

/** The app's single entry point for the UI: owns the snapshot and every user action. */
export class AppController {
  readonly store = new Store<AppSnapshot>(INITIAL_SNAPSHOT);
  private session: Session | null = null;
  private announcedGame: MeshGame | null = null;
  private booting: Promise<void> | null = null;

  constructor(private readonly platform: PlatformPorts) {}

  /** Opens storage and starts the mesh. Safe to call repeatedly; only the first call boots. */
  async boot(): Promise<void> {
    this.booting ??= this.openAndStart();
    return this.booting;
  }

  private async openAndStart(): Promise<void> {
    try {
      const session = await openSession(this.platform, {
        onGameChanged: () => {
          this.syncGame();
        },
        onMeshStatus: (change) => {
          this.store.update((snapshot) => ({ ...snapshot, mesh: change(snapshot.mesh) }));
        },
        onHandshake: (peer) => {
          void this.recordHandshake(peer);
        },
        onIdsConfirmed: (ids) => {
          this.session?.game.confirm(ids);
        },
      });
      this.session = session;
      const [selectedTeamId, lastHandshakeAt] = await Promise.all([
        session.local.getSetting('selected_team_id'),
        session.local.lastHandshakeAt(),
      ]);
      this.store.update((snapshot) => ({
        ...snapshot,
        status: 'ready',
        user: session.user,
        selectedTeamId,
        mesh: { ...snapshot.mesh, lastHandshakeAt },
      }));
      this.syncGame();
      this.announcedGame = this.meshGame();
      await session.mesh.start(this.announcedGame);
    } catch (error) {
      const bootError = error instanceof Error ? error.message : String(error);
      this.store.update((snapshot) => ({ ...snapshot, status: 'failed', bootError }));
    }
  }

  async shutdown(): Promise<void> {
    await this.session?.mesh.stop();
    this.session?.mesh.dispose();
  }

  async joinGame(input: string): Promise<ActionResult> {
    const gameId = normalizeJoinCode(input);
    if (gameId.length !== JOIN_CODE_LENGTH || !IdSchema.safeParse(gameId).success) {
      return fail(`Join codes are ${String(JOIN_CODE_LENGTH)} letters or digits.`);
    }
    await this.switchGame(gameId);
    return DONE;
  }

  async leaveGame(): Promise<ActionResult> {
    await this.switchGame(null);
    return DONE;
  }

  async selectTeam(teamId: string): Promise<ActionResult> {
    const session = this.requireSession();
    if (session.game.state?.teams.some((team) => team.id === teamId) !== true) {
      return fail(CLAIM_ERROR_MESSAGES.unknown_team);
    }
    await session.local.setSetting('selected_team_id', teamId);
    this.store.update((snapshot) => ({ ...snapshot, selectedTeamId: teamId }));
    return DONE;
  }

  async claimTask(taskId: string): Promise<ActionResult> {
    const session = this.requireSession();
    const state = session.game.state;
    const teamId = this.store.get().selectedTeamId;
    if (state === null || teamId === null) {
      return fail(CLAIM_ERROR_MESSAGES.unknown_team);
    }
    const claim = createClaim(state, { taskId, teamId }, this.contextFor(session.user.id));
    if (!claim.ok) {
      return fail(CLAIM_ERROR_MESSAGES[claim.error]);
    }
    await this.publishLocal([claim.value]);
    return DONE;
  }

  async hostGame(input: HostGameInput): Promise<ActionResult> {
    if (!isValidAdminPinFormat(input.pin)) {
      return fail('The admin PIN must be at least 4 digits.');
    }
    const session = this.requireSession();
    const gameId = createJoinCode(this.platform.randomBytes);
    const { pin, ...game } = input;
    const created = createGamePackage(
      { ...game, adminPinHash: hashAdminPin(gameId, pin) },
      { ...this.contextFor(session.user.id), gameId },
    );
    if (!created.ok) {
      return fail(adminPackageErrorMessage(created.error));
    }
    await this.switchGame(gameId);
    await this.publishLocal(created.value);
    this.store.update((snapshot) => ({ ...snapshot, isAdminUnlocked: true }));
    return DONE;
  }

  unlockAdmin(pin: string): ActionResult {
    const state = this.requireSession().game.state;
    if (state === null || !isCorrectAdminPin(state, pin)) {
      return fail('That PIN is not correct for this game.');
    }
    this.store.update((snapshot) => ({ ...snapshot, isAdminUnlocked: true }));
    return DONE;
  }

  lockAdmin(): void {
    this.store.update((snapshot) => ({ ...snapshot, isAdminUnlocked: false }));
  }

  async runAdminCommand(command: AdminCommand): Promise<ActionResult> {
    const session = this.requireSession();
    const state = session.game.state;
    if (state === null || !this.store.get().isAdminUnlocked) {
      return fail('Unlock admin mode first.');
    }
    const now = this.platform.clock.now();
    const draft = toAdminDraft(command, {
      state,
      ids: session.ids,
      now,
      eventIds: session.game.allEventIds(),
    });
    if (!draft.ok) {
      return draft;
    }
    const events = createAdminPackage(
      state,
      [draft.value],
      this.contextFor(adminIdentity(state, session.user.id)),
    );
    if (!events.ok) {
      return fail(adminPackageErrorMessage(events.error));
    }
    await this.publishLocal(events.value);
    return DONE;
  }

  rebuildState(): void {
    this.requireSession().game.rebuild();
  }

  async restartMesh(): Promise<void> {
    const session = this.requireSession();
    await session.mesh.stop();
    await session.mesh.start(this.meshGame());
  }

  private async switchGame(gameId: string | null): Promise<void> {
    const session = this.requireSession();
    await session.local.setSetting('active_game_id', gameId);
    await session.local.setSetting('selected_team_id', null);
    this.store.update((snapshot) => ({
      ...snapshot,
      selectedTeamId: null,
      isAdminUnlocked: false,
    }));
    await session.game.open(gameId);
    await this.announceGame();
  }

  private async publishLocal(events: readonly GameEvent[]): Promise<void> {
    const session = this.requireSession();
    await session.game.addLocal(events);
    session.mesh.publish(events);
  }

  /** Copies the active game into the snapshot and re-announces the game name once it is known. */
  private syncGame(): void {
    const game = this.session?.game;
    if (game === undefined) {
      return;
    }
    this.store.update((snapshot) => ({
      ...snapshot,
      activeGameId: game.gameId,
      game: game.state,
      pendingEventIds: game.pendingEventIds,
    }));
    if (this.announcedGame !== null && this.meshGame()?.gameName !== this.announcedGame.gameName) {
      void this.announceGame();
    }
  }

  private async announceGame(): Promise<void> {
    this.announcedGame = this.meshGame();
    await this.session?.mesh.setGame(this.announcedGame);
  }

  private meshGame(): MeshGame | null {
    const game = this.session?.game;
    const gameId = game?.gameId ?? null;
    if (gameId === null) {
      return null;
    }
    const discovered = this.store
      .get()
      .mesh.discoveredGames.find((found) => found.gameId === gameId);
    return { gameId, gameName: game?.state?.name ?? discovered?.gameName ?? gameId };
  }

  private async recordHandshake(peer: PeerSnapshot): Promise<void> {
    const session = this.session;
    if (session === null || peer.nodeId === null || peer.lastHandshakeAt === null) {
      return;
    }
    const lastHandshakeAt = peer.lastHandshakeAt;
    this.store.update((snapshot) => ({ ...snapshot, mesh: { ...snapshot.mesh, lastHandshakeAt } }));
    await session.local.recordPeer({
      peerId: peer.nodeId,
      peerName: peer.displayName ?? peer.nodeId,
      lastSeenAt: lastHandshakeAt,
      lastEventCount: session.game.state?.eventCount ?? 0,
      lastHandshakeAt,
    });
  }

  private contextFor(userId: string): EventContext {
    const session = this.requireSession();
    return {
      gameId: session.game.gameId ?? '',
      identity: { userId },
      ids: session.ids,
      clock: this.platform.clock,
    };
  }

  private requireSession(): Session {
    if (this.session === null) {
      throw new Error('The app has not finished starting');
    }
    return this.session;
  }
}

/** Admin changes are signed as an allowlisted admin; the PIN unlock is what authorizes the device. */
function adminIdentity(state: GameState, localUserId: string): string {
  return state.adminUserIds.includes(localUserId)
    ? localUserId
    : (state.adminUserIds[0] ?? localUserId);
}
