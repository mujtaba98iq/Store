import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  computed,
  effect,
  input,
  linkedSignal,
  signal,
  viewChild,
} from '@angular/core';

/**
 * Every picture a product has, as one piece of furniture: a large stage, a rail of
 * thumbnails beside it, and a full-screen view for the shopper who wants to look
 * closer. A shop sells on its photographs, so all of them are reachable rather
 * than only the primary one.
 *
 * The list is given already ordered and already filtered to fetchable URLs -
 * `productImageUrls` decides what is worth showing; this only decides how.
 */
@Component({
  selector: 'app-product-gallery',
  templateUrl: './product-gallery.html',
  styleUrl: './product-gallery.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: {
    // Escape and the arrow keys have to be heard wherever focus went once the
    // full-screen view is open, and it renders outside this component's box.
    '(document:keydown.escape)': 'close()',
    '(document:keydown.arrowleft)': 'stepWhileZoomed(-1)',
    '(document:keydown.arrowright)': 'stepWhileZoomed(1)',
  },
})
export class ProductGallery {
  readonly images = input.required<readonly string[]>();

  /** The product's name: what each photograph is a photograph of. */
  readonly alt = input('');

  private readonly closeButton = viewChild<ElementRef<HTMLButtonElement>>('closeButton');

  /** Back to the first picture whenever the product underneath changes. */
  protected readonly activeIndex = linkedSignal<readonly string[], number>({
    source: this.images,
    computation: () => 0,
  });

  protected readonly activeImage = computed(() => this.images()[this.activeIndex()] ?? '');

  /** One photograph needs no rail, no arrows and no counter. */
  protected readonly hasMany = computed(() => this.images().length > 1);

  protected readonly isZoomed = signal(false);

  constructor() {
    // Opening moves focus into the overlay so the keyboard is not left behind on
    // the page underneath, and closing hands it back to whatever opened it.
    effect(() => {
      const button = this.closeButton();
      if (button) {
        button.nativeElement.focus();
      }
    });

    effect((onCleanup) => {
      if (!this.isZoomed()) {
        return;
      }

      const previous = document.activeElement as HTMLElement | null;
      const scroll = document.body.style.overflow;
      document.body.style.overflow = 'hidden';

      onCleanup(() => {
        document.body.style.overflow = scroll;
        previous?.focus();
      });
    });
  }

  protected label(index: number): string {
    return `${this.alt() || 'Product'}, image ${index + 1} of ${this.images().length}`;
  }

  protected select(index: number): void {
    this.activeIndex.set(index);
  }

  /** Wraps, so the rail can be walked round in either direction without a dead end. */
  protected step(by: number): void {
    const count = this.images().length;
    if (count) {
      this.activeIndex.set((this.activeIndex() + by + count) % count);
    }
  }

  protected stepWhileZoomed(by: number): void {
    if (this.isZoomed()) {
      this.step(by);
    }
  }

  protected open(): void {
    this.isZoomed.set(true);
  }

  protected close(): void {
    this.isZoomed.set(false);
  }
}
