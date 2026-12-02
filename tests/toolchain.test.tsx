import assert from 'node:assert/strict';
import { test } from 'node:test';
import { renderToStaticMarkup } from 'react-dom/server';
import { z } from 'zod';

test('the toolchain transforms JSX and executes schema validation', () => {
  const fixture = z.string().min(1);
  assert.equal(fixture.safeParse('').success, false);
  assert.equal(
    renderToStaticMarkup(<p>{fixture.parse('Toolchain check')}</p>),
    '<p>Toolchain check</p>',
  );
});
