import { Assets, Container } from "pixi.js";
import { FileLoader, Live2DFactory, Live2DModel } from "untitled-pixi-live2d-engine/cubism";
import type { Live2DModelOptions } from "untitled-pixi-live2d-engine/cubism";

const releaseArchive = new WeakMap<Live2DModel, () => Promise<void>>();

export async function loadArchiveModel(files: File[], options: Live2DModelOptions, signal: AbortSignal): Promise<Live2DModel> {
  const settings = await FileLoader.createSettings(files);
  const { _objectURL: settingsUrl } = settings as typeof settings & { _objectURL: string };
  const release = async () => {
    const urls = FileLoader.filesMap[settingsUrl] ?? {};
    delete FileLoader.filesMap[settingsUrl];
    const textureUrls = new Set(settings.textures.map(path => urls[path]));
    await Promise.allSettled([...textureUrls].map(async url => {
      if (!url || !Assets.resolver.hasKey(url)) return;
      try {
        if (!Assets.cache.has(url)) await Assets.load(url);
        await Assets.unload(url);
      } finally {
        Assets.resolver.removeAlias(url);
      }
    }));
    for (const url of Object.values(urls)) URL.revokeObjectURL(url);
    URL.revokeObjectURL(settingsUrl);
  };

  let model: Live2DModel | undefined;
  try {
    signal.throwIfAborted();
    settings.validateFiles(files.map(file => encodeURI(file.webkitRelativePath)));
    FileLoader.upload(files, settings);
    settings.resolveURL = path => FileLoader.resolveURL(settingsUrl, path);
    model = new Live2DModel(options);
    releaseArchive.set(model, release);
    await Live2DFactory.setupLive2DModel(model, settings, options);
    return model;
  } catch (error) {
    if (model) destroyModel(model);
    else void release();
    throw error;
  }
}

export function destroyModel(model: Live2DModel): void {
  const release = releaseArchive.get(model);
  releaseArchive.delete(model);
  try {
    if (model.internalModel) {
      model.destroy({ children: true });
    } else {
      model.emit("destroy");
      model.automator.destroy();
      Container.prototype.destroy.call(model, { children: true });
    }
  } catch (error) {
    console.error(error);
  } finally {
    if (release) void release();
  }
}
