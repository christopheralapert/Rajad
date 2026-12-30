import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { joinApiUrl } from '../lib/apiUrl';

describe('joinApiUrl', () => {
  const base = 'https://api.example.test';

  it('preserves absolute URLs and data URLs', () => {
    for (const url of ['https://cdn.example.test/a.jpg', 'http://example.test/a.jpg', '//cdn.example.test/a.jpg', 'data:image/png;base64,AA==']) {
      assert.equal(joinApiUrl(base, url), url);
    }
  });

  it('joins paths with or without a leading slash', () => {
    assert.equal(joinApiUrl(base, '/preview.svg'), base + '/preview.svg');
    assert.equal(joinApiUrl(base, 'preview.svg'), base + '/preview.svg');
  });

  it('handles a trailing slash on the base', () => {
    assert.equal(joinApiUrl(base + '/', '/preview.svg'), base + '/preview.svg');
    assert.equal(joinApiUrl(base + '/', 'preview.svg'), base + '/preview.svg');
  });

  it('preserves empty URLs and uses the site root for an empty base', () => {
    assert.equal(joinApiUrl(base, ''), '');
    assert.equal(joinApiUrl('', '/preview.svg'), '/preview.svg');
    assert.equal(joinApiUrl('', 'preview.svg'), '/preview.svg');
  });
});
