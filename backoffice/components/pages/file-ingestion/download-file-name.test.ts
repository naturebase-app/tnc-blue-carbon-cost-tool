import assert from 'node:assert/strict';
import { test } from 'node:test';
import { getDownloadFileName } from './download-file-name.js';

test('uses the filename from the response header', () => {
  assert.equal(
    getDownloadFileName(
      'attachment; filename="blue-carbon-dataset-2026-12-01.xlsm"',
    ),
    'blue-carbon-dataset-2026-12-01.xlsm',
  );
});

test('falls back to the macro-enabled workbook extension', () => {
  assert.match(
    getDownloadFileName(null),
    /^blue-carbon-dataset-\d{4}-\d{2}-\d{2}\.xlsm$/,
  );
});
