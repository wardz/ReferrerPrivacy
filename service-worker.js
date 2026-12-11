/* eslint-disable import/extensions */
import config from './config.js';

// Server-Timing entry name that document-referrer.js looks for
const REFERRER_MARKER = 'referrer-privacy';

/**
 * Register or update HTTP header modification rules using chrome.declarativeNetRequest.
 */
async function UpdateHeaderRules(config) {
    const newRules = [];

    // Generate rules for global and site-specific configurations
    [config.globalRules, ...config.siteRules].forEach((rule, index) => {
        newRules.push({
            id: index + 1,
            priority: index === 0 ? 2 : 1,

            action: {
                type: 'modifyHeaders',
                requestHeaders: [rule.setReferrerValue
                    ? { header: 'referer', operation: 'set', value: rule.setReferrerValue }
                    : { header: 'referer', operation: 'remove' }],
            },

            condition: {
                domainType: rule.domainType || config.globalRules.domainType,
                requestMethods: rule.requestMethods || config.globalRules.requestMethods,
                resourceTypes: rule.resourceTypes || config.globalRules.resourceTypes,
                initiatorDomains: rule.initiatorDomains,

                excludedRequestDomains: [
                    ...config.globalRules.excludedRequestDomains,
                    ...(index > 0 ? rule.excludedRequestDomains ?? [] : []),
                ],

                excludedInitiatorDomains: index > 0 ? rule.excludedInitiatorDomains : [ // skip if not globalRules
                    ...config.globalRules.excludedInitiatorDomains,
                    // Ignore all site-specific initiator rules for globalRules
                    ...config.siteRules.flatMap((rule) => rule.initiatorDomains)
                ],
            },
        });
    });

    // Strip font origin header if enabled
    // Font GET requests adds a origin header that is equal to referrer
    if (config.globalRules.stripFontOrigin) {
        const length = newRules.length + 1;
        newRules.forEach((rule, index) => {
            const copy = structuredClone(rule); // reuse user's referrer rules for same domain exceptions
            copy.id = length + index;
            copy.action.requestHeaders = [{ header: 'origin', operation: 'remove' }];
            copy.condition.resourceTypes = ['font']; // make sure we only run for fonts this time
            newRules.push(copy);
        });
    }

    // Referer rules for actual third-party (cross-site) navigations
    const navigationRules = newRules.slice(0, config.siteRules.length + 1)
        .filter((rule) => rule.condition.domainType === 'thirdParty' && rule.condition.resourceTypes.includes('main_frame'));
    const markerHeader = (rule) => ({
        header: 'server-timing',
        operation: 'append',
        value: `${REFERRER_MARKER};desc=${JSON.stringify(rule.action.requestHeaders[0].value ?? '')}`,
    });

    // Mark third-party main_frame responses whose referrer was stripped (optional).
    // document-referrer.js reads the marker from the page's Server-Timing entries, applies it to
    // document.referrer and hides it again. This way Chrome makes the same-site decision for both.
    if (config.globalRules.stripDocumentReferrer) {
        const length = newRules.length + 1;
        navigationRules.forEach((rule, index) => {
            newRules.push({
                id: length + index,
                priority: rule.priority,
                action: { type: 'modifyHeaders', responseHeaders: [markerHeader(rule)] },
                condition: { ...rule.condition, resourceTypes: ['main_frame'] },
            });
        });
    }

    // A site's service worker forwards navigations with fetch(), which Chrome sends as 'xmlhttprequest'
    // from outside any tab (tabId -1), so the rules above miss it. tabIds only works in session rules,
    // which are cleared on browser restart, so they are re-added on startup.
    const workerRules = navigationRules.map((rule, index) => ({
        id: index + 1,
        priority: rule.priority,
        action: {
            type: 'modifyHeaders',
            requestHeaders: rule.action.requestHeaders,
            ...(config.globalRules.stripDocumentReferrer && { responseHeaders: [markerHeader(rule)] }),
        },
        condition: { ...rule.condition, tabIds: [-1], resourceTypes: ['xmlhttprequest'] },
    }));
    const oldSessionRules = await chrome.declarativeNetRequest.getSessionRules();
    await chrome.declarativeNetRequest.updateSessionRules({
        removeRuleIds: oldSessionRules.map((rule) => rule.id),
        addRules: workerRules,
    });

    const oldRules = await chrome.declarativeNetRequest.getDynamicRules();
    return chrome.declarativeNetRequest.updateDynamicRules({
        removeRuleIds: oldRules.map((rule) => rule.id),
        addRules: newRules,
    });
}

/**
 * Initialize the extension.
 */
chrome.runtime.onInstalled.addListener(() => UpdateHeaderRules(config));
// Session rules (see above) don't survive a browser restart
chrome.runtime.onStartup.addListener(() => UpdateHeaderRules(config));
