import { describe, expect, it } from 'vitest';
import { imageDeliveryUrl } from './image-delivery';

const ENDPOINT = 'https://res.cloudinary.com/lvkdjyco/image/upload';

describe('imageDeliveryUrl', () => {
  it('asks for the size and format the page needs', () => {
    expect(imageDeliveryUrl(`${ENDPOINT}/v1712345678/store/abc123.jpg`, 800)).toBe(
      `${ENDPOINT}/f_auto,q_auto,c_limit,w_800/v1712345678/store/abc123.jpg`,
    );
  });

  it('transforms a URL that carries no version', () => {
    expect(imageDeliveryUrl(`${ENDPOINT}/store/abc123.jpg`, 400)).toBe(
      `${ENDPOINT}/f_auto,q_auto,c_limit,w_400/store/abc123.jpg`,
    );
  });

  it('leaves a URL that already carries transformations alone', () => {
    const transformed = `${ENDPOINT}/w_300/v1712345678/store/abc123.jpg`;
    expect(imageDeliveryUrl(transformed, 800)).toBe(transformed);
  });

  // The legacy imagePath column points at hosts that know nothing about this.
  it('returns a non-Cloudinary URL untouched', () => {
    expect(imageDeliveryUrl('https://cdn.example/legacy.png', 800)).toBe(
      'https://cdn.example/legacy.png',
    );
  });

  it('returns a local asset untouched', () => {
    expect(imageDeliveryUrl('images/Home.jpg', 800)).toBe('images/Home.jpg');
  });

  it('returns an empty source untouched, which is what the card draws a placeholder for', () => {
    expect(imageDeliveryUrl('', 800)).toBe('');
  });
});
