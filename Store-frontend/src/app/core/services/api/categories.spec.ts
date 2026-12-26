import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { PaginatedResult } from '@app/core/models/interfaces/api-response';
import { Category } from '@app/core/models/interfaces/category';
import { ApiCategoriesService } from './categories';

function page(categories: readonly Category[]): PaginatedResult<Category> {
  return { totalCount: categories.length, data: categories };
}

const SERUMS: Category = { id: 'c1', name: 'Serums', description: null };
const MASKS: Category = { id: 'c2', name: 'Masks', description: null };

describe('ApiCategoriesService', () => {
  let api: ApiCategoriesService;
  let backend: HttpTestingController;

  /** The lookup goes out from a resource, so its effect has to run first. */
  const settle = async () => {
    TestBed.tick();
    await Promise.resolve();
  };

  const lookupRequests = () => backend.match((request) => request.url === '/api/categories');

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });

    api = TestBed.inject(ApiCategoriesService);
    backend = TestBed.inject(HttpTestingController);
  });

  afterEach(() => {
    backend.verify({ ignoreCancelled: true });
  });

  it('asks for the categories once however many times the lookup is taken', async () => {
    const first = api.list();
    const second = api.list();
    await settle();

    // One resource, so one request - this is what saves the catalogue a round trip
    // on every visit after the first.
    const requests = lookupRequests();
    expect(requests.length).toBe(1);
    expect(first).toBe(second);

    requests[0].flush(page([SERUMS]));
    await settle();

    expect(first.value()?.data).toEqual([SERUMS]);
  });

  it('does not ask at all until something takes the lookup', async () => {
    await settle();

    expect(lookupRequests().length).toBe(0);
  });

  it('puts the held list back in step when a category is created', async () => {
    const lookup = api.list();
    await settle();
    lookupRequests()[0].flush(page([SERUMS]));
    await settle();

    api.create({ name: 'Masks', description: null }).subscribe();
    backend.expectOne({ url: '/api/categories', method: 'POST' }).flush(MASKS);
    await settle();

    const refetch = lookupRequests();
    expect(refetch.length).toBe(1);
    refetch[0].flush(page([SERUMS, MASKS]));
    await settle();

    expect(lookup.value()?.data).toEqual([SERUMS, MASKS]);
  });

  it('puts the held list back in step when a category is renamed', async () => {
    const lookup = api.list();
    await settle();
    lookupRequests()[0].flush(page([SERUMS]));
    await settle();

    api.update('c1', { name: 'Face Serums' }).subscribe();
    backend.expectOne({ url: '/api/categories/c1', method: 'PATCH' }).flush(SERUMS);
    await settle();

    const refetch = lookupRequests();
    expect(refetch.length).toBe(1);
    refetch[0].flush(page([{ ...SERUMS, name: 'Face Serums' }]));
    await settle();

    expect(lookup.value()?.data.map((category) => category.name)).toEqual(['Face Serums']);
  });

  it('puts the held list back in step when a category is removed', async () => {
    const lookup = api.list();
    await settle();
    lookupRequests()[0].flush(page([SERUMS]));
    await settle();

    api.remove('c1').subscribe();
    backend.expectOne({ url: '/api/categories/c1', method: 'DELETE' }).flush(null);
    await settle();

    const refetch = lookupRequests();
    expect(refetch.length).toBe(1);
    refetch[0].flush(page([]));
    await settle();

    expect(lookup.value()?.data).toEqual([]);
  });

  /** A write nobody is holding a list for should not provoke a request. */
  it('does not refetch a lookup that was never taken', async () => {
    api.create({ name: 'Masks', description: null }).subscribe();
    backend.expectOne({ url: '/api/categories', method: 'POST' }).flush(MASKS);
    await settle();

    expect(lookupRequests().length).toBe(0);
  });
});
