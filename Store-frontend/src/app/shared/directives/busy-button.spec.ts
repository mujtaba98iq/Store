import { ChangeDetectionStrategy, Component, signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { BusyButton } from './busy-button';

@Component({
  selector: 'app-busy-host',
  imports: [BusyButton],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <button
      class="btn btn--dark"
      type="button"
      [appBusy]="saving()"
      [appBusyDisabled]="blocked()"
      (click)="presses.set(presses() + 1)"
    >
      Save changes
    </button>
  `,
})
class BusyHost {
  readonly saving = signal(false);
  readonly blocked = signal(false);
  readonly presses = signal(0);
}

describe('BusyButton', () => {
  let fixture: ComponentFixture<BusyHost>;
  let host: BusyHost;
  let button: HTMLButtonElement;

  const render = () => fixture.detectChanges();
  const ring = () => button.querySelector('app-spinner');

  beforeEach(async () => {
    await TestBed.configureTestingModule({ imports: [BusyHost] }).compileComponents();

    fixture = TestBed.createComponent(BusyHost);
    host = fixture.componentInstance;
    button = (fixture.nativeElement as HTMLElement).querySelector('button')!;
    render();
  });

  it('leaves an idle button exactly as it was authored', () => {
    expect(ring()).toBeNull();
    expect(button.disabled).toBe(false);
    expect(button.getAttribute('aria-busy')).toBeNull();
    expect(button.style.color).toBe('');
  });

  it('turns a ring inside the button while the action is out', () => {
    host.saving.set(true);
    render();

    expect(ring()).not.toBeNull();
    expect(button.getAttribute('aria-busy')).toBe('true');
    // Laid over the middle of the button rather than added to its content, which
    // is what leaves the box the size it was.
    expect(ring()!.classList).toContain('spinner--centred');
  });

  it('gives the ring the colour the label was wearing', () => {
    button.style.color = 'rgb(10, 20, 30)';
    host.saving.set(true);
    render();

    // Read off the button before the label went transparent - inheriting would
    // have left the ring as invisible as the text it stands in for.
    expect((ring() as HTMLElement).style.color).toBe('rgb(10, 20, 30)');
  });

  it('keeps the label in place so the button does not change size', () => {
    host.saving.set(true);
    render();

    // Still in the box, still measured - only invisible, with the ring over it.
    expect(button.textContent).toContain('Save changes');
    expect(button.style.color).toBe('transparent');
  });

  it('refuses a second press while the first is still working', () => {
    host.saving.set(true);
    render();

    button.click();

    expect(button.disabled).toBe(true);
    expect(host.presses()).toBe(0);
  });

  it('stops and cleans up however the request ended', () => {
    host.saving.set(true);
    render();
    host.saving.set(false);
    render();

    expect(ring()).toBeNull();
    expect(button.disabled).toBe(false);
    expect(button.getAttribute('aria-busy')).toBeNull();
    expect(button.style.color).toBe('');
    expect(button.style.cursor).toBe('');

    button.click();
    expect(host.presses()).toBe(1);
  });

  // What every successful save does: the dialog closes on the result, which tears
  // the form down while the flag that put its button to work is still set.
  it('survives being destroyed with the ring still turning', () => {
    host.saving.set(true);
    render();

    expect(() => fixture.destroy()).not.toThrow();
  });

  it('disables without a ring for reasons that are not work in flight', () => {
    host.blocked.set(true);
    render();

    expect(button.disabled).toBe(true);
    expect(ring()).toBeNull();
    expect(button.getAttribute('aria-busy')).toBeNull();
  });
});
