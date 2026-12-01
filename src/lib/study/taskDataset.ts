import { loadDatasetFromFile, loadDatasetFromUrl } from '$lib/utils/datasetLoader';
import { clearDatasetStore, setDataset } from '$lib/utils/datasetStore';
import type { StudyTask } from './config';

export async function loadStudyTaskDataset(
  task: Pick<StudyTask, 'dataset_url' | 'dataset_text' | 'dataset_name'>
) {
  if (task.dataset_url !== null) {
    const dataset = await loadDatasetFromUrl(task.dataset_url);
    if (
      !setDataset(dataset.data, dataset.columns, {
        url: task.dataset_url,
        name: task.dataset_name ?? undefined
      })
    ) {
      throw new Error('Unable to store the task dataset in the browser.');
    }
    return;
  }

  if (task.dataset_text !== null) {
    const file = new File([task.dataset_text], task.dataset_name ?? 'task-dataset');
    const dataset = await loadDatasetFromFile(file);
    if (!setDataset(dataset.data, dataset.columns, { name: task.dataset_name ?? undefined })) {
      throw new Error('Unable to store the task dataset in the browser.');
    }
    return;
  }

  clearDatasetStore();
}
