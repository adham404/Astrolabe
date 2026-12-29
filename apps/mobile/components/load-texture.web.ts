import { Asset } from "expo-asset";
import { TextureLoader } from "three";

export const loadTexture = async (source: number) =>
  new TextureLoader().loadAsync(Asset.fromModule(source).uri);
