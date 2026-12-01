import { afterEach, expect, test, vi } from 'vitest';
import { render } from 'vitest-browser-svelte';
import 'bulma/css/bulma.min.css';
import { readCurrentDataset, setDataset } from '$lib/utils/datasetStore';
import DatasetPage from './+page.svelte';

// The page reads `?from=study` from the URL, which there isn't outside a running app
vi.mock('$app/state', () => ({ page: { url: new URL('http://localhost/dataset/test') } }));

afterEach(() => {
  localStorage.clear();
});

/** Stores an uploaded-file dataset with `count` rows and opens its preview page. */
async function openPreview(count: number) {
  const rows = Array.from({ length: count }, (_, i) => ({ n: i, label: `item ${i}` }));
  setDataset(rows, ['n', 'label'], { name: 'items.csv' });
  return render(DatasetPage, { params: { id: readCurrentDataset()!.id } });
}

/** Data rows in the table, leaving out the row-count note above them. */
function dataRows(container: HTMLElement) {
  return [...container.querySelectorAll('tbody tr')].filter(
    (tr) => !tr.querySelector('.rows-note')
  );
}

test('shows only the first 100 rows of a larger dataset', async () => {
  const screen = await openPreview(150);

  await expect.element(screen.getByText('Showing the first 100 of 150 rows')).toBeVisible();
  expect(dataRows(screen.container)).toHaveLength(100);
});

test('shows every row of a dataset under 100 rows', async () => {
  const screen = await openPreview(40);

  await expect.element(screen.getByText('40 rows')).toBeVisible();
  expect(dataRows(screen.container)).toHaveLength(40);
});
