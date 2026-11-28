import tldtsRuntimeBundle from "./vendor/tldts-runtime.js";

/**
 * Generates a `userScripts` code string that overrides `document.referrer` based on `config` rules.
 *
 * Using a `userScript` here with its `code` property used as script source allows
 * us to access our latest `config` object from an isolated execution world
 * while also still running the script *immediately* at `document_start` events. The userScript
 * will be recreated every time the config is changed by the user.
 *
 * @param {object} config - User-defined configuration.
 * @returns {string} Executable JavaScript code string.
 */
export default function CreateUserScript(config) {
    const globalRules = JSON.stringify(config.globalRules);
    const siteRules = JSON.stringify(config.siteRules);

    return `
        if (document.referrer && window.location.hostname) {
            const initiator = URL.parse(document.referrer)?.hostname;
            const currentHost = window.location.hostname;

            if (initiator && initiator !== currentHost) {
                // Embed the self-contained tldts runtime in this userscript
                // This is required for eTLD+1 same-domain checking
                const tldts = (() => { ${tldtsRuntimeBundle}; return __tldtsRuntimeBundle; })();

                const initiatorDomain = tldts.getRegistrableDomain(initiator);
                const currentDomain = tldts.getRegistrableDomain(currentHost);

                // Compare eTLD+1
                const sameDomain = Boolean(
                    initiatorDomain &&
                    currentDomain &&
                    initiatorDomain === currentDomain
                );

                // Check cross-origin referrers
                if (!sameDomain) {
                    const initiatorMatches = (host) => initiator === host || initiator.endsWith('.' + host);
                    const domainMatches = (host) => currentHost === host || currentHost.endsWith('.' + host);

                    // Skip if initiator origin is globally excluded
                    if (!${globalRules}.excludedInitiatorDomains?.some(initiatorMatches)) { // See also userscript's excludeMatches
                        const rule = ${siteRules}.find((rule) => rule.initiatorDomains?.find(initiatorMatches));

                        // Skip if initiator origin is allowed to send referrer to current request's origin
                        if ((rule?.resourceTypes ?? ${globalRules}.resourceTypes).includes('main_frame') && !rule?.excludedRequestDomains?.some(domainMatches)) {

                            // Set readonly 'document.referrer' to a new value by overriding its getter
                            const desc = Object.getOwnPropertyDescriptor(Document.prototype, 'referrer');
                            const value = rule?.setReferrerValue ?? '';

                            Reflect.defineProperty(Document.prototype, 'referrer', {
                                ...desc,
                                get: new Proxy(desc.get, {
                                    apply(target, thisArg, args) {
                                        Reflect.apply(target, thisArg, args); // keeps the native "Illegal invocation" check
                                        return value;
                                    },
                                }),
                            });
                        }
                    }
                }
            }
        }
    `;
}
