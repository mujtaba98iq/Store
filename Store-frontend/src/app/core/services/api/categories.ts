import { HttpClient, HttpResourceRef, httpResource } from '@angular/common/http';
import { Injectable, Injector, Signal, inject } from '@angular/core';
import { Observable, tap } from 'rxjs';
import { PaginatedResult } from '@app/core/models/interfaces/api-response';
import {
  Category,
  CategoryDetail,
  CategoryQuery,
  CreateCategoryBody,
  UpdateCategoryBody,
} from '@app/core/models/interfaces/category';
import { ErrorNotification, errorNotification } from '@app/core/utils/error-notification';
import { environment } from '@env/environment';

const CATEGORIES_URL = `${environment.apiBaseUrl}/categories`;

/** High enough to hold every category a shop of this size has. */
const LOOKUP_PAGE_SIZE = 100;

function toParams(query: CategoryQuery): Record<string, string | number> {
  const params: Record<string, string | number> = {
    Page: query.page,
    PageSize: query.pageSize,
    OrderBy: query.orderBy,
    OrderByDirection: query.orderByDirection,
  };

  // Omitted rather than sent empty, so the API skips the filter entirely.
  const name = query.name.trim();
  if (name) {
    params['Name'] = name;
  }

  const description = query.description.trim();
  if (description) {
    params['Description'] = description;
  }

  return params;
}

/**
 * One method per endpoint of the API's categories resource. Categories are both a
 * lookup the catalogue filters by and a resource the admin manages, so this client
 * is shared: the catalogue reads `list()`, the management page uses the rest.
 */
@Injectable({ providedIn: 'root' })
export class ApiCategoriesService {
  private readonly http = inject(HttpClient);
  private readonly injector = inject(Injector);

  /**
   * Held for the life of the app rather than rebuilt per page, because it is the
   * same question every time: the catalogue asks for it on every visit, and the
   * answer only moves when an admin writes a category. Built on first use, so a
   * reader who never opens the catalogue never asks for it at all.
   */
  private lookup?: HttpResourceRef<PaginatedResult<Category> | undefined>;

  /**
   * Every category, not a page of them - the filter bar needs the full list. A
   * failed read is reported by the page that asked for it, which can offer a
   * retry; a toast would only say the same thing twice.
   *
   * Every caller shares one resource, so the second and later visits to the
   * catalogue render the filter bar from what is already held instead of asking
   * again. The writes below put it back in step.
   */
  list(): HttpResourceRef<PaginatedResult<Category> | undefined> {
    this.lookup ??= httpResource<PaginatedResult<Category>>(
      () => ({
        url: CATEGORIES_URL,
        params: { Page: 1, PageSize: LOOKUP_PAGE_SIZE },
        context: errorNotification(ErrorNotification.Silent),
      }),
      { injector: this.injector },
    );

    return this.lookup;
  }

  /** Reactive management listing - refetches whenever `query` changes. */
  search(query: Signal<CategoryQuery>) {
    return httpResource<PaginatedResult<CategoryDetail>>(
      () => ({
        url: CATEGORIES_URL,
        params: toParams(query()),
        context: errorNotification(ErrorNotification.Silent),
      }),
      { injector: this.injector },
    );
  }

  create(body: CreateCategoryBody): Observable<CategoryDetail> {
    return this.http
      .post<CategoryDetail>(CATEGORIES_URL, body, {
        context: errorNotification(ErrorNotification.FieldsInline),
      })
      .pipe(tap(() => this.refreshLookup()));
  }

  update(id: string, body: UpdateCategoryBody): Observable<CategoryDetail> {
    return this.http
      .patch<CategoryDetail>(`${CATEGORIES_URL}/${id}`, body, {
        context: errorNotification(ErrorNotification.FieldsInline),
      })
      .pipe(tap(() => this.refreshLookup()));
  }

  /** Soft-deletes the category; the API answers 204 with no body. */
  remove(id: string): Observable<void> {
    return this.http
      .delete<void>(`${CATEGORIES_URL}/${id}`)
      .pipe(tap(() => this.refreshLookup()));
  }

  /**
   * A written category has to reach the filter bar, so the held list is refetched
   * the moment one lands. Only when something is actually holding it - a reader who
   * has not opened the catalogue has nothing to put back in step, and refetching
   * would be a request nobody asked for.
   */
  private refreshLookup(): void {
    this.lookup?.reload();
  }
}
