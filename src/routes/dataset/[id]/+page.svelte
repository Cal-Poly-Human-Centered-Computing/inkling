<script lang="ts">
  import { resolve } from '$app/paths';
  import { page } from '$app/state';
  import { onMount } from 'svelte';
  import type { PageProps } from './$types';
  import {
    datasetDisplayName,
    getSummary,
    readDataset,
    readRows,
    type PersistedDataset
  } from '$lib/utils/datasetStore';
  import { loadDatasetFromUrl } from '$lib/utils/datasetLoader';
  import type { DatasetSummary } from '$lib/utils/datasetSummary';
  import { CHART_WIDTH } from '$lib/components/summaryLayout';
  import QuantitativeSummary from '$lib/components/QuantitativeSummary.svelte';
  import CategoricalSummary from '$lib/components/CategoricalSummary.svelte';
  import TemporalSummary from '$lib/components/TemporalSummary.svelte';

  /** How many rows the preview table shows. */
  const PREVIEW_ROWS = 100;

  /** Route params; `params.id` is the id of the dataset to preview. */
  export let params: PageProps['params'];
  let summary: DatasetSummary | null = null;
  let meta: PersistedDataset | null = null;
  /** The first PREVIEW_ROWS rows, once loaded. */
  let rows: Record<string, unknown>[] = [];
  let totalRows: number | null = null;
  let rowsError: string | null = null;
  let loadingRows = false;

  onMount(async () => {
    // Read the dataset
    summary = getSummary(params.id);
    meta = readDataset(params.id);

    // Files keep their rows; URL datasets don't, so fetch them again
    try {
      let all: Record<string, unknown>[] | null;
      if (meta?.url) {
        loadingRows = true;
        all = (await loadDatasetFromUrl(meta.url)).data;
      } else {
        all = readRows(params.id);
      }
      if (all) {
        rows = all.slice(0, PREVIEW_ROWS);
        totalRows = all.length;
      }
    } catch (err) {
      rowsError = err instanceof Error ? err.message : String(err);
    } finally {
      loadingRows = false;
    }
  });

  $: shown = summary?.columns;

  /** A cell's text: blank for missing values, ISO for dates (URL CSVs parse them into Dates). */
  function formatCell(value: unknown): string {
    if (value === null || value === undefined) return '';
    if (value instanceof Date) return value.toISOString();
    if (typeof value === 'object') return JSON.stringify(value);
    return String(value);
  }
</script>

<section class="section" style="min-height:100vh; background-color: var(--color-bg)">
  <div class="container">
    <!-- Opened in a new tab from a study task: a link to / would leave study mode -->
    {#if page.url.searchParams.get('from') === 'study'}
      <p class="has-text-grey">Close this tab to return to your task.</p>
    {:else}
      <p><a href={resolve('/')}>← Back to the editor</a></p>
    {/if}
    <h1 class="title">{meta ? datasetDisplayName(meta) : `Dataset ${params.id}`}</h1>

    <!-- column summary goes here -->
    <table class="table">
      <thead>
        <tr class="is-family-code">
          {#each shown as col (col.name)}
            <th>{col.name}</th>
          {/each}
        </tr>
        <tr>
          {#each shown as col (col.name)}
            <th class="has-text-grey-light">{col.type}</th>
          {/each}
        </tr>
        <tr>
          {#each shown as col (col.name)}
            <th>
              {#if col.type === 'quantitative'}
                <QuantitativeSummary summary={col} />
              {:else if col.type === 'nominal' || col.type === 'ordinal'}
                <CategoricalSummary summary={col} />
              {:else if col.type === 'temporal'}
                <TemporalSummary summary={col} />
              {/if}
            </th>
          {/each}
        </tr>
      </thead>
      <tbody>
        <!-- Between the charts and the rows, so it's clear only the rows are cut to the first 100 -->
        {#if loadingRows || rowsError || totalRows !== null}
          <tr>
            <td class="rows-note" colspan={shown?.length ?? 1}>
              {#if loadingRows}
                <span class="has-text-grey">Loading rows…</span>
              {:else if rowsError}
                <span class="has-text-danger">Couldn't load the rows: {rowsError}</span>
              {:else if totalRows !== null}
                <span class="has-text-grey">
                  {totalRows > PREVIEW_ROWS
                    ? `Showing the first ${PREVIEW_ROWS} of ${totalRows} rows`
                    : `${totalRows} rows`}
                </span>
              {/if}
            </td>
          </tr>
        {/if}
        <!-- Each column's cells are as wide as its chart; long values are cut short, full value in the tooltip -->
        {#each rows as row, i (i)}
          <tr>
            {#each shown ?? [] as col (col.name)}
              {@const text = formatCell(row[col.name])}
              <td>
                <div
                  class="cell"
                  class:is-number={col.type === 'quantitative'}
                  style="width: {CHART_WIDTH}px"
                  title={text}
                >
                  {text}
                </div>
              </td>
            {/each}
          </tr>
        {/each}
      </tbody>
    </table>
  </div>
</section>

<style>
  /* Vertical lines between columns */
  th + th,
  td + td {
    border-left: 1px solid var(--bulma-border);
  }

  .cell {
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .cell.is-number {
    text-align: right;
    font-variant-numeric: tabular-nums;
  }
</style>
