import { HttpErrorResponse } from '@angular/common/http';
import { Injectable, computed, inject, signal } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { ActivatedRoute } from '@angular/router';
import { finalize, map } from 'rxjs';
import { CANCELLABLE_STATUSES } from '@app/core/models/enums/order-status';
import { Order, OrderPayment } from '@app/core/models/interfaces/order';
import { ApiOrdersService } from '@app/core/services/api/orders';
import { ToastService } from '@app/core/services/common/toast';
import { describeError } from '@app/core/utils/api-error';

/**
 * One order, read-only apart from the one thing a customer may still do to it:
 * call it off before it ships.
 */
@Injectable()
export class OrderDetailsStore {
  private readonly route = inject(ActivatedRoute);
  private readonly api = inject(ApiOrdersService);
  private readonly toasts = inject(ToastService);

  /**
   * Read from the parameter map rather than a snapshot, so a link from one order
   * to another reloads the page instead of stranding it on the first id.
   */
  readonly orderId = toSignal(this.route.paramMap.pipe(map((params) => params.get('id') ?? '')), {
    initialValue: '',
  });

  private readonly orderResource = this.api.getById(this.orderId);

  // Reading value() on a failed resource rethrows, so gate every read.
  readonly order = computed<Order | null>(() =>
    this.orderResource.hasValue() ? (this.orderResource.value() ?? null) : null,
  );
  readonly isLoading = computed(() => this.orderResource.isLoading());

  /**
   * True when there is no such order for this shopper. The API answers 403 for
   * someone else's order and 404 for one that does not exist; both read here as
   * "not found", because retrying either would get the same answer.
   */
  readonly isNotFound = computed(() => {
    const error = this.orderResource.error();
    return error instanceof HttpErrorResponse && (error.status === 403 || error.status === 404);
  });

  readonly errorMessage = computed(() =>
    this.isNotFound() ? null : describeError(this.orderResource.error()),
  );

  /** The latest attempt to pay, which is the one that says where the money stands. */
  readonly payment = computed<OrderPayment | null>(() => this.order()?.payments.at(-1) ?? null);

  readonly canCancel = computed(() => {
    const order = this.order();
    return order !== null && CANCELLABLE_STATUSES.includes(order.status);
  });

  private readonly cancellingState = signal(false);
  readonly isCancelling = this.cancellingState.asReadonly();

  readonly isCancelConfirmOpen = signal(false);

  askToCancel(): void {
    this.isCancelConfirmOpen.set(true);
  }

  keepOrder(): void {
    this.isCancelConfirmOpen.set(false);
  }

  /**
   * The API answers with the order as it now stands, so the page shows that
   * rather than refetching. A refusal - the order shipped in the meantime, say -
   * is reported by `errorInterceptor` and leaves the page as it was.
   */
  confirmCancel(): void {
    const order = this.order();
    this.isCancelConfirmOpen.set(false);

    if (!order || this.cancellingState()) {
      return;
    }

    this.cancellingState.set(true);

    this.api
      .cancel(order.id)
      .pipe(finalize(() => this.cancellingState.set(false)))
      .subscribe({
        next: (cancelled) => {
          this.orderResource.set(cancelled);
          this.toasts.success(`Order ${cancelled.orderNumber} has been cancelled.`);
        },
        error: () => undefined,
      });
  }

  reload(): void {
    this.orderResource.reload();
  }
}
