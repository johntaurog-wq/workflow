/**
 * Tipi di ricerca / paginazione.
 *
 * Portati dal contratto `SearchFilters` / `SearchDataDTO` del vecchio framework
 * legacy (datastore). Nel vecchio mondo la ricerca era una POST verso
 * `{baseUrl}/{path}` con body = `{ ...filtri, startIndex, limit, sortBy }` e
 * risposta mappata su `{ items, totalItemsNum, pageStartIndex, pageSize }`.
 *
 * Qui li teniamo come semplici interfacce, indipendenti da qualsiasi framework.
 */

export type SortDirection = 'ASC' | 'DESC';

export interface SortBy {
  property: string;
  direction: SortDirection;
}

/**
 * Filtri di ricerca generici. I campi di paginazione/ordinamento sono noti;
 * i filtri specifici (processKey, taskName, status, instanceId, dateStart, ...)
 * sono liberi grazie all'index signature, come nel vecchio `SearchFilters`.
 */
export interface SearchFilters {
  /** indice del primo elemento (paginazione). */
  startIndex?: number;
  /** numero massimo di elementi per pagina (mappato su `limit` lato BE). */
  maxSize?: number;
  /** ordinamenti applicati. */
  sortBy?: SortBy[];

  // filtri specifici noti del dominio workflow
  processKey?: string | null;
  taskName?: string | null;
  status?: string | null;
  instanceId?: string | null;
  /** epoch in secondi (0 = nessun filtro). */
  dateStart?: number;

  // qualsiasi altro filtro dinamico
  [filterName: string]: unknown;
}

/**
 * Risultato di una ricerca paginata. Equivalente moderno di `SearchDataDTO`.
 */
export interface SearchResult<T> {
  items: T[];
  totalItemsNum: number;
  pageStartIndex?: number;
  pageSize?: number;
}

/** Query effettivamente inviata al backend (filtri + paginazione "appiattiti"). */
export interface DatastoreQuery {
  startIndex?: number;
  limit?: number;
  sortBy?: SortBy[];
  [key: string]: unknown;
}

/** Converte i filtri applicativi nella query attesa dal backend. */
export function toDatastoreQuery(filters: SearchFilters): DatastoreQuery {
  const { maxSize, ...rest } = filters;
  return {
    ...rest,
    startIndex: filters.startIndex,
    limit: maxSize,
  };
}
