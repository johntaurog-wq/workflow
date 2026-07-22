/**
 * Utente del sistema (per assegnatario / candidati dei task).
 * Dedotto da getUserListDataProvider ("um/user") del vecchio WorkflowService
 * e dalla ricerca searchUser (userUsernameLike) di CustomEntriesUserTask.
 */
export interface User {
  username: string;
  displayName?: string;
  firstName?: string;
  lastName?: string;
  [key: string]: unknown;
}
