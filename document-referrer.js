/**
 * Static MAIN-world content script that strips `document.referrer`.
 *
 * The service worker's DNR rules append a `Server-Timing: referrer-privacy;desc="<value>"` entry to
 * third-party main_frame responses whose Referer they stripped. So Chrome makes the same-site decision
 * for both the header and `document.referrer`, and this script only has to apply it.
 *
 * Runs before any page script. Nothing in here may throw or call page-replaceable code once installed,
 * because a stack trace through this file would show the page our chrome-extension:// URL.
 */
(() => {
    const MARKER = 'referrer-privacy'; // same as REFERRER_MARKER in service-worker.js

    const navigation = performance.getEntriesByType('navigation')[0];
    const entries = navigation?.serverTiming ?? [];
    const marker = entries.findLast((entry) => entry.name === MARKER); // ours is appended last
    if (!marker) return;

    // Hide the marker from page scripts and analytics on this navigation entry.
    // Own properties instead of a patched prototype getter, so no extension code runs on a bad receiver.
    const clone = structuredClone;
    const visible = entries.filter((entry) => entry.name !== MARKER);
    const json = navigation.toJSON();
    json.serverTiming = visible.map((entry) => entry.toJSON());
    Object.defineProperty(navigation, 'serverTiming', { get: () => visible, enumerable: true, configurable: true });
    Object.defineProperty(navigation, 'toJSON', { value: () => clone(json), writable: true, configurable: true });

    // Only a real cross-host referrer. A site could send its own marker, but only for its own page.
    const referrerHost = URL.parse(document.referrer)?.hostname;
    if (!referrerHost || referrerHost === location.hostname) return;

    // Override the read-only getter. '' when the Referer was removed, else the rule's setReferrerValue.
    const value = marker.description;
    const descriptor = Object.getOwnPropertyDescriptor(Document.prototype, 'referrer');
    Reflect.defineProperty(Document.prototype, 'referrer', {
        ...descriptor,
        get: new Proxy(descriptor.get, { apply: () => value }),
    });
})();
