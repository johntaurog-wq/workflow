import { toDatastoreQuery } from './search.model';

describe('toDatastoreQuery', () => {
  it('mappa maxSize -> limit e preserva i filtri', () => {
    const q = toDatastoreQuery({
      startIndex: 10,
      maxSize: 25,
      processKey: 'evaluation',
      status: 'ACTIVE',
      sortBy: [{ property: 'created', direction: 'DESC' }],
    });

    expect(q.limit).toBe(25);
    expect(q.startIndex).toBe(10);
    expect(q['processKey']).toBe('evaluation');
    expect(q['status']).toBe('ACTIVE');
    expect(q.sortBy).toEqual([{ property: 'created', direction: 'DESC' }]);
    // maxSize non deve trapelare nel body inviato al BE
    expect(q['maxSize']).toBeUndefined();
  });

  it('propaga filtri dinamici arbitrari (index signature)', () => {
    const q = toDatastoreQuery({ nameLike: 'ricov', dateStart: 1000 });
    expect(q['nameLike']).toBe('ricov');
    expect(q['dateStart']).toBe(1000);
  });
});
