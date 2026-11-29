import { describe, it, expect } from 'vitest';
import { fitWithin, photoTag, parsePhotoTag, MAX_PHOTOS } from '../utils/photos';

describe('photos (2026-11-29)', () => {
  it('only ever shrinks, longest side 1280', () => {
    expect(fitWithin(4000, 3000)).toEqual({ w: 1280, h: 960 });
    expect(fitWithin(3000, 4000)).toEqual({ w: 960, h: 1280 });
    expect(fitWithin(400, 300)).toEqual({ w: 400, h: 300 }); // small photos are not stretched up
  });
  it('tags and parses the photo label', () => {
    expect(photoTag(1)).toBe('[Photo]');
    expect(photoTag(3)).toBe('[3 photos]');
    expect(parsePhotoTag('[2 photos] my dog')).toEqual({ count: 2, body: 'my dog' });
    expect(parsePhotoTag('[Image Attached] old one')).toEqual({ count: 1, body: 'old one' });
    expect(parsePhotoTag('just text')).toBeNull();
  });
  it('three photos per message', () => expect(MAX_PHOTOS).toBe(3));
});
