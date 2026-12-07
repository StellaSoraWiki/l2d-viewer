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

## Production build performance

Run `node scripts/benchmark-builds.mjs <baseline-dist> <current-dist> [runs]` after building both revisions and fetching Cubism Core (`pnpm run fetch:deps`). The script requires the Playwright Chromium browser and checked-in test model. It serves both builds, Cubism and the model locally, alternates the builds, creates a fresh browser context per run, and reports measurements and medians. JavaScript is served with gzip; size totals cover JavaScript chunks requested by the end of the observation window. ESM and IIFE use the same fixture.

Network emulation uses download/upload rates and round-trip latency of 750/250 kbit/s and 300 ms for 3G, 1,600/750 kbit/s and 150 ms for slow 4G, and 4,000/3,000 kbit/s and 40 ms for fast 4G. TTI is the start of a five-second period without main-thread tasks of at least 50 ms after the model loads. If no such period is observed within ten seconds after model load, TTI is unavailable. CPU samples come from the Chromium DevTools profiler; non-idle sampled time includes the observation window and is not a pure CPU utilization measure. Long-task duration and count include load and observation periods.


The following results compare `origin/main` with the minified build on 2026-12-07. The fixture ran in headless Chromium with software WebGL at 640 × 480, using two cold-cache trials per build and profile. Times are milliseconds; values show baseline → minified with percentage change. Local timings are noisy; LCP is the page's selected candidate and localhost TTFB mostly reflects the emulated latency.

| Network | Format | FCP | LCP | TTI | TTFB |
| --- | --- | --- | --- | --- | --- |
| 3G | IIFE | 4694 → 4610 (-1.8%) | 4694 → 4610 (-1.8%) | unavailable | 301.2 → 301.1 (-0.0%) |
| 3G | ES | 4782 → 4758 (-0.5%) | 4782 → 4758 (-0.5%) | unavailable | 301.2 → 300.9 (-0.1%) |
| 4G slow | IIFE | 2242 → 2222 (-0.9%) | 2242 → 2222 (-0.9%) | unavailable | 151.5 → 151.2 (-0.2%) |
| 4G slow | ES | 2322 → 2306 (-0.7%) | 2322 → 2306 (-0.7%) | unavailable | 151.1 → 151.4 (+0.2%) |
| 4G fast | IIFE | 918 → 908 (-1.1%) | 918 → 908 (-1.1%) | unavailable | 41.0 → 41.2 (+0.7%) |
| 4G fast | ES | 930 → 922 (-0.9%) | 930 → 922 (-0.9%) | unavailable | 41.1 → 40.8 (-0.9%) |

TTI was unavailable in every trial because the animated model did not reach the required quiet period under software rendering.

| Network | Format | Long tasks | Long-task time (ms) | Non-idle sampled time (ms) |
| --- | --- | --- | --- | --- |
| 3G | IIFE | 34.0 → 42.0 (+23.5%) | 2336 → 2603 (+11.4%) | 11076 → 10952 (-1.1%) |
| 3G | ES | 42.5 → 37.5 (-11.8%) | 2675 → 2249 (-15.9%) | 10901 → 10961 (+0.6%) |
| 4G slow | IIFE | 37.0 → 31.0 (-16.2%) | 2274 → 1858 (-18.3%) | 11059 → 11060 (+0.0%) |
| 4G slow | ES | 36.5 → 36.0 (-1.4%) | 2228 → 2160 (-3.0%) | 11196 → 11083 (-1.0%) |
| 4G fast | IIFE | 39.0 → 42.5 (+9.0%) | 3252 → 3844 (+18.2%) | 10924 → 11087 (+1.5%) |
| 4G fast | ES | 38.5 → 44.0 (+14.3%) | 2370 → 2887 (+21.8%) | 10929 → 10937 (+0.1%) |

| Format | Requested JavaScript bytes | Gzip bytes |
| --- | --- | --- |
| IIFE | 1106237 → 1085541 (-1.9%) | 304689 → 301577 (-1.0%) |
| ES | 1200653 → 1179670 (-1.7%) | 300275 → 297230 (-1.0%) |
