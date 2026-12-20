// ==UserScript==
// @name         Cosense X Auth Bridge
// @namespace    https://github.com/yozba/scrapbox-url-customizer-extensions
// @version      0.3.0
// @description  Exposes one cookie-isolated, read-only X post lookup to Cosense.
// @author       yozba
// @match        https://scrapbox.io/*
// @match        https://x.com/*
// @connect      x.com
// @connect      abs.twimg.com
// @grant        GM_cookie
// @grant        GM_xmlhttpRequest
// @grant        unsafeWindow
// @run-at       document-start
// @downloadURL  https://raw.githubusercontent.com/yozba/scrapbox-url-customizer-extensions/main/userscripts/x-auth-bridge.user.js
// @updateURL    https://raw.githubusercontent.com/yozba/scrapbox-url-customizer-extensions/main/userscripts/x-auth-bridge.user.js
// @license      MIT
// ==/UserScript==

(() => {
  "use strict";

  // The x.com match grants GM_cookie access to X's cookie jar. The bridge
  // itself is exposed only to Cosense and does not run on X pages.
  if (location.hostname !== "scrapbox.io") return;

  const requestText = (url, headers = {}) =>
    new Promise((resolve, reject) => {
      GM_xmlhttpRequest({
        method: "GET",
        url,
        headers,
        anonymous: !headers.Authorization,
        redirect: "error",
        timeout: 15000,
        responseType: "text",
        fetch: true,
        onload: (result) => {
          if (result.status < 200 || result.status >= 300) {
            reject(
              new Error(
                `X request failed: ${result.status} ${result.statusText}`,
              ),
            );
            return;
          }
          resolve(String(result.responseText ?? result.response));
        },
        onerror: () => reject(new TypeError("X network request failed")),
        ontimeout: () => reject(new TypeError("X network request timeout")),
      });
    });

  const getXCookie = (name) =>
    new Promise((resolve, reject) => {
      GM_cookie.list({ url: "https://x.com/" }, (cookies, error) => {
        if (error) {
          reject(new Error(`Could not access the X login session: ${error}`));
          return;
        }
        resolve(cookies.find((cookie) => cookie.name === name)?.value);
      });
    });

  const BEARER_TOKEN =
    "AAAAAAAAAAAAAAAAAAAAANRILgAAAAAAnNwIzUejRCOuH5E6I8xnZz4puTs%3D1Zv7ttfk8LF81IUq16cHjhLTvJu4FA33AGWWjCpTnA";

  const parseStringList = (source) =>
    source ? [...source.matchAll(/"([^"]+)"/g)].map((match) => match[1]) : [];

  const parseQuery = (source) => {
    const relay = source.match(
      /params:\s*\{\s*id:\s*["'`]([\w-]+)["'`],\s*metadata:\s*\{[^{}]*\},\s*name:\s*["'`]TweetResultByRestId["'`]/,
    );
    if (relay) {
      const params = source.slice(
        relay.index + relay[0].length,
        relay.index + 8000,
      );
      const provided =
        params.match(/^[^{}]*providedVariables:\s*\{([^}]*)\}/)?.[1] ?? "";
      const flags = Object.fromEntries(
        [...provided.matchAll(/\b(__relay_internal__pv__\w+)\b/g)].map(
          ([key]) => [key, key.includes("viewerisloggedin")],
        ),
      );
      return { queryId: relay[1], flags, features: [], fieldToggles: [] };
    }

    const legacy = source.match(
      /queryId:\s*"([\w-]+)",\s*operationName:\s*"TweetResultByRestId"/,
    );
    if (!legacy) return;
    const section =
      source.slice(legacy.index + legacy[0].length, legacy.index + 12000)
        .split(/queryId\s*:/, 1)[0];
    return {
      queryId: legacy[1],
      features: parseStringList(
        section.match(/featureSwitches:\s*\[([^\]]*)\]/)?.[1],
      ),
      fieldToggles: parseStringList(
        section.match(/fieldToggles:\s*\[([^\]]*)\]/)?.[1],
      ),
    };
  };

  const discoverQuery = async (tweetId) => {
    // The /i/status and /home routes do not preload the tweet query.
    const html = await requestText(`https://x.com/x/status/${tweetId}`);
    const main = html.match(
      /https:\/\/abs\.twimg\.com\/responsive-web\/client-web(?:-legacy)?\/main\.[\w-]+\.js/,
    )?.[0];
    if (main) {
      const query = parseQuery(await requestText(main));
      if (query) return query;
    }

    const chunks = html.match(/"routeChunkHrefs"\s*:\s*\[([^\]]*)\]/)?.[1];
    const urls = [...new Set(parseStringList(chunks))].filter((url) =>
      /^https:\/\/abs\.twimg\.com\/x-web\/x-web\/assets\/[\w.-]+\.js$/.test(url)
    ).slice(0, 12);
    // Read only the first few route chunks, never execute downloaded code.
    for (let i = 0; i < urls.length; i += 4) {
      const batch = await Promise.allSettled(
        urls.slice(i, i + 4).map((url) => requestText(url).then(parseQuery)),
      );
      for (const item of batch) {
        if (item.status === "fulfilled" && item.value) return item.value;
      }
    }
    throw new Error(
      `X tweet query not found (checked ${urls.length} route chunks)`,
    );
  };

  let queryInfoPromise;

  const buildFlags = (keys) =>
    Object.fromEntries(keys.map((key) => [key, true]));

  const getTweet = async (tweetId) => {
    if (typeof tweetId !== "string" || !/^\d{1,20}$/.test(tweetId)) {
      throw new TypeError("Invalid X post ID");
    }

    const csrfToken = await getXCookie("ct0");
    if (!csrfToken) {
      throw new Error("X login cookie was not found; log in to x.com first");
    }
    const pending = queryInfoPromise ??= discoverQuery(tweetId);
    try {
      return await requestTweet(tweetId, csrfToken, await pending);
    } catch (error) {
      if (queryInfoPromise === pending) queryInfoPromise = undefined;
      throw error;
    }
  };

  const requestTweet = async (tweetId, csrfToken, info) => {
    const { queryId, features, fieldToggles, flags } = info;
    const toggles = buildFlags(fieldToggles);
    if ("withGrokAnalyze" in toggles) toggles.withGrokAnalyze = false;
    if ("withDisallowedReplyControls" in toggles) {
      toggles.withDisallowedReplyControls = false;
    }

    const url = new URL(
      `https://x.com/i/api/graphql/${queryId}/TweetResultByRestId`,
    );
    url.searchParams.set(
      "variables",
      JSON.stringify(
        flags ? { restId: tweetId, withFocalTweet: true, ...flags } : {
          tweetId,
          withCommunity: true,
          includePromotedContent: false,
          withVoice: true,
        },
      ),
    );
    if (features.length > 0) {
      url.searchParams.set("features", JSON.stringify(buildFlags(features)));
    }
    if (fieldToggles.length > 0) {
      url.searchParams.set("fieldToggles", JSON.stringify(toggles));
    }

    const text = await requestText(url.href, {
      Accept: "application/json",
      Authorization: `Bearer ${BEARER_TOKEN}`,
      Referer: `https://x.com/i/status/${tweetId}`,
      "X-CSRF-Token": csrfToken,
      "X-Twitter-Active-User": "yes",
      "X-Twitter-Auth-Type": "OAuth2Session",
      "X-Twitter-Client-Language": "ja",
    });
    const payload = JSON.parse(text);
    const result = payload?.data?.tweetResult?.result ??
      payload?.data?.tweet_result_by_rest_id?.result;
    if (!result) {
      const message = payload?.errors?.[0]?.message ??
        "X returned no tweet result";
      throw new Error(message);
    }
    return result;
  };

  Object.defineProperty(unsafeWindow, "GM_X_getTweet", {
    configurable: true,
    value: getTweet,
  });
})();
