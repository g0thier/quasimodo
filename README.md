# Quasimodo

## Description

Quasimodo is a browser studio for designing live video-call filters. Draw on the reference face beside the live camera preview, with layers and properties on the right. Save the look as JSON and use the same JavaScript engine in another web app.

## Table of Contents

- [Description](#description)
- [🎯 Objective of the project](#-objective-of-the-project)
- [👥 Target audience](#-target-audience)
- [⚙️ What this project includes](#️-what-this-project-includes)
- [🗂️ Repository structure](#️-repository-structure)
- [🚀 Quick start](#-quick-start)
- [📦 Install & execute](#-install--execute)
- [🥽 Security](#-security)
- [📰 Changelog](#-changelog)
- [🩷 Acknowledgements](#-acknowledgements)
- [🧪 Project Status](#-project-status)
- [🔒 License](#-license)
- [🤝 Contributing](#-contributing)
- [👤 Author](#-author)

## 🎯 Objective of the project

Create natural-looking local camera corrections for video calls with tone curves, hue, saturation, warmth, blur, and Bézier masks. Target the whole frame, person, background, or a custom region fixed in the frame or anchored to the face. Preview the original, filtered output, and received video from a local WebRTC pair.

## 👥 Target audience

- People who want to tune their camera image in a browser.
- Web developers embedding a processed video track in a conferencing app.

## ⚙️ What this project includes

- French-language editor with JSON import and export.
- A JavaScript ESM entry point and a local WebRTC loopback demo.

## 🗂️ Repository structure

```text
src/
├── app/
└── features/
    ├── camera-filter/
    ├── preset-editor/
    └── webrtc-demo/
test/features/      # Mirrors src/features/
scripts/            # Downloads the pinned models and copies WASM
```

## 🚀 Quick start

Use Node.js 24 or newer and pnpm 11. Open the app on localhost or over HTTPS in a current desktop version of Safari, Firefox, or Chrome.

```sh
pnpm install
pnpm assets
pnpm dev
```

1. Choose **Activer la caméra** or **Signal de test**.
2. The studio opens with **Softbox**. Use **Préréglages** in the top toolbar to reload **Softbox** or start from **Preset vide**. Add fills, effects or adjustments from the filter icon in the left toolbar. Drag layers to reorder them. The engine processes the stack from bottom to top.
3. Select a layer, choose **Visage** or **Cadre vidéo**, and select **Plume**. Click on the reference to start a contour, drag to create handles, and click the first node to close the shape. Click an endpoint with the Pen to resume an open contour, then click its other endpoint to close it. Closing the contour switches to the Points tool. Press `P` to draw another contour. You can draw before turning on the camera.
4. Switch to **WebRTC** to see what the local peer receives. Export the preset with **Exporter JSON**.

To add a built-in preset to **Préréglages**, put its JSON file under `src/features/preset-editor/presets/` and register it with a button label in [`presets/index.js`](src/features/preset-editor/presets/index.js).

Right-click the pen tool slot or click its active button again to choose between the four pen and anchor tools. On the drawing surface, use `P` for the pen, `A` to edit individual points and handles, `V` to move the whole path, `+` and `-` to add or remove anchor points, and `Shift+C` to convert an anchor. Use `C` for **Couper**. Click an anchor or segment to cut the path, and hold Alt/Option to add an anchor. Use `M` for rectangles and `L` for ellipses. Hold `Shift` to draw a square or circle, or `Alt/Option` to draw from the center. Each new contour adds a region to the selected layer’s mask. With the Move tool, Shift-click shapes to select several, then Alt/Option-drag to duplicate them. Use the top toolbar to rotate or flip the selection around its shared center. The keyboard menu switches between macOS and Windows shortcuts. Use `Alt/Option` to move one handle independently and `Shift` to constrain the handle angle. `Delete` removes the active contour and `Escape` cancels a new path. Use `Cmd/Ctrl+Z` to undo and add `Shift` to redo.

## 📦 Install & execute

Once your Git remote and tag are available, install the module directly from Git. Replace `OWNER` and `v0.1.0` with the remote's owner and tag or commit.

```sh
pnpm add 'git+https://github.com/OWNER/quasimodo.git#v0.1.0'
pnpm exec quasimodo-assets public/vision
```

In a Vite web app, serve `public/vision` at `/vision/`. Use the following in your camera start handler. Presets using only whole-frame effects need no vision assets.

The engine uses Longpipe Medium for person and background masks. Rerun the asset command when upgrading from an earlier build so the host serves the Longpipe weights.

```js
import { createCameraFilter, emptyPreset } from 'quasimodo'

const input = await navigator.mediaDevices.getUserMedia({ video: true })
const filter = await createCameraFilter(input.getVideoTracks()[0], emptyPreset, {
  assetBase: '/vision/',
  onStatus(update) {
    console.log(update.state, update.face, update.segmentation)
  },
})
preview.srcObject = new MediaStream([filter.track])
if (existingVideoSender) await existingVideoSender.replaceTrack(filter.track)

// Pass an exported JSON string or a preset object. The output track stays the same.
filter.setConfig(await presetFile.text())

// When the app is done, release the processor and then the camera it owns.
filter.dispose()
input.getTracks().forEach(track => track.stop())
```

A preset has `version: 1`, a `name`, and a `layers` array in panel order, with the topmost layer first. Each layer has an ID, enabled state, opacity, target, and effect settings. The optional `edgeWidth` setting controls Gaussian feathering in video pixels. Set `edgeMode` to `outside`, `centered`, or `inside` to position the transition. The default is `centered`. A Blur layer sets the blur radius for its target. Each Bézier mask uses `contours`, an array of Bézier paths. An optional `openContours` array lists the zero-based indices of open paths. Their fills close straight between endpoints for the mask. Each contour is an array of nodes with a position and two handle offsets. Contours share the layer’s mask anchor, and their regions are combined before the effect is applied. A mask with no contours leaves the layer in the stack without affecting the image. Frame coordinates are normalized to the image. Face coordinates use the center and angle of the eyes, with one unit equal to the distance between them. Treat the JSON exported from the studio as the reference format. `parsePreset()` accepts a JSON string or object and throws if the input is invalid.

To build the static editor after fetching the assets, run `pnpm build`. Run `pnpm test` for unit tests. Install browser test builds with `pnpm exec playwright install firefox webkit` and run `pnpm test:browser`. The Chrome project uses the installed Google Chrome.

## 🥽 Security

- The studio processes camera frames on-device. The local WebRTC demo exchanges video between two peers in the same page.
- The vision assets are fetched during project setup and served by the host. The studio reports interrupted segmentation and blurs the full frame when a background blur is active.
- See [SECURITY.md](/SECURITY.md) for vulnerability reporting guidelines.

## 📰 Changelog

Track all notable project changes in [CHANGELOG.md](/CHANGELOG.md).

## 🩷 Acknowledgements

See [ACKNOWLEDGEMENTS.md](/ACKNOWLEDGEMENTS.md) for credits, upstream models, and related projects.

## 🧪 Project Status

- 🔬 **Status** — experimental
- 🧭 **Roadmap** — improve frame rate with face and background effects enabled

## 🔒 License

- See [LICENSE.md](/LICENSE.md).

## 🤝 Contributing

Contributions are welcome.
- See [CONTRIBUTING.md](/CONTRIBUTING.md).
- Code of conduct available in [CODE_OF_CONDUCT.md](/CODE_OF_CONDUCT.md).

## 👤 Author

Gauthier Rammault
