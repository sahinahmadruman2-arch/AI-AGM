# AGM AI — Browser Edition

A static, browser-powered AI assistant. No personal backend server is required.

## Features
- Qwen2.5 0.5B Instruct runs locally in the browser using Transformers.js.
- WebGPU acceleration when supported, with WASM fallback.
- Separate web research using DuckDuckGo Instant Answers and Wikipedia.
- Current weather lookup using Open-Meteo.
- Streaming responses, local chat history, mobile sidebar, dark/light theme.
- GitHub Pages compatible; no API key is embedded.

## Run
Open the GitHub Pages URL or serve this folder with any static web server. The first AI request downloads the model, so the first load can take time and use significant device memory. Later loads can use the browser cache.

## Privacy and limitations
Chats are stored in this browser's localStorage. The model runs on-device after download. Research/weather requests contact their respective public services. This is not a cloud-scale model; response quality and speed depend on the device and browser.