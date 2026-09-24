import { NgOptimizedImage } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { imageDeliveryUrl } from '@app/core/utils/image-delivery';
import { ProductCard } from '@app/shared/components/product-card/product-card';
import { Product } from '@app/modules/products/models/product.model';
import { productImageUrl } from '@app/modules/products/utils/product-image';
import { FeaturedProductStore } from '../../data-access/featured-product-store';
import { AvatarStack } from '../../components/avatar-stack/avatar-stack';

/** The hero card draws its image in a band a few hundred pixels wide; this is
 *  that, doubled, so it still reads sharp on a dense screen. */
const CARD_IMAGE_WIDTH = 800;

@Component({
  selector: 'app-home',
  imports: [NgOptimizedImage, RouterLink, AvatarStack, ProductCard],
  templateUrl: './home.html',
  styleUrl: './home.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
  providers: [FeaturedProductStore],
})
export class Home {
  private readonly store = inject(FeaturedProductStore);
  private readonly router = inject(Router);

  /** The hero shows the newest product the catalogue has, image and all. */
  protected readonly featured = this.store.featured;

  /**
   * Resolved once per product rather than on every render, and asked for at the
   * size the hero card draws it - the upload behind it can be several megabytes.
   */
  protected readonly featuredImage = computed(() => {
    const product = this.featured();
    return product ? imageDeliveryUrl(productImageUrl(product), CARD_IMAGE_WIDTH) : '';
  });

  protected readonly avatars = signal<readonly string[]>([
    'images/avatar-1.svg',
    'images/avatar-2.svg',
    'images/avatar-3.svg',
    'images/avatar-4.svg',
  ]);

  protected readonly customerCount = signal('60k');

  /**
   * A product is not buyable on its own - a variant is what goes in a cart - so
   * the hero card opens the product page, where the size and the count are
   * chosen. The same move the catalogue's cards make.
   */
  protected openDetails(product: Product): void {
    void this.router.navigate(['/products', product.id]);
  }
}
