import { CurrencyPipe, DatePipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, WritableSignal, inject } from '@angular/core';
import { RouterLink } from '@angular/router';
import { unitCount } from '@app/core/models/interfaces/order';
import { OrderStatusBadge } from '@app/shared/components/order-status/order-status';
import { Pager } from '@app/shared/components/pager/pager';
import { Spinner } from '@app/shared/components/spinner/spinner';
import { AdminOrdersStore } from '../../data-access/admin-orders-store';

/**
 * Every customer's orders, newest first, for staff to find one and open it.
 *
 * Behind `adminGuard` - the API refuses the listing to anyone else.
 */
@Component({
  selector: 'app-admin-orders',
  imports: [CurrencyPipe, DatePipe, RouterLink, OrderStatusBadge, Pager, Spinner],
  templateUrl: './admin-orders.html',
  styleUrl: './admin-orders.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
  providers: [AdminOrdersStore],
})
export class AdminOrders {
  protected readonly store = inject(AdminOrdersStore);

  protected setFrom(filter: WritableSignal<string>, event: Event): void {
    filter.set((event.target as HTMLInputElement | HTMLSelectElement).value);
  }

  protected readonly unitCount = unitCount;
}
