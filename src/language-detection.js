import modelJsonUrl from "@vscode/vscode-languagedetection/model/model.json?url";
import modelWeightsUrl from "@vscode/vscode-languagedetection/model/group1-shard1of1.bin?url";

let tensorflowPromise;
let detectorPromise;

export function initializeTensorflow() {
  if (!tensorflowPromise) {
    tensorflowPromise = (async () => {
      const tf = await import("@tensorflow/tfjs");
      const errors = [];
      for (const backend of ["webgl", "cpu"]) {
        try {
          if (await tf.setBackend(backend)) {
            await tf.ready();
            return { tf, backend };
          }
        } catch (error) {
          errors.push(error);
        }
      }
      throw new AggregateError(errors, "TensorFlow.js WebGL ve CPU backend'lerini başlatamadı.");
    })();
  }
  return tensorflowPromise;
}

async function getDetector() {
  if (!detectorPromise) {
    detectorPromise = (async () => {
      const { ModelOperations } = await import("@vscode/vscode-languagedetection");
      return new ModelOperations({
        modelJsonLoaderFunc: async () => {
          const response = await fetch(modelJsonUrl);
          if (!response.ok) throw new Error(`Dil modeli HTTP ${response.status}`);
          return response.json();
        },
        weightsLoaderFunc: async () => {
          const response = await fetch(modelWeightsUrl);
          if (!response.ok) throw new Error(`Dil modeli ağırlıkları HTTP ${response.status}`);
          return response.arrayBuffer();
        },
        minContentSize: 20,
        maxContentSize: 100_000
      });
    })();
  }
  return detectorPromise;
}

export async function detectLanguage(content) {
  await initializeTensorflow();
  const detector = await getDetector();
  return detector.runModel(content);
}
