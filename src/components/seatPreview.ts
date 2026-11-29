import {encodedImageBytes, MAX_IMAGE_BYTES, thumbnailSize} from '../domain/seatComparison.ts';

/** Read immediately after rendering: WebGL may clear its drawing buffer at the frame boundary. */
export function captureSeatPreview(draw:()=>void,canvas:Pick<HTMLCanvasElement,'toDataURL'>):string|null{
 try{draw();const image=canvas.toDataURL('image/jpeg',.82);return image.startsWith('data:image/jpeg;base64,')?image:null;}
 catch{return null;}
}

/** Decode once and resize only on an explicit comparison action. */
export async function prepareComparisonImage(source: string, signal: AbortSignal): Promise<string | null> {
 const bytes = encodedImageBytes(source);
 if (!Number.isFinite(bytes) || signal.aborted) return null;
 try {
  const image = new Image();
  image.src = source;
  await image.decode();
  if (signal.aborted) return null;
  const size = thumbnailSize(image.naturalWidth, image.naturalHeight);
  if (!size) return null;
  if (size.width === image.naturalWidth && size.height === image.naturalHeight && bytes <= MAX_IMAGE_BYTES) return source;
  const canvas = document.createElement('canvas');
  canvas.width = size.width;
  canvas.height = size.height;
  const context = canvas.getContext('2d');
  if (!context) return null;
  context.drawImage(image, 0, 0, size.width, size.height);
  const thumbnail = canvas.toDataURL('image/jpeg', .82);
  return encodedImageBytes(thumbnail) <= MAX_IMAGE_BYTES ? thumbnail : null;
 } catch {
  return null;
 }
}
