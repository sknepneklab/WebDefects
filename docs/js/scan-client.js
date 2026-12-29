// The page's side of js/scan.js. It measures only while a graph with the results can be seen.

export const TEMPERATURES = [0.4, 0.5, 0.6, 0.7, 0.75, 0.8, 0.85, 0.9, 0.95, 1, 1.05, 1.1, 1.2, 1.3];
export const SIZES = [16, 32, 64];                     // sites on a side

export class ScanClient {
  constructor(onResults) {
    this.results = [];
    this.rounds = 0;
    this.key = '';
    this.running = false;
    this.onResults = onResults;
  }

  /** polar: the part of the polar term, or null for the lattice with one energy */
  want(polar) {
    const key = String(polar);
    if (this.running && key === this.key) return;
    if (key !== this.key) this.results = [];
    this.key = key;
    this.running = true;
    this.worker ??= this.#start();
    this.worker.postMessage({ key, polar });
  }

  stop() {
    if (!this.running) return;
    this.running = false;
    this.worker.postMessage({ stop: true });
  }

  #start() {
    const worker = new Worker(new URL('./scan.js', import.meta.url), { type: 'module' });
    worker.onmessage = ({ data }) => {
      if (data.key !== this.key) return;
      this.results = data.results;
      this.rounds = data.rounds;
      this.onResults();
    };
    return worker;
  }
}
