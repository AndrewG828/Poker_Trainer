/**
 * Asks the browser to keep the app for times without a connection. Nothing depends
 * on it: some browsers and most embedded pages say no.
 */
export async function keepOffline(): Promise<void> {
  try {
    await navigator.serviceWorker?.register('./sw.js');
  } catch {
    // Then the app needs a connection to open, as every page does.
  }
}
