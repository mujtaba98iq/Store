import { CurrencyPipe, DatePipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { RouterLink } from '@angular/router';
import { Modal } from '@app/shared/components/modal/modal';
import { OrderStatusBadge } from '@app/shared/components/order-status/order-status';
import { BusyButton } from '@app/shared/directives/busy-button';
import { OrderProgress } from '../../components/order-progress/order-progress';
import { OrderDetailsStore } from '../../data-access/order-details-store';

/**
 * One order as it was placed: its progress, its lines at the prices paid, what it
 * came to, and where it was sent.
 *
 * Everything below the status is a snapshot, so nothing on the page is editable -
 * in particular the address, which is the one the courier was given and not
 * whatever the shopper keeps on file today.
 */
@Component({
  selector: 'app-order-details',
  imports: [CurrencyPipe, DatePipe, RouterLink, Modal, OrderStatusBadge, OrderProgress, BusyButton],
  templateUrl: './order-details.html',
  styleUrl: './order-details.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
  providers: [OrderDetailsStore],
})
export class OrderDetails {
  private readonly store = inject(OrderDetailsStore);

  protected readonly order = this.store.order;
  protected readonly payment = this.store.payment;
  protected readonly isLoading = this.store.isLoading;
  protected readonly isNotFound = this.store.isNotFound;
  protected readonly errorMessage = this.store.errorMessage;
  protected readonly canCancel = this.store.canCancel;
  protected readonly isCancelling = this.store.isCancelling;
  protected readonly isCancelConfirmOpen = this.store.isCancelConfirmOpen;

  /** `CashOnDelivery` reads as "Cash on delivery"; `ZainCash` stays a name. */
  protected humanize(value: string): string {
    if (value === 'ZainCash' || value === 'FastPay') {
      return value;
    }

    const words = value.replace(/([a-z])([A-Z])/g, '$1 $2').toLowerCase();
    return words.charAt(0).toUpperCase() + words.slice(1);
  }

  protected askToCancel(): void {
    this.store.askToCancel();
  }

  protected keepOrder(): void {
    this.store.keepOrder();
  }

  protected confirmCancel(): void {
    this.store.confirmCancel();
  }

  protected retry(): void {
    this.store.reload();
  }
}
