import assert from 'node:assert/strict';
import { test } from 'node:test';
import { getPublicApiUrl } from './api-url.js';

test('uses localhost when the browser URL falls back to the Docker host URL', () => {
  assert.equal(
    getPublicApiUrl('http://host.docker.internal:4000'),
    'http://localhost:4000',
  );
});

test('uses localhost for an explicitly configured Docker host URL', () => {
  assert.equal(
    getPublicApiUrl(
      'http://host.docker.internal:4000',
      'http://host.docker.internal:4000',
    ),
    'http://localhost:4000',
  );
});

test('preserves an explicitly configured browser URL', () => {
  assert.equal(
    getPublicApiUrl(
      'http://host.docker.internal:4000',
      'https://api.example.com',
    ),
    'https://api.example.com',
  );
});

test('preserves API URLs that are already browser-accessible', () => {
  assert.equal(
    getPublicApiUrl('https://api.example.com'),
    'https://api.example.com',
  );
});
