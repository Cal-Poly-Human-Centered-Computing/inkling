import { beforeEach, describe, expect, it, vi } from 'vitest';
import { clearDatasetStore, setDataset } from '$lib/utils/datasetStore';
import { loadDatasetFromFile, loadDatasetFromUrl } from '$lib/utils/datasetLoader';
import { loadStudyTaskDataset } from './taskDataset';

vi.mock('$lib/utils/datasetStore', () => ({
  clearDatasetStore: vi.fn(),
  setDataset: vi.fn()
}));

vi.mock('$lib/utils/datasetLoader', () => ({
  loadDatasetFromFile: vi.fn(),
  loadDatasetFromUrl: vi.fn()
}));

describe('loadStudyTaskDataset', () => {
  const dataset = { data: [{ value: 1 }], columns: ['value'] };

  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(setDataset).mockReturnValue(true);
    vi.mocked(loadDatasetFromUrl).mockResolvedValue(dataset);
    vi.mocked(loadDatasetFromFile).mockResolvedValue(dataset);
  });

  it('loads and stores a URL dataset', async () => {
    await loadStudyTaskDataset({
      dataset_url: 'https://example.com/data.csv',
      dataset_text: null,
      dataset_name: 'data.csv'
    });

    expect(loadDatasetFromUrl).toHaveBeenCalledWith('https://example.com/data.csv');
    expect(setDataset).toHaveBeenCalledWith(dataset.data, dataset.columns, {
      url: 'https://example.com/data.csv',
      name: 'data.csv'
    });
    expect(clearDatasetStore).not.toHaveBeenCalled();
  });

  it('parses and stores inline dataset text as a file', async () => {
    await loadStudyTaskDataset({
      dataset_url: null,
      dataset_text: 'value\n1',
      dataset_name: 'inline.csv'
    });

    const file = vi.mocked(loadDatasetFromFile).mock.calls[0][0];
    expect(file.name).toBe('inline.csv');
    expect(await file.text()).toBe('value\n1');
    expect(setDataset).toHaveBeenCalledWith(dataset.data, dataset.columns, { name: 'inline.csv' });
    expect(loadDatasetFromUrl).not.toHaveBeenCalled();
  });

  it('clears the current dataset when a task has no source', async () => {
    await loadStudyTaskDataset({
      dataset_url: null,
      dataset_text: null,
      dataset_name: null
    });

    expect(clearDatasetStore).toHaveBeenCalledOnce();
    expect(loadDatasetFromFile).not.toHaveBeenCalled();
    expect(loadDatasetFromUrl).not.toHaveBeenCalled();
  });

  it('throws if the task dataset cannot be stored', async () => {
    vi.mocked(setDataset).mockReturnValue(false);

    await expect(
      loadStudyTaskDataset({
        dataset_url: 'https://example.com/data.csv',
        dataset_text: null,
        dataset_name: null
      })
    ).rejects.toThrow('Unable to store the task dataset');
  });
});
