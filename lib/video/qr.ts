/** The QR code of an image: opens the same view on the site. Made here, the link goes to no other service. */
import qrcode from 'qrcode-generator';
import { isOwnWork, recordingIn } from '@/lib/address';
import { ANGLE_PARAM, VIEW_PARAM } from '@/lib/mapView';
import { recorder } from '@/lib/replay/recorder';
import { CARD_PARAM } from '@/lib/share-params';

export const SITE = 'barometr.vercel.app';
/** Beyond this many squares a side, a phone no longer reads it on another screen, once a network has shrunk the image */
const MAX_SQUARES = 57;

/** Same as in a shared link: what was just recorded, else what the address came with */
export const sharedRecording = (): string => recorder.hash() ?? (isOwnWork() ? '' : recordingIn(window.location.hash));

export interface Code { size: number; isDark: (row: number, column: number) => boolean; address: string }

function codeOf(address: string): Code | null {
  const code = qrcode(0, 'L');
  code.addData(address, 'Byte');
  try { code.make(); } catch { return null; }
  const size = code.getModuleCount();
  return size > MAX_SQUARES ? null : { size, isDark: (row, column) => code.isDark(row, column), address };
}

/** The animation goes with it if the code stays readable; the part of the map, or else the view alone. `year`: the one shown, null for the latest. */
export function viewCode(year: number | null): Code | null {
  const query = new URLSearchParams(window.location.search);
  // For the previews of links
  query.delete(CARD_PARAM);
  query.delete('_vercel_share');
  const write = (hash = '') => {
    const text = query.toString();
    return codeOf(`https://${SITE}/${text ? `?${text}` : ''}${hash ? `#${hash}` : ''}`);
  };
  if (year !== null) query.set('year', String(year));
  const [view, angle] = [query.get(VIEW_PARAM), query.get(ANGLE_PARAM)];
  // The recording has its own places
  query.delete(VIEW_PARAM);
  query.delete(ANGLE_PARAM);
  const recording = sharedRecording();
  const moving = recording ? write(recording) : null;
  if (moving) return moving;
  if (view) query.set(VIEW_PARAM, view);
  if (view && angle) query.set(ANGLE_PARAM, angle);
  const placed = view ? write() : null;
  if (placed) return placed;
  query.delete(VIEW_PARAM);
  query.delete(ANGLE_PARAM);
  return write();
}
