import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import { ORDER_PROGRESS, OrderStatus } from '@app/core/models/enums/order-status';

/** How the tracker names each stop. Pending reads as the moment it was placed. */
const STEP_LABELS: Readonly<Record<string, string>> = {
  [OrderStatus.Pending]: 'Placed',
  [OrderStatus.Confirmed]: 'Confirmed',
  [OrderStatus.Processing]: 'Processing',
  [OrderStatus.Shipped]: 'Shipped',
  [OrderStatus.Delivered]: 'Delivered',
};

type StepState = 'done' | 'current' | 'upcoming';

interface Step {
  readonly status: OrderStatus;
  readonly label: string;
  readonly state: StepState;
}

/**
 * Where an order has got to on its way to the door: every stop it has passed is
 * ticked, the one it is at is marked, and the rest are still to come.
 *
 * A cancelled order has left the road, and the API does not record where it left
 * from, so it is shown as cancelled rather than as a half-ticked tracker that
 * would be guessing.
 */
@Component({
  selector: 'app-order-progress',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @if (isCancelled()) {
      <p class="cancelled">
        <span class="cancelled__mark" aria-hidden="true">✕</span>
        This order was cancelled. Nothing will be shipped, and any stock it held has been released.
      </p>
    } @else {
      <ol class="steps">
        @for (step of steps(); track step.status) {
          <li
            class="step"
            [class.step--done]="step.state === 'done'"
            [class.step--current]="step.state === 'current'"
            [attr.aria-current]="step.state === 'current' ? 'step' : null"
          >
            <span class="step__mark" aria-hidden="true">
              @if (step.state === 'upcoming') {
                ○
              } @else {
                ✓
              }
            </span>
            <span class="step__label">{{ step.label }}</span>
            <span class="sr-only">
              {{
                step.state === 'upcoming'
                  ? '(to come)'
                  : step.state === 'current'
                    ? '(current)'
                    : '(done)'
              }}
            </span>
          </li>
        }
      </ol>
    }
  `,
  styles: `
    :host {
      display: block;
    }

    .steps {
      display: grid;
      gap: 0.25rem;
      margin: 0;
      padding: 0;
      list-style: none;
    }

    /* A row of stops once they fit side by side, joined by a rule. */
    @media (min-width: 640px) {
      .steps {
        grid-auto-flow: column;
        grid-auto-columns: minmax(0, 1fr);
        gap: 0;
      }
    }

    .step {
      position: relative;
      display: flex;
      align-items: center;
      gap: 0.6rem;
      padding-block: 0.35rem;
      color: var(--STOR-ink-soft);
      font-size: 0.9375rem;
    }

    @media (min-width: 640px) {
      .step {
        flex-direction: column;
        gap: 0.5rem;
        text-align: center;
      }

      /* The rule runs from this stop's mark to the previous one's. */
      .step + .step::before {
        content: '';
        position: absolute;
        top: calc(0.35rem + 0.9rem);
        right: calc(50% + 1.1rem);
        left: calc(-50% + 1.1rem);
        height: 2px;
        background: var(--STOR-line);
      }

      .step--done::before,
      .step--current::before {
        background: var(--STOR-ink) !important;
      }
    }

    .step__mark {
      display: grid;
      flex: none;
      place-items: center;
      width: 1.8rem;
      height: 1.8rem;
      border: 1.5px solid var(--STOR-line);
      border-radius: 50%;
      background: var(--STOR-surface);
      font-size: 0.8125rem;
      line-height: 1;
    }

    .step--done .step__mark,
    .step--current .step__mark {
      background: var(--STOR-ink);
      border-color: var(--STOR-ink);
      color: #fff;
    }

    .step--done,
    .step--current {
      color: var(--STOR-ink);
    }

    .step--current .step__label {
      font-weight: 600;
    }

    .cancelled {
      display: flex;
      align-items: center;
      gap: 0.75rem;
      margin: 0;
      padding: 0.9rem 1rem;
      background: rgba(150, 40, 30, 0.06);
      border: 1px solid rgba(150, 40, 30, 0.22);
      border-radius: var(--radius-card);
      color: #7c2016;
      font-size: 0.9375rem;
    }

    .cancelled__mark {
      display: grid;
      flex: none;
      place-items: center;
      width: 1.8rem;
      height: 1.8rem;
      background: #7c2016;
      border-radius: 50%;
      color: #fff;
      font-size: 0.8125rem;
    }
  `,
})
export class OrderProgress {
  readonly status = input.required<string>();

  protected readonly isCancelled = computed(() => this.status() === OrderStatus.Cancelled);

  protected readonly steps = computed<readonly Step[]>(() => {
    const reached = ORDER_PROGRESS.indexOf(this.status() as OrderStatus);

    return ORDER_PROGRESS.map((status, index) => ({
      status,
      label: STEP_LABELS[status] ?? status,
      // Delivered is the end of the road, so reaching it ticks it rather than
      // leaving it marked as a stop still in progress.
      state:
        index < reached || (index === reached && status === OrderStatus.Delivered)
          ? 'done'
          : index === reached
            ? 'current'
            : 'upcoming',
    }));
  });
}
