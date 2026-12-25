import { CurrencyPipe, DatePipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { RouterLink } from '@angular/router';
import { OrderStatusBadge } from '@app/shared/components/order-status/order-status';
import { Pager } from '@app/shared/components/pager/pager';
import { MyOrdersStore } from '../../data-access/my-orders-store';

/**
 * The shopper's order history, newest first, filterable by status.
 *
 * Behind `authGuard` - the API reads whose orders these are from the token.
 */
@Component({
  selector: 'app-my-orders',
  imports: [CurrencyPipe, DatePipe, RouterLink, OrderStatusBadge, Pager],
  templateUrl: './my-orders.html',
  styleUrl: './my-orders.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
  providers: [MyOrdersStore],
})
export class MyOrders {
  private readonly store = inject(MyOrdersStore);

  protected readonly statusFilters = this.store.statusFilters;
  protected readonly status = this.store.status;
  protected readonly page = this.store.page;
  protected readonly cards = this.store.cards;
  protected readonly totalCount = this.store.totalCount;
  protected readonly totalPages = this.store.totalPages;
  protected readonly isLoading = this.store.isLoading;
  protected readonly isLoaded = this.store.isLoaded;
  protected readonly errorMessage = this.store.errorMessage;

  protected selectStatus(value: string): void {
    this.store.setStatus(value);
  }

  protected goToPage(page: number): void {
    this.store.goToPage(page);
  }

  protected retry(): void {
    this.store.reload();
  }
}
