import { pipeline, env, TextStreamer } from "https://cdn.jsdelivr.net/npm/@huggingface/transformers@3.8.1";

const MODEL = "onnx-community/Qwen2.5-0.5B-Instruct";
env.allowLocalModels = false;
env.allowRemoteModels = true;
env.useBrowserCache = true;
env.backends.onnx.wasm.numThreads = 1;

let generator = null;
let loading = null;
let busy = false;

async function hasUsableWebGPU() {
  if (!navigator.gpu || typeof navigator.gpu.requestAdapter !== "function") return false;
  try {
    const adapter = await navigator.gpu.requestAdapter();
    return !!adapter;
  } catch (error) {
    console.warn("WebGPU adapter check failed; using WASM:", error);
    return false;
  }
}

async function getModel() {
  if (generator) return generator;
  if (loading) return loading;

  loading = (async () => {
    const progress_callback = (p) => {
      if (p.status === "progress") {
        const percent = Number.isFinite(p.progress) ? Math.round(p.progress) : null;
        self.postMessage({
          type: "progress",
          text: percent === null ? "Downloading AI model…" : "Downloading AI model: " + percent + "%"
        });
      } else if (p.status === "initiate") {
        self.postMessage({ type: "status", text: "Starting model download…" });
      } else if (p.status === "done") {
        self.postMessage({ type: "status", text: "Model file ready…" });
      }
    };

    let pipe = null;
    const gpuAvailable = await hasUsableWebGPU();

    if (gpuAvailable) {
      try {
        self.postMessage({ type: "status", text: "GPU available — preparing acceleration…" });
        pipe = await pipeline("text-generation", MODEL, {
          device: "webgpu",
          dtype: "q4f16",
          progress_callback
        });
      } catch (error) {
        console.warn("WebGPU model load failed; falling back to CPU/WASM:", error);
        self.postMessage({ type: "status", text: "GPU unavailable — switching to CPU mode…" });
      }
    } else {
      self.postMessage({ type: "status", text: "No compatible GPU adapter — using CPU/WASM mode…" });
    }

    if (!pipe) {
      self.postMessage({ type: "status", text: "Loading AI on CPU (WASM)…" });
      pipe = await pipeline("text-generation", MODEL, {
        device: "wasm",
        dtype: "q4",
        progress_callback
      });
    }

    generator = pipe;
    self.postMessage({ type: "status", text: "AI model ready." });
    return pipe;
  })();

  try {
    return await loading;
  } finally {
    loading = null;
  }
}

self.addEventListener("message", async (event) => {
  const data = event.data;
  if (data.type !== "generate" || busy) return;

  busy = true;
  const id = data.requestId;
  let output = "";

  try {
    const pipe = await getModel();
    const system = "You are AGM AI, a helpful and honest browser-based assistant built by AGM Studio. Respond in the user's language. Keep simple answers concise and explain complex topics clearly. For research, use only the supplied source notes and cite them as [1], [2]. Never invent sources, current facts, or capabilities. Do not reveal private internal reasoning.";
    const messages = [{ role: "system", content: system }, ...(data.messages || [])];

    const streamer = new TextStreamer(pipe.tokenizer, {
      skip_prompt: true,
      skip_special_tokens: true,
      callback_function: (chunk) => {
        if (chunk) {
          output += chunk;
          self.postMessage({ type: "token", requestId: id, text: chunk });
        }
      }
    });

    await pipe(messages, {
      max_new_tokens: data.mode === "research" ? 420 : 220,
      do_sample: false,
      repetition_penalty: 1.12,
      streamer
    });

    output = output.replace(/<think>[\s\S]*?<\/think>/gi, "").trim();
    self.postMessage({ type: "done", requestId: id, text: output });
  } catch (error) {
    console.error("AGM model generation failed:", error);
    self.postMessage({
      type: "error",
      requestId: id,
      text: error?.message || "Model generation failed"
    });
  } finally {
    busy = false;
  }
});
