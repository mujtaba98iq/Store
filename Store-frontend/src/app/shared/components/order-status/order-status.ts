import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';

/**
 * An order's status as a small coloured badge - the one mark every list of orders
 * uses, so a shopper's history, the order page and the admin listing all say
 * "Shipped" in the same colour.
 *
 *     <app-order-status [status]="order.status" />
 *
 * Takes the status by name, as the API sends it. A name this build does not know
 * still renders, in the neutral colour, rather than disappearing.
 */
@Component({
  selector: 'app-order-status',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { '[class]': 'modifier()' },
  template: `<span class="order-status__dot" aria-hidden="true"></span>{{ status() }}`,
  styles: `
    :host {
      --status-ink: var(--STOR-ink-soft);
      --status-bg: rgba(36, 31, 27, 0.06);

      display: inline-flex;
      align-items: center;
      gap: 0.4rem;
      padding: 0.2rem 0.65rem;
      background: var(--status-bg);
      border-radius: 999px;
      color: var(--status-ink);
      font-size: 0.75rem;
      font-weight: 500;
      letter-spacing: 0.02em;
      line-height: 1.4;
      white-space: nowrap;
    }

    .order-status__dot {
      width: 0.45rem;
      height: 0.45rem;
      background: currentColor;
      border-radius: 50%;
    }

    :host(.order-status--pending) {
      --status-ink: #8a5a0b;
      --status-bg: rgba(196, 138, 30, 0.14);
    }

    :host(.order-status--confirmed) {
      --status-ink: var(--STOR-accent-deep);
      --status-bg: rgba(23, 96, 125, 0.1);
    }

    :host(.order-status--processing) {
      --status-ink: #3b4f9a;
      --status-bg: rgba(59, 79, 154, 0.1);
    }

    :host(.order-status--shipped) {
      --status-ink: #6a3d8f;
      --status-bg: rgba(106, 61, 143, 0.1);
    }

    :host(.order-status--delivered) {
      --status-ink: #1f6b3a;
      --status-bg: rgba(31, 107, 58, 0.1);
    }

    :host(.order-status--cancelled) {
      --status-ink: #7c2016;
      --status-bg: rgba(150, 40, 30, 0.08);
    }
  `,
})
export class OrderStatusBadge {
  readonly status = input.required<string>();

  protected readonly modifier = computed(
    () => `order-status order-status--${this.status().toLowerCase()}`,
  );
}
