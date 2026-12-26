import {
  Directive,
  ElementRef,
  Renderer2,
  ViewContainerRef,
  effect,
  inject,
  input,
} from '@angular/core';
import { Spinner } from '@app/shared/components/spinner/spinner';

/** The properties a working button wears, so they come off again together. */
const BUSY_STYLES = ['position', 'color', 'opacity', 'cursor'] as const;

/**
 * Puts a button to work for as long as the action it started is in flight: the
 * label stays where it is but turns invisible, a `Spinner` turns in the middle of
 * it, and the button refuses to be pressed a second time.
 *
 *     <button class="btn btn--dark" type="submit" [appBusy]="saving()">Save changes</button>
 *
 * The label is hidden rather than replaced, so the button keeps the width and
 * height it had while idle - no row reflows around a button that is only working.
 * Which is also why the label should read as the action, not as its progress:
 * "Save changes", not "Saving…". The ring says that part.
 *
 * Nothing here starts or finishes the work. The flag comes from the store that
 * owns the request, which clears it in a `finalize` - so the ring stops whether
 * the request succeeded or failed.
 */
@Directive({
  selector: 'button[appBusy]',
  host: {
    '[disabled]': 'busy() || disabled()',
    '[attr.aria-busy]': 'busy() ? "true" : null',
  },
})
export class BusyButton {
  /** True while this button's own action is out. */
  readonly busy = input.required<boolean>({ alias: 'appBusy' });

  /**
   * Other reasons the button cannot be pressed - a choice not yet made, another
   * write already in flight - which disable it without claiming it is working.
   */
  // eslint-disable-next-line @angular-eslint/no-input-rename -- prefixed like the selector so it cannot collide with the button's native `disabled`.
  readonly disabled = input(false, { alias: 'appBusyDisabled' });

  private readonly host = inject<ElementRef<HTMLButtonElement>>(ElementRef);
  private readonly renderer = inject(Renderer2);
  private readonly container = inject(ViewContainerRef);

  constructor() {
    effect((onCleanup) => {
      if (!this.busy()) {
        return;
      }

      const button = this.host.nativeElement;

      // Read before anything is written: the ring is given the colour the label
      // was wearing, which is what lets one spinner sit legibly inside a dark
      // button, a light one and a red row link without a rule for each.
      const resting = getComputedStyle(button);
      const ink = resting.color;
      const isPositioned = resting.position !== 'static';

      const spinner = this.container.createComponent(Spinner);
      spinner.setInput('centred', true);
      // The ring is placed by hand rather than left where the container put it,
      // so flush the input now: a frame spent in the flow would shift the label.
      spinner.changeDetectorRef.detectChanges();

      const ring = spinner.location.nativeElement as HTMLElement;
      this.renderer.setStyle(ring, 'color', ink);
      this.renderer.appendChild(button, ring);

      // Set inline rather than through a class. These buttons are reached by page
      // rules as specific as `.admin .row-btn--danger`, and hiding the label has
      // to win against all of them wherever the directive is used.
      if (!isPositioned) {
        this.renderer.setStyle(button, 'position', 'relative');
      }
      this.renderer.setStyle(button, 'color', 'transparent');
      // Disabled buttons are dimmed everywhere in the app; a working one keeps
      // its contrast, because the ring is what says it cannot be pressed and a
      // ring at 40% opacity is not worth turning.
      this.renderer.setStyle(button, 'opacity', '1');
      this.renderer.setStyle(button, 'cursor', 'progress');

      onCleanup(() => {
        spinner.destroy();

        for (const property of BUSY_STYLES) {
          this.renderer.removeStyle(button, property);
        }
      });
    });
  }
}
