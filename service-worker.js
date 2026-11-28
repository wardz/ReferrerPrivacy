/* eslint-disable import/extensions */
import config from './config.js';
import CreateUserScript from './user-script.js';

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

    const oldRules = await chrome.declarativeNetRequest.getDynamicRules();
    return chrome.declarativeNetRequest.updateDynamicRules({
        removeRuleIds: oldRules.map((rule) => rule.id),
        addRules: newRules,
    });
}

/**
 * Register or update our user script that handles modifying the 'document.referrer' value.
 * Note: Requires that "Allow User Scripts" is enabled for the extension.
 *
 * Unlike content script, a user script allows us to pass the current loaded config object to the isolated world JS code
 * while still having the code ran at the 'document_start' event. (The chrome.scripting.executeScript() alternative is too slow)
 */
async function UpdateUserScript(config) {
    const newScript = {
        id: 'referrer_privacy',
        runAt: 'document_start',
        world: 'MAIN',
        matches: ['*://*/*'],
        allFrames: false, // iframes will only show parent origin as referrer, and is impossible to fully strip JS-wise anyways
        js: [{ code: CreateUserScript(config) }],
        excludeMatches: config.globalRules.excludedRequestDomains.map((domain) => `*://*.${domain}/*`),
    };

    try {
        const oldScript = await chrome.userScripts.getScripts({ids: [newScript.id]});
        return await chrome.userScripts[oldScript.length === 0 ? 'register' : 'update']([newScript]);
    } catch(error) {
        throw new Error('Failed registering user script. Make sure "Allow User Scripts" is enabled under the extension\'s settings.\n\n', { cause: error });
    }
}

/**
 * Initialize the extension.
 */
chrome.runtime.onInstalled.addListener(async () => {
    // try {
    // const config = await SetupStorage();
    await UpdateHeaderRules(config);
    await UpdateUserScript(config);
    // catch (err) { console.log(err) };
});
