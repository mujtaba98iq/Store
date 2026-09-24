import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { Router } from '@angular/router';
import { AuthStore } from '@app/core/services/common/auth-store';
import { imageDeliveryUrl } from '@app/core/utils/image-delivery';
import { Modal } from '@app/shared/components/modal/modal';
import { ProductCard } from '@app/shared/components/product-card/product-card';
import { ProductForm } from '../../components/product-form/product-form';
import { ProductsStore } from '../../data-access/products-store';
import { Product } from '../../models/product.model';
import { productImageUrl } from '../../utils/product-image';

/**
 * The catalogue lays its cards out at `minmax(14rem, 1fr)`, so a card's image
 * band is rarely wider than 400px - this is that, doubled, so it still reads
 * sharp on a dense screen without pulling the whole upload down.
 */
const CARD_IMAGE_WIDTH = 800;

@Component({
  selector: 'app-products',
  imports: [Modal, ProductCard, ProductForm],
  templateUrl: './products.html',
  styleUrl: './products.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
  providers: [ProductsStore],
})
export class Products {
  private readonly auth = inject(AuthStore);
  private readonly store = inject(ProductsStore);
  private readonly router = inject(Router);

  protected readonly isAdmin = this.auth.isAdmin;

  // The catalogue state lives in the store; the page only renders it.
  protected readonly sortOptions = this.store.sortOptions;
  protected readonly searchInput = this.store.searchInput;
  protected readonly activeCategoryId = this.store.activeCategoryId;
  protected readonly sortKey = this.store.sortKey;
  protected readonly page = this.store.page;
  protected readonly isLoading = this.store.isLoading;
  protected readonly items = this.store.items;
  protected readonly totalCount = this.store.totalCount;
  protected readonly totalPages = this.store.totalPages;
  protected readonly errorMessage = this.store.errorMessage;
  protected readonly categoryList = this.store.categoryList;
  protected readonly filters = this.store.filters;

  /**
   * Uploaded image first, then the legacy imagePath - resolved once per page of
   * products rather than once per card per render. `productImageUrl` copies and
   * sorts the product's uploads to decide, and the template asks for every card's
   * image on every change detection: once per keystroke in the search box, once
   * per cart write, once per navigation. Keyed by id, so the template still reads
   * it the same way.
   */
  private readonly imagesByProductId = computed(
    () =>
      new Map(
        this.items().map((product) => [
          product.id,
          imageDeliveryUrl(productImageUrl(product), CARD_IMAGE_WIDTH),
        ]),
      ),
  );

  protected imageFor(product: Product): string {
    return this.imagesByProductId().get(product.id) ?? '';
  }

  protected readonly editing = signal<Product | null>(null);
  protected readonly isFormOpen = signal(false);

  protected selectCategory(categoryId: string | null): void {
    this.store.selectCategory(categoryId);
  }

  protected onSearch(event: Event): void {
    this.store.setSearch((event.target as HTMLInputElement).value);
  }

  protected onSortChange(event: Event): void {
    this.store.setSort((event.target as HTMLSelectElement).value);
  }

  protected clearFilters(): void {
    this.store.clearFilters();
  }

  protected goToPage(page: number): void {
    this.store.goToPage(page);
  }

  protected retry(): void {
    this.store.reload();
  }

  protected openCreate(): void {
    this.editing.set(null);
    this.isFormOpen.set(true);
  }

  protected openEdit(product: Product): void {
    this.editing.set(product);
    this.isFormOpen.set(true);
  }

  protected closeForm(): void {
    this.isFormOpen.set(false);
  }

  // The store announced the save; the page only has to close up and refetch.
  protected onSaved(): void {
    this.isFormOpen.set(false);
    this.store.reload();
  }

  /**
   * A product is not buyable on its own - a variant is what goes in a cart - so the
   * card opens the product page, where the size and the count are chosen.
   */
  protected openDetails(product: Product): void {
    void this.router.navigate(['/products', product.id]);
  }
}
