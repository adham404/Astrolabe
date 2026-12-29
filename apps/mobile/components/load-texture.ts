import { Asset } from "expo-asset";
import { Texture } from "three";

/**
 * Native has no Image element. expo-gl decodes a local file itself when texImage2D is given
 * `{ localUri }`, and three.js only passes that through for textures flagged as data textures.
 */
export async function loadTexture(source: number): Promise<Texture> {
  const asset = await Asset.fromModule(source).downloadAsync();
  const texture = new Texture({
    data: { localUri: asset.localUri ?? asset.uri },
    width: asset.width ?? 1,
    height: asset.height ?? 1
  } as unknown as HTMLImageElement);
  (texture as unknown as { isDataTexture: boolean }).isDataTexture = true;
  texture.flipY = true;
  texture.needsUpdate = true;
  return texture;
}
