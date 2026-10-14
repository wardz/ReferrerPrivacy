import tldtsRuntimeBundle from "./vendor/tldts-runtime.js";

/**
 * Generates a user script that conditionally overrides the page's `document.referrer` value according to user-defined rules.
 *
 * @see chrome.userScripts - Allows us to reference our dynamic 'config' object in isolated code executed at 'document_start', unlike contentScripts.
 * @param {object} config - User-defined configuration.
 * @returns {string} JavaScript code string.
 */
export default function CreateUserScript(config) {
    const globalRules = JSON.stringify(config.globalRules);
    const siteRules = JSON.stringify(config.siteRules);

    return `
        if (document.referrer && window.location.hostname) {
            const initiator = URL.parse(document.referrer)?.hostname;
            const currentHost = window.location.hostname;

            if (initiator) {
                // Embed the self-contained tldts runtime in this userscript
                // This is required for eTLD+1 same-domain checking
                ${tldtsRuntimeBundle}

                const initiatorDomain = __referrerTldtsRuntime.getRegistrableDomain(initiator);
                const currentDomain = __referrerTldtsRuntime.getRegistrableDomain(currentHost);

                // Compare eTLD+1 when both suffixes are recognized.
                // Otherwise, preserve hostname-to-hostname comparison.
                const sameDomain =
                    initiatorDomain !== null && currentDomain !== null
                        ? initiatorDomain === currentDomain
                        : initiator === currentHost;

                // Check cross-origin referrers
                if (!sameDomain) {
                    const initiatorMatches = (host) => initiator === host || initiator.endsWith('.' + host);
                    const domainMatches = (host) => currentHost === host || currentHost.endsWith('.' + host);

                    // Skip if initiator origin is globally excluded
                    if (!${globalRules}.excludedInitiatorDomains?.some(initiatorMatches)) { // See also userscript's excludeMatches
                        const rule = ${siteRules}.find((rule) => rule.initiatorDomains?.find(initiatorMatches));

                        // Skip if initiator origin is allowed to send referrer to current request's origin
                        if (!rule?.excludedRequestDomains?.some(domainMatches)) {

                            // Set readonly 'document.referrer' to a new value by overriding its getter
                            Reflect.defineProperty(Document.prototype, 'referrer', {
                                ...Object.getOwnPropertyDescriptor(Document.prototype, 'referrer'),
                                get: () => rule?.setReferrerValue ?? '',
                            });
                        }
                    }
                }
            }
        }
    `;
}
