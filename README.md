# Quasimodo

## Description

Quasimodo is a browser studio for designing live video-call filters. Edit the effect stack on the left and preview the processed camera track on the right. Save the look as JSON and use the same JavaScript engine in another web app.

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

Create natural-looking local camera corrections for video calls with tone curves, hue, saturation, warmth, blur, and feathered Bézier masks. Target the whole frame, person, background, or a custom region fixed in the frame or anchored to the face. Preview the original, filtered output, and received video from a local WebRTC pair.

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
2. Try **Lumière douce** or start from **Preset vide**. Edit and reorder layers from top to bottom in processing order.
3. Target **Masque Bézier** and select **Nouveau tracé**. Click to place a corner, drag to create handles, and click the first node to close the shape.
4. Switch to **WebRTC** to see what the local peer receives. Export the preset with **Exporter JSON**.

On the drawing surface, use `P` for the pen, `A` to edit individual points and handles, `V` to move the whole path, and `Shift+C` to convert an anchor. Use `Alt/Option` to move one handle independently and `Shift` to constrain the handle angle. `Delete` removes the selected node and `Escape` cancels a new path. Use `Cmd/Ctrl+Z` to undo and add `Shift` to redo.

## 📦 Install & execute

Once your Git remote and tag are available, install the module directly from Git. Replace `OWNER` and `v0.1.0` with the remote's owner and tag or commit.

```sh
pnpm add 'git+https://github.com/OWNER/quasimodo.git#v0.1.0'
pnpm exec quasimodo-assets public/vision
```

In a Vite web app, serve `public/vision` at `/vision/`. Use the following in your camera start handler. Presets using only whole-frame effects need no vision assets.

```js
import { createCameraFilter, lightPreset } from 'quasimodo'

const input = await navigator.mediaDevices.getUserMedia({ video: true })
const filter = await createCameraFilter(input.getVideoTracks()[0], lightPreset, {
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

A preset has `version: 1`, a `name`, and an ordered `layers` array. Each layer has an ID, enabled state, opacity, target, and effect settings. A Bézier node stores its position and two handle offsets. Frame coordinates are normalized to the image. Face coordinates use the center and angle of the eyes, with one unit equal to the distance between them. Treat the JSON exported from the studio as the reference format. `parsePreset()` accepts a JSON string or object and throws if the input is invalid.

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

A local 720p check used a moving test portrait and the **Lumière douce** preset. Face tracking and person segmentation stayed active. The preview delivered approximately 28 fps in Chrome, 19 fps in Playwright Firefox, and 18 fps in Playwright WebKit. These figures describe one run on the development Mac. Safari also completed the local WebRTC demo with the synthetic source.

## 🔒 License

- See [LICENSE.md](/LICENSE.md).

## 🤝 Contributing

Contributions are welcome.
- See [CONTRIBUTING.md](/CONTRIBUTING.md).
- Code of conduct available in [CODE_OF_CONDUCT.md](/CODE_OF_CONDUCT.md).

## 👤 Author

Gauthier Rammault
