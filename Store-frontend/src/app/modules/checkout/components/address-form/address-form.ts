import { ChangeDetectionStrategy, Component, input } from '@angular/core';
import {
  FormControl,
  FormGroup,
  NonNullableFormBuilder,
  ReactiveFormsModule,
  ValidatorFn,
  Validators,
} from '@angular/forms';
import { ShippingAddressBody } from '@app/core/models/interfaces/order';
import { FieldErrors } from '@app/core/utils/api-error';

/** Matches `RestApi.Orders.ShippingAddressRequestValidator`. */
const TEXT_MAX = 100;
const PHONE_MIN = 7;
const PHONE_MAX = 20;

/** Where the shop delivers, so the box starts filled in for nearly everyone. */
const DEFAULT_COUNTRY = 'Iraq';

export interface AddressControls {
  readonly fullName: FormControl<string>;
  readonly phoneNumber: FormControl<string>;
  readonly country: FormControl<string>;
  readonly city: FormControl<string>;
  readonly area: FormControl<string>;
  readonly street: FormControl<string>;
  readonly building: FormControl<string>;
}

type AddressField = keyof AddressControls;

interface FieldSpec {
  readonly name: AddressField;
  readonly label: string;
  readonly autocomplete: string;
  readonly type: string;
  readonly hint: string;
  /** Spans both columns on a wide screen. */
  readonly wide?: boolean;
}

const FIELDS: readonly FieldSpec[] = [
  {
    name: 'fullName',
    label: 'Full name',
    autocomplete: 'name',
    type: 'text',
    hint: 'Who the parcel is addressed to.',
  },
  {
    name: 'phoneNumber',
    label: 'Phone number',
    autocomplete: 'tel',
    type: 'tel',
    hint: `The number the courier calls on arrival, ${PHONE_MIN} to ${PHONE_MAX} characters.`,
  },
  {
    name: 'country',
    label: 'Country',
    autocomplete: 'country-name',
    type: 'text',
    hint: 'Required.',
  },
  { name: 'city', label: 'City', autocomplete: 'address-level2', type: 'text', hint: 'Required.' },
  {
    name: 'area',
    label: 'Area (optional)',
    autocomplete: 'address-level3',
    type: 'text',
    hint: 'District or neighbourhood.',
    wide: true,
  },
  {
    name: 'street',
    label: 'Street',
    autocomplete: 'address-line1',
    type: 'text',
    hint: 'Required.',
  },
  {
    name: 'building',
    label: 'Building',
    autocomplete: 'address-line2',
    type: 'text',
    hint: 'House or building number.',
  },
];

/** Whitespace alone is refused by the API, so it is refused here too. */
const notBlank: ValidatorFn = (control) =>
  String(control.value ?? '').trim() ? null : { required: true };

/** Builds the group the form binds to. The page owns it, so it can submit it. */
export function addressFormGroup(builder: NonNullableFormBuilder): FormGroup<AddressControls> {
  const text = [notBlank, Validators.maxLength(TEXT_MAX)];

  return builder.group({
    fullName: builder.control('', text),
    phoneNumber: builder.control('', [
      notBlank,
      Validators.minLength(PHONE_MIN),
      Validators.maxLength(PHONE_MAX),
    ]),
    country: builder.control(DEFAULT_COUNTRY, text),
    city: builder.control('', text),
    area: builder.control('', [Validators.maxLength(TEXT_MAX)]),
    street: builder.control('', text),
    building: builder.control('', text),
  });
}

/** The group's value, trimmed and shaped as the API takes it. */
export function addressFrom(group: FormGroup<AddressControls>): ShippingAddressBody {
  const value = group.getRawValue();
  const area = value.area.trim();

  return {
    fullName: value.fullName.trim(),
    phoneNumber: value.phoneNumber.trim(),
    country: value.country.trim(),
    city: value.city.trim(),
    area: area || null,
    street: value.street.trim(),
    building: value.building.trim(),
  };
}

/**
 * The inputs for a delivery address. It only renders the group it is given - the
 * checkout page builds it, checks it and sends it - plus whatever the API said
 * about each field.
 */
@Component({
  selector: 'app-address-form',
  imports: [ReactiveFormsModule],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="address-form" [formGroup]="group()">
      @for (field of fields; track field.name) {
        <div class="form__row" [class.form__row--wide]="field.wide">
          <label class="form__label" [attr.for]="'address-' + field.name">{{ field.label }}</label>
          <input
            class="form__control"
            [id]="'address-' + field.name"
            [type]="field.type"
            [attr.autocomplete]="field.autocomplete"
            [attr.aria-invalid]="showError(field.name)"
            [formControlName]="field.name"
          />
          <p class="form__hint" [class.form__hint--error]="showError(field.name)">
            {{ field.hint }}
          </p>
          @for (message of messagesFor(field.name); track message) {
            <p class="form__hint form__hint--error">{{ message }}</p>
          }
        </div>
      }
    </div>
  `,
  styles: `
    :host {
      display: block;
    }

    .address-form {
      display: grid;
      gap: 1rem;
    }

    @media (min-width: 640px) {
      .address-form {
        grid-template-columns: repeat(2, minmax(0, 1fr));
      }

      .form__row--wide {
        grid-column: 1 / -1;
      }
    }

    .form__row {
      display: grid;
      align-content: start;
      gap: 0.35rem;
    }

    .form__label {
      font-size: 0.75rem;
      font-weight: 500;
      letter-spacing: 0.14em;
      text-transform: uppercase;
      color: var(--STOR-ink-soft);
    }

    .form__control {
      width: 100%;
      min-height: 2.75rem;
      padding: 0.5rem 0.75rem;
      background: var(--STOR-surface);
      border: 1px solid var(--STOR-line);
      border-radius: 2px;
      font: inherit;
      color: inherit;
    }

    .form__control[aria-invalid='true'] {
      border-color: #7c2016;
    }

    .form__hint {
      color: var(--STOR-ink-soft);
      font-size: 0.8125rem;
    }

    .form__hint--error {
      color: #7c2016;
    }
  `,
})
export class AddressForm {
  readonly group = input.required<FormGroup<AddressControls>>();

  /** True once the shopper has tried to place the order, so every miss shows. */
  readonly submitted = input(false);

  readonly serverFields = input<FieldErrors>({});

  protected readonly fields = FIELDS;

  protected showError(field: AddressField): boolean {
    const control = this.group().controls[field];
    return (control.touched || this.submitted()) && control.invalid;
  }

  /**
   * The API names nested fields by their path - `ShippingAddress.FullName` - so
   * a message is matched on the last segment, whatever came before it.
   */
  protected messagesFor(field: AddressField): readonly string[] {
    const fromServer = this.serverFields();
    const match = Object.keys(fromServer).find(
      (key) => key.split('.').at(-1)?.toLowerCase() === field.toLowerCase(),
    );
    return match ? fromServer[match] : [];
  }
}
