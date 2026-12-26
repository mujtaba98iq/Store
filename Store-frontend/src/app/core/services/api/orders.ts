import { HttpClient, httpResource } from '@angular/common/http';
import { Injectable, Injector, Signal, inject } from '@angular/core';
import { Observable } from 'rxjs';
import { OrderDirection } from '@app/core/models/enums/order-direction';
import { PaginatedResult } from '@app/core/models/interfaces/api-response';
import { CheckoutBody, MyOrdersQuery, Order } from '@app/core/models/interfaces/order';
import { ErrorNotification, errorNotification } from '@app/core/utils/error-notification';
import { environment } from '@env/environment';

const ORDERS_URL = `${environment.apiBaseUrl}/orders`;

/** The caller's own orders. The API fills the user id in from the token. */
const MY_ORDERS_URL = `${ORDERS_URL}/me`;

function toParams(query: MyOrdersQuery): Record<string, string | number> {
  const params: Record<string, string | number> = {
    Page: query.page,
    PageSize: query.pageSize,
  };

  // Omitted rather than sent empty, so the API skips the filter entirely.
  if (query.status) {
    params['Status'] = query.status;
  }

  return params;
}

/** Mirrors `Domain.Orders.OrderOrderBy`, by name. */
export type OrderOrderBy = 'CreatedAt' | 'UpdatedAt' | 'TotalAmount' | 'Status';

/**
 * Mirrors the query string bound to `Domain.Orders.OrderFilters` on the Admin-only
 * `GET /orders`. An empty string or `null` means the filter is not set.
 */
export interface AdminOrdersQuery {
  readonly page: number;
  readonly pageSize: number;
  readonly status: string;
  /** Matched exactly by the API. */
  readonly orderNumber: string;
  /** ISO instants, inclusive at both ends. */
  readonly createdFrom: string;
  readonly createdTo: string;
  readonly minTotalAmount: number | null;
  readonly maxTotalAmount: number | null;
  readonly orderBy: OrderOrderBy;
  readonly orderByDirection: keyof typeof OrderDirection;
}

function toAdminParams(query: AdminOrdersQuery): Record<string, string | number> {
  const params: Record<string, string | number> = {
    ...toParams(query),
    OrderBy: query.orderBy,
    OrderByDirection: query.orderByDirection,
  };

  if (query.orderNumber) {
    params['OrderNumber'] = query.orderNumber;
  }
  if (query.createdFrom) {
    params['CreatedFrom'] = query.createdFrom;
  }
  if (query.createdTo) {
    params['CreatedTo'] = query.createdTo;
  }
  if (query.minTotalAmount !== null) {
    params['MinTotalAmount'] = query.minTotalAmount;
  }
  if (query.maxTotalAmount !== null) {
    params['MaxTotalAmount'] = query.maxTotalAmount;
  }

  return params;
}

/**
 * One method per endpoint of the API's orders resource that the app calls. All are
 * behind the `User,Admin` roles; `list` is Admin only.
 *
 * It lives in `core` rather than in the orders module because checkout and the
 * admin orders page will call the same endpoints.
 */
@Injectable({ providedIn: 'root' })
export class ApiOrdersService {
  private readonly http = inject(HttpClient);
  private readonly injector = inject(Injector);

  /**
   * The caller's order history, newest first - refetches whenever `query`
   * changes. Silent: the page reports a failed read itself, with a retry.
   */
  mine(query: Signal<MyOrdersQuery>) {
    return httpResource<PaginatedResult<Order>>(
      () => ({
        url: MY_ORDERS_URL,
        params: toParams(query()),
        context: errorNotification(ErrorNotification.Silent),
      }),
      { injector: this.injector },
    );
  }

  /**
   * Every customer's orders, for staff - refetches whenever `query` changes.
   * Silent: the page reports a failed read itself, with a retry.
   */
  list(query: Signal<AdminOrdersQuery>) {
    return httpResource<PaginatedResult<Order>>(
      () => ({
        url: ORDERS_URL,
        params: toAdminParams(query()),
        context: errorNotification(ErrorNotification.Silent),
      }),
      { injector: this.injector },
    );
  }

  /**
   * One order, lines and address included. The API answers 403 for somebody
   * else's order, which the page reports the same way as a missing one.
   */
  getById(id: Signal<string>) {
    return httpResource<Order>(
      () =>
        id()
          ? {
              url: `${ORDERS_URL}/${id()}`,
              context: errorNotification(ErrorNotification.Silent),
            }
          : undefined,
      { injector: this.injector },
    );
  }

  /**
   * Turns the caller's cart into an order, reserves its stock and empties the
   * cart. Answers 201 with the order as placed.
   *
   * Field-level refusals are rendered beside the address inputs; anything else -
   * an empty cart, a size that sold out while the shopper was deciding - is a
   * toast from `errorInterceptor`.
   */
  checkout(body: CheckoutBody): Observable<Order> {
    return this.http.post<Order>(`${ORDERS_URL}/checkout`, body, {
      context: errorNotification(ErrorNotification.FieldsInline),
    });
  }

  /**
   * Calls off the caller's own order and releases its stock. Answers with the
   * order as it now stands. Refused once the order has shipped - the toast from
   * `errorInterceptor` says so.
   */
  cancel(id: string): Observable<Order> {
    return this.http.post<Order>(`${ORDERS_URL}/${id}/cancel`, null);
  }
}
