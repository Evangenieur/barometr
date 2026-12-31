/** Turns a story into an MP4 file, on the phone itself. Loaded only when a video is asked for. */
import { BufferTarget, CanvasSource, Mp4OutputFormat, Output } from 'mediabunny';
import { FPS, prepareFilm } from '@/lib/video/film';
import { readStory } from '@/lib/video/story';
import type { Locale } from '@/lib/domains/types';

const BITRATE = 5_000_000;
/** An image every so often that depends on none before it: what a player jumps to */
const KEY_SECONDS = 2;
/** Hands the page back this often, for the progress to show and the cancel button to answer */
const BREATHE_MS = 60;

export interface Made { file: File; seconds: number }

export async function makeVideo(locale: Locale, signal: AbortSignal, onStart: (canvas: HTMLCanvasElement) => void, onProgress: (share: number) => void): Promise<Made> {
  const startedAt = performance.now();
  const film = await prepareFilm(await readStory(locale));
  signal.throwIfAborted();
  onStart(film.canvas);

  const target = new BufferTarget();
  const output = new Output({ format: new Mp4OutputFormat({ fastStart: 'in-memory' }), target });
  const source = new CanvasSource(film.canvas, { codec: 'avc', bitrate: BITRATE, keyFrameInterval: KEY_SECONDS });
  output.addVideoTrack(source, { frameRate: FPS });
  try {
    await output.start();
    let breathedAt = performance.now();
    for (let image = 0; image < film.length; image++) {
      film.draw(image);
      await source.add(image / FPS, 1 / FPS);
      if (performance.now() - breathedAt < BREATHE_MS) continue;
      onProgress((image + 1) / film.length);
      await new Promise((done) => setTimeout(done));
      signal.throwIfAborted();
      breathedAt = performance.now();
    }
    await output.finalize();
  } catch (error) {
    if (output.state !== 'finalized' && output.state !== 'canceled') await output.cancel().catch(() => {});
    throw error;
  }
  signal.throwIfAborted();
  return { file: new File([target.buffer!], 'barometr.mp4', { type: 'video/mp4' }), seconds: (performance.now() - startedAt) / 1000 };
}
