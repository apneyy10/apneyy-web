import { Injectable, inject } from '@angular/core';
import { ApiService } from '../api/api.service';

const SIDE = 400;

/** Profile photos: cut to a square in the browser, then sent straight to S3 with a one-time permission from the API. */
@Injectable({ providedIn: 'root' })
export class AvatarService {
  private readonly api = inject(ApiService);

  async upload(file: File): Promise<string> {
    const blob = await square(file);
    const signed = await this.api.post<{ url: string; fields: Record<string, string>; publicUrl: string }>('/me/uploads', { kind: 'avatar', contentType: blob.type, size: blob.size });
    const form = new FormData();
    Object.entries(signed.fields).forEach(([k, v]) => form.append(k, v));
    form.append('file', blob);
    const up = await fetch(signed.url, { method: 'POST', body: form });
    if (!up.ok) throw new Error('The upload was refused. Try a smaller photo.');
    return signed.publicUrl;
  }
}

/** The middle of the photo. Drawing it again also drops what the camera saved in the file, such as the place. */
async function square(file: File): Promise<Blob> {
  if (!/^image\//.test(file.type)) throw new Error('Choose a photo (JPEG, PNG or WebP).');
  if (file.size > 20 * 1024 * 1024) throw new Error('That photo is over 20 MB. Choose a smaller one.');
  const img = await createImageBitmap(file).catch(() => {
    throw new Error('We couldn’t read that photo. Try a JPEG or PNG.');
  });
  const from = Math.min(img.width, img.height);
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = SIDE;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#fff';
  ctx.fillRect(0, 0, SIDE, SIDE);
  ctx.drawImage(img, (img.width - from) / 2, (img.height - from) / 2, from, from, 0, 0, SIDE, SIDE);
  const blob = await new Promise<Blob | null>(done => canvas.toBlob(done, 'image/jpeg', 0.88));
  if (!blob) throw new Error('We couldn’t read that photo. Try a JPEG or PNG.');
  return blob;
}
