/**
 * Messaging apps build the preview of a link on the phone that sends it, and keep what they had at that moment: an image
 * still being drawn is left out for good. Asked for as soon as the link is shared, it is ready, and kept near the
 * visitor, by the time they have chosen whom to send it to.
 */
export async function warmPreview(link: string): Promise<void> {
  try {
    const { pathname, search } = new URL(link);
    const page = new DOMParser().parseFromString(await (await fetch(pathname + search)).text(), 'text/html');
    const image = page.querySelector<HTMLMetaElement>('meta[property="og:image"]')?.content;
    if (!image) return;
    // From this very site, which a trial version is not according to its own pages
    const address = new URL(image, link);
    await fetch(address.pathname + address.search);
  } catch { /* offline: the link leaves all the same */ }
}
