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

## Release checklist

- Determine semver version. It should be YYYY.P or YYYY.MM.P but YYYY.MM.DD was done initially. From now on, YYYY.MM.P is used.
- Bump version in package.json
- Tag new release after automatic and manual testing
- Create new release in GitHub UI
- After ~15 minutes for JSDelivr deployment, deploy onto SSW

## Writing and localization

Use the [Microsoft Writing Style Guide](https://learn.microsoft.com/en-us/style-guide/welcome/) as the baseline for all user-facing text and code comments. When writing localized copy, also follow the applicable guide from the [Microsoft Localization Style Guides index](https://learn.microsoft.com/en-us/globalization/reference/microsoft-style-guides).

Keep test case prose lowercase and succinct. Use Lit Localize for all user-facing text, including accessibility labels.

All locale identifiers are required to be canonical, two-part BCP 47 language-region tags (for example, `fil-PH`). This applies to the source locale, every target locale in `lit-localize.json`, and generated locale filenames. Locale identifiers must use canonical casing.

### Supported languages

- English (US) (`en-US`) uses the [Microsoft Writing Style Guide](https://learn.microsoft.com/en-us/style-guide/welcome/).
- [English (UK) (`en-GB`) (PDF)](https://download.microsoft.com/download/9/8/8/98834e3c-f0be-40c9-af56-35a0cc1ab65f/eng-gbr-StyleGuide.pdf)
- [Chinese (Simplified) (`zh-CN`) (PDF)](https://download.microsoft.com/download/1/5/9/159cb91c-b61b-4385-97ca-80ccc7ff1fa0/zho-chn-StyleGuide.pdf)
- [Korean (`ko-KR`) (PDF)](https://download.microsoft.com/download/5/b/6/5b62389f-4e3b-4c77-bc18-94efba2fa7bb/kor-kor-StyleGuide.pdf)
- [Japanese (`ja-JP`) (PDF)](https://download.microsoft.com/download/bb82f407-78f4-4df4-accd-d63ceaadd24a/jpn-jpn-StyleGuide.pdf)
- [Thai (`th-TH`) (PDF)](https://download.microsoft.com/download/3/f/2/3f236167-639e-46f2-8201-554c36bcbf31/tha-tha-StyleGuide.pdf)
- [Vietnamese (`vi-VN`) (PDF)](https://download.microsoft.com/download/b/f/e/bfecb1b4-21ab-48fd-a48c-c2471b026f8f/vie-vnm-StyleGuide.pdf)
- [Filipino (`fil-PH`) (PDF)](https://download.microsoft.com/download/25b05cb0-c8ad-41f0-be2e-30335c6ceb6a/fil-fil-StyleGuide.pdf)
