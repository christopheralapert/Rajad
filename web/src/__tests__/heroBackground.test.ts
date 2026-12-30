import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { HeroBackground } from '../pages/HeroBackground';

describe('HeroBackground', () => {
  const render = (reducedMotion: boolean) =>
    renderToStaticMarkup(createElement(HeroBackground, { base: '/trails/', reducedMotion }));

  it('loads the video from the media folder under the site base', () => {
    assert.equal(render(false).includes('src="/trails/media/hero.mp4"'), true);
  });

  it('renders only the image for reduced motion', () => {
    const html = render(true);
    assert.equal(html.includes('<img'), true);
    assert.equal(html.includes('src="/trails/images/hero.jpg"'), true);
    assert.equal(html.includes('<video'), false);
  });
});
