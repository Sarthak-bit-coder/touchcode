// Runs a small version of the experiment off the main thread, so the page never freezes.
import { runSeed, type Plan } from './trial.ts';

self.onmessage = (e: MessageEvent<Plan>) => {
  const { speed } = runSeed(e.data, (done) => self.postMessage({ done }));
  self.postMessage({ speed });
};
