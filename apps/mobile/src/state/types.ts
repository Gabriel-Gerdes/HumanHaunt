import type { AppController } from '@/services/appController';

/** The actions screens may trigger; everything else on the controller stays internal. */
export type AppActions = Pick<
  AppController,
  | 'joinGame'
  | 'leaveGame'
  | 'selectTeam'
  | 'claimTask'
  | 'hostGame'
  | 'unlockAdmin'
  | 'lockAdmin'
  | 'runAdminCommand'
  | 'rebuildState'
  | 'restartMesh'
>;

export type { AdminCommand } from '@/services/adminCommands';
export { parseHostForm } from '@/services/hostForm';
export type { HostForm } from '@/services/hostForm';
export type { AppSnapshot, MeshStatus } from '@/services/snapshot';

export type { ActionResult, HostGameInput } from '@/services/appController';
