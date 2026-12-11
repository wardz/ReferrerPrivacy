export default {
    /* Global website rules */
    globalRules: {
        // Allow all websites to send a referrer to e.g *.codepen.io
        excludedRequestDomains: ['codepen.io', 'cdpn.io', 'jsfiddle.net', 'vimeo.com'],

        // Allow these websites to send a referrer to any domain it wants
        excludedInitiatorDomains: ['edx.org'],

        // Strip cross-origin referers only
        domainType: 'thirdParty',

        // Strip GET & HEAD request referers only
        requestMethods: ['get', 'head'],

        // Strip 'origin' header for cross-origin font requests
        stripFontOrigin: true,

        // Also strip document.referrer on cross-site pages whose referer header was stripped.
        // Uses a Server-Timing marker that is hidden from the page again (see document-referrer.js).
        // Only applies when domainType is 'thirdParty'.
        stripDocumentReferrer: true,

        // Strip 'referer' header for these resource types
        resourceTypes: [
            'main_frame', // top level requests from website
            'sub_frame', // sub level requests from website (iframes, about:*, data:*, etc)
            'object', // embedded html objects
            'font', // font files
            'stylesheet', // css files
            'script', // js files
            // These are not recommended enabling due to frequent site breakage:
            /* 'xmlhttprequest', // js fetch requests */
            /* 'image', // image files */
            /* 'media', // audio & video files */
        ],
    },

    /* Website specific rules */
    siteRules: [
        {
            // Allow *.reddit.com to send referer to *.redditstatic.com and others listed, but NOT vice versa
            initiatorDomains: ['reddit.com'],
            excludedRequestDomains: ['redditstatic.com', 'redditmedia.com', 'cdn.embedly.com', 'redd.it', 'twitch.tv'],
            // Optionally set a new referer value instead:
            // setReferrerValue: 'https://example.com/',
        },
        {
            // Allow *.sony.com to send referer to *.playstation.com and vice versa
            initiatorDomains: ['sony.com', 'playstation.com'],
            excludedRequestDomains: ['playstation.com', 'sony.com'],
        },
        {
            // Allow *.icloud.com, *.apple.com and *.cdn-apple.com to send referer between each other
            initiatorDomains: ['icloud.com', 'apple.com', 'cdn-apple.com'],
            excludedRequestDomains: ['icloud.com', 'apple.com', 'cdn-apple.com'],
        },
        {
            // Allow *.binance.com to send referer to *.bnbstatic.com
            initiatorDomains: ['binance.com'],
            excludedRequestDomains: ['bnbstatic.com'],
        },
        {
            // Allow *.google.com and *.youtube.com to send referer to *.googleapis.com and *.gstatic.com
            initiatorDomains: ['google.com', 'youtube.com'],
            excludedRequestDomains: ['googleapis.com', 'gstatic.com'],
        },
    ],
};

/*export default async function SetupStorage() {
    const existingConfig = await chrome.storage.local.get(null);
    const config = mergeDeep(defaultConfig, existingConfig);
    await chrome.storage.local.set(config);

    return config;
}*/
