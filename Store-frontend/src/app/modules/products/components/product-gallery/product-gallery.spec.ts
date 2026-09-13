import { ComponentFixture, TestBed } from '@angular/core/testing';
import { ProductGallery } from './product-gallery';

const IMAGES = [
  'https://cdn.example/one.webp',
  'https://cdn.example/two.webp',
  'https://cdn.example/three.webp',
];

describe('ProductGallery', () => {
  let fixture: ComponentFixture<ProductGallery>;
  let element: HTMLElement;

  const stage = () => element.querySelector<HTMLImageElement>('.gallery__image');
  const thumbs = () =>
    Array.from(element.querySelectorAll<HTMLButtonElement>('.gallery__thumbs .thumb'));
  const activeThumb = () =>
    thumbs().findIndex((thumb) => thumb.classList.contains('thumb--active'));
  const lightbox = () => element.querySelector('.lightbox');

  const click = (selector: string) => {
    element.querySelector<HTMLButtonElement>(selector)?.click();
    fixture.detectChanges();
  };

  const escape = () => {
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    fixture.detectChanges();
  };

  const render = (images: readonly string[] = IMAGES) => {
    fixture.componentRef.setInput('images', images);
    fixture.componentRef.setInput('alt', 'Radiance Renewal Serum');
    fixture.detectChanges();
  };

  beforeEach(async () => {
    await TestBed.configureTestingModule({ imports: [ProductGallery] }).compileComponents();

    fixture = TestBed.createComponent(ProductGallery);
    element = fixture.nativeElement as HTMLElement;
  });

  it('opens on the first image and offers a thumbnail for every one', () => {
    render();

    expect(stage()?.getAttribute('src')).toBe(IMAGES[0]);
    expect(thumbs().map((thumb) => thumb.querySelector('img')?.getAttribute('src'))).toEqual([
      ...IMAGES,
    ]);
    expect(activeThumb()).toBe(0);
  });

  it('shows the thumbnail that was picked', () => {
    render();
    thumbs()[2].click();
    fixture.detectChanges();

    expect(stage()?.getAttribute('src')).toBe(IMAGES[2]);
    expect(activeThumb()).toBe(2);
    expect(thumbs()[2].getAttribute('aria-pressed')).toBe('true');
  });

  it('counts where the shopper is', () => {
    render();
    click('.gallery__arrow--next');

    expect(element.querySelector('.gallery__counter')?.textContent?.trim()).toBe('2 / 3');
  });

  it('wraps round in both directions rather than stopping at the ends', () => {
    render();

    click('.gallery__arrow--prev');
    expect(stage()?.getAttribute('src')).toBe(IMAGES[2]);

    click('.gallery__arrow--next');
    expect(stage()?.getAttribute('src')).toBe(IMAGES[0]);
  });

  // One picture is not a gallery: the furniture would only be noise.
  it('drops the rail, the arrows and the counter for a single image', () => {
    render([IMAGES[0]]);

    expect(element.querySelector('.gallery')?.classList).toContain('gallery--single');
    expect(thumbs()).toEqual([]);
    expect(element.querySelector('.gallery__arrow')).toBeNull();
    expect(element.querySelector('.gallery__counter')).toBeNull();
  });

  it('enlarges the chosen image and closes again on Escape', () => {
    render();
    thumbs()[1].click();
    fixture.detectChanges();

    click('.gallery__zoom');
    expect(lightbox()?.querySelector('img')?.getAttribute('src')).toBe(IMAGES[1]);

    escape();
    expect(lightbox()).toBeNull();
  });

  it('walks the images with the arrow keys while enlarged', () => {
    render();
    click('.gallery__zoom');

    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight', bubbles: true }));
    fixture.detectChanges();

    expect(lightbox()?.querySelector('img')?.getAttribute('src')).toBe(IMAGES[1]);
    expect(stage()?.getAttribute('src')).toBe(IMAGES[1]);
  });

  it('goes back to the first image when the product changes underneath it', () => {
    render();
    thumbs()[2].click();
    fixture.detectChanges();

    render(['https://cdn.example/other.webp', 'https://cdn.example/other-2.webp']);

    expect(stage()?.getAttribute('src')).toBe('https://cdn.example/other.webp');
    expect(activeThumb()).toBe(0);
  });
});
