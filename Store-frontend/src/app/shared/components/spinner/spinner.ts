import { ChangeDetectionStrategy, Component, input } from '@angular/core';

/**
 * The one loading mark the app uses: a ring with a tapered tail, turning over a
 * faint track of its own.
 *
 * It takes its colour from `currentColor` and its size from the type around it,
 * so the same element suits a page loader and the inside of a table-row button
 * without either having to restyle it. `--spinner-size` and `--spinner-thickness`
 * are there for the places where the surrounding type is not the right measure.
 *
 * Decorative: whatever is waiting says so itself - `aria-busy` on a button,
 * `role="status"` on a panel - so the ring stays out of the reading order.
 */
@Component({
  selector: 'app-spinner',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: {
    'aria-hidden': 'true',
    '[class.spinner--centred]': 'centred()',
  },
  template: '<span class="spinner__comet"></span>',
  styles: `
    :host {
      --spinner-size: 1.15em;
      --spinner-thickness: 2px;

      position: relative;
      display: inline-block;
      /* Never stretched or shrunk by the flex row a button lays out. */
      flex: none;
      width: var(--spinner-size);
      height: var(--spinner-size);
      border-radius: 50%;
      /* The track the tail fades into, so the mark reads as a ring on any
         background rather than as a stray arc. */
      background: color-mix(in srgb, currentColor 16%, transparent);
      /* Punches the middle out of the host and, with it, out of the comet
         inside - which saves masking the two of them separately. */
      -webkit-mask: radial-gradient(
        farthest-side,
        transparent calc(100% - var(--spinner-thickness)),
        #000 calc(100% - var(--spinner-thickness))
      );
      mask: radial-gradient(
        farthest-side,
        transparent calc(100% - var(--spinner-thickness)),
        #000 calc(100% - var(--spinner-thickness))
      );
    }

    /*
     * Laid over the middle of whatever holds it instead of sitting in the flow.
     * This is how a button wears it: the label keeps its box and turns invisible,
     * the ring turns where the label was, and the button never changes size.
     */
    :host(.spinner--centred) {
      position: absolute;
      inset: 0;
      margin: auto;
    }

    .spinner__comet {
      position: absolute;
      inset: 0;
      border-radius: 50%;
      /* Fades in over most of the turn and stops dead at the head, which is what
         gives the ring a direction to read even in a still frame. */
      background: conic-gradient(transparent 0deg, currentColor 300deg);
      animation: spinner-turn 0.7s linear infinite;
    }

    /*
     * The global reduced-motion rule only shortens animations, which would leave
     * this one flickering rather than still - so the turn is dropped outright and
     * the tail filled in. An arc frozen part-way round reads as broken; a
     * complete ring reads as waiting.
     */
    @media (prefers-reduced-motion: reduce) {
      .spinner__comet {
        background: currentColor;
        animation: none;
      }
    }

    @keyframes spinner-turn {
      to {
        transform: rotate(1turn);
      }
    }
  `,
})
export class Spinner {
  /** Lays the ring over the middle of its parent rather than in the flow. */
  readonly centred = input(false);
}
