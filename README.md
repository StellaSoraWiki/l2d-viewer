# l2d-viewer

To use this package, you must also import [Live2D Cubism Core](https://cubism.live2d.com/sdk-web/core/05/live2dcubismcore.min.js) alongside it.

Breaking changes can happen on any version, this project does not use semver.
Lock your changes to a specfic commit or version always.

## Usage

Plain HTML:
```js
<script src="https://cdn.jsdelivr.net/npm/l2d-viewer@<version>/dist/live2d-viewer.iife.js"></script>
```

MediaWiki:
```js
mw.loader.load("https://cdn.jsdelivr.net/npm/l2d-viewer@<version>/dist/live2d-viewer.iife.js");
```

### WebGPU rendering

The viewer tries the Cubism engine's experimental WebGPU renderer by default and falls back to WebGL if WebGPU is unavailable or fails to initialize. WebGPU requires a secure context (HTTPS or localhost).

To use WebGL directly, set `prefers-webgpu="false"` before the viewer initializes.

```html
<live2d-viewer prefers-webgpu="false"></live2d-viewer>
```

For a viewer created in JavaScript, set `viewer.prefersWebGPU = false` before adding it to the document.

## Writing and localization

Follow the [Microsoft Writing Style Guide](https://learn.microsoft.com/en-us/style-guide/welcome/) for all user-facing text and code comments. Keep test case prose lowercase and succinct. Use Lit Localize for all user-facing text, including accessibility labels.
