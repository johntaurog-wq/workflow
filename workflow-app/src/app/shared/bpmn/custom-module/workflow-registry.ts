import { Listener, Microservice, User } from '../../../core/workflow';

/** Funzioni di ricerca, impostate dal lato Angular (chiusura su WorkflowApi). */
type UserSearchFn = (query: string) => Promise<User[]>;
type GroupSearchFn = (query: string) => Promise<string[]>;

/**
 * Ponte sincrono tra il lato Angular (WorkflowApi, async) e il properties
 * provider di bpmn-js (didi, sincrono).
 *
 * Il componente editor popola il registry dal mock; le voci del pannello
 * (es. la select dei microservizi) lo leggono in modo sincrono al render.
 */
interface WorkflowRegistry {
  microservices: Microservice[];
  listeners: Listener[];
}

const registry: WorkflowRegistry = {
  microservices: [],
  listeners: [],
};

let userSearchFn: UserSearchFn = () => Promise.resolve([]);
let groupSearchFn: GroupSearchFn = () => Promise.resolve([]);

export function setWorkflowRegistry(data: Partial<WorkflowRegistry>): void {
  if (data.microservices) registry.microservices = data.microservices;
  if (data.listeners) registry.listeners = data.listeners;
}

export function setUserSearch(fn: UserSearchFn): void {
  userSearchFn = fn;
}

export function searchUsersFromRegistry(query: string): Promise<User[]> {
  return userSearchFn(query);
}

export function setGroupSearch(fn: GroupSearchFn): void {
  groupSearchFn = fn;
}

export function searchGroupsFromRegistry(query: string): Promise<string[]> {
  return groupSearchFn(query);
}

export function getMicroservicesFromRegistry(): Microservice[] {
  return registry.microservices;
}

export function getListenersFromRegistry(): Listener[] {
  return registry.listeners;
}
