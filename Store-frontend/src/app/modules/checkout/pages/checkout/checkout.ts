import { CurrencyPipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { NonNullableFormBuilder } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { ShippingAddressBody } from '@app/core/models/interfaces/order';
import { BusyButton } from '@app/shared/directives/busy-button';
import {
  AddressForm,
  addressFormGroup,
  addressFrom,
} from '../../components/address-form/address-form';
import { CheckoutStore, NEW_ADDRESS } from '../../data-access/checkout-store';

/**
 * The last step before an order exists: where it is going, what is in it, and
 * what it comes to. Placing it turns the cart into an order and opens that order.
 *
 * Behind `authGuard` - the API checks out the caller's own cart, by token.
 */
@Component({
  selector: 'app-checkout',
  imports: [CurrencyPipe, RouterLink, AddressForm, BusyButton],
  templateUrl: './checkout.html',
  styleUrl: './checkout.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
  providers: [CheckoutStore],
})
export class Checkout {
  private readonly store = inject(CheckoutStore);
  private readonly router = inject(Router);

  protected readonly NEW_ADDRESS = NEW_ADDRESS;

  protected readonly items = this.store.items;
  protected readonly unitCount = this.store.unitCount;
  protected readonly subtotal = this.store.subtotal;
  protected readonly shippingAmount = this.store.shippingAmount;
  protected readonly total = this.store.total;
  protected readonly isCartLoaded = this.store.isCartLoaded;
  protected readonly isCartEmpty = this.store.isCartEmpty;
  protected readonly cartError = this.store.cartError;

  protected readonly savedAddresses = this.store.savedAddresses;
  protected readonly isLoadingAddresses = this.store.isLoadingAddresses;
  protected readonly selectedAddressKey = this.store.selectedAddressKey;
  protected readonly selectedAddress = this.store.selectedAddress;
  protected readonly usesNewAddress = this.store.usesNewAddress;
  protected readonly isChoosingAddress = this.store.isChoosingAddress;

  protected readonly isPlacing = this.store.isPlacing;
  protected readonly canPlaceOrder = this.store.canPlaceOrder;
  protected readonly serverFields = this.store.serverFields;

  protected readonly addressForm = addressFormGroup(inject(NonNullableFormBuilder));
  protected readonly submitted = signal(false);

  /**
   * What the API refused about a saved address. Its form is not on screen, so the
   * messages have nowhere else to go.
   */
  protected readonly savedAddressErrors = computed(() =>
    this.usesNewAddress() ? [] : Object.values(this.serverFields()).flat(),
  );

  protected chooseAddress(key: string): void {
    this.store.chooseAddress(key);
  }

  protected changeAddress(): void {
    this.store.changeAddress();
  }

  protected placeOrder(): void {
    this.submitted.set(true);

    const address = this.addressToSend();
    if (!address) {
      return;
    }

    this.store
      .placeOrder(address)
      .subscribe((order) => void this.router.navigate(['/orders', order.id]));
  }

  private addressToSend(): ShippingAddressBody | null {
    if (!this.usesNewAddress()) {
      return this.selectedAddress();
    }

    if (this.addressForm.invalid) {
      this.addressForm.markAllAsTouched();
      return null;
    }

    return addressFrom(this.addressForm);
  }
}
