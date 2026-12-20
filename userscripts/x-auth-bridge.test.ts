import { assertEquals, assertRejects } from "../test_deps.ts";

interface RequestOptions {
  url: string;
  anonymous: boolean;
  headers: Record<string, string>;
  onload(response: { status: number; responseText: string }): void;
}

// Run the standalone Tampermonkey entry point with a fake cookie and transport.
Deno.test("X bridge discovers Relay or legacy queries and retries after failures", async () => {
  const page = {} as { GM_X_getTweet: (id: string) => Promise<unknown> };
  const cdn = "https://abs.twimg.com/x-web/x-web/assets";
  const main = "https://abs.twimg.com/responsive-web/client-web/main.ab12.js";
  const requests: RequestOptions[] = [];
  let html = "<html></html>";
  let apiStatus = 200;
  const request = (options: RequestOptions) => {
    requests.push(options);
    const url = new URL(options.url);
    let status = 200;
    let responseText = "";
    if (url.pathname.startsWith("/x/status/")) {
      responseText = html;
    } else if (options.url === main) {
      responseText =
        'queryId:"old",operationName:"TweetResultByRestId",metadata:{featureSwitches:["flag"],fieldToggles:["withGrokAnalyze"]}';
    } else if (options.url === cdn + "/post.js") {
      responseText =
        "params:{id:`other`,metadata:{},name:`Other`},params:{id:`new-ID`,metadata:{},name:`TweetResultByRestId`,operationKind:`query`,text:null,providedVariables:{__relay_internal__pv__viewerisloggedinrelayprovider:y,__relay_internal__pv__optional:n}}";
    } else if (url.pathname.startsWith("/i/api/graphql/")) {
      status = apiStatus;
      const key = url.pathname.includes("/old/")
        ? "tweetResult"
        : "tweet_result_by_rest_id";
      responseText = JSON.stringify({
        data: { [key]: { result: { rest_id: "123" } } },
      });
    } else {
      status = 404;
    }
    options.onload({ status, responseText });
  };
  const globals = {
    location: { hostname: "scrapbox.io" },
    unsafeWindow: page,
    GM_cookie: {
      list: (_: unknown, callback: (items: unknown[]) => void) =>
        callback([{ name: "ct0", value: "fake" }]),
    },
    GM_xmlhttpRequest: request,
  };
  const originals = Object.getOwnPropertyDescriptors(globalThis);
  try {
    for (const [key, value] of Object.entries(globals)) {
      Object.defineProperty(globalThis, key, { configurable: true, value });
    }
    await import("./x-auth-bridge.user.js");
    const get = page.GM_X_getTweet;
    await assertRejects(() => get("../123"), TypeError);
    assertEquals(requests.length, 0);
    await assertRejects(() => get("123"), Error, "query not found");
    html = JSON.stringify({
      routeChunkHrefs: [
        "https://example.com/post.js",
        cdn + "/../bad.js",
        cdn + "/missing.js",
        cdn + "/post.js",
        cdn + "/post.js",
      ],
    });
    requests.length = 0;
    assertEquals(await get("123"), { rest_id: "123" });
    assertEquals(requests.slice(0, -1).map((req) => req.url), [
      "https://x.com/x/status/123",
      cdn + "/missing.js",
      cdn + "/post.js",
    ]);
    for (const req of requests.slice(0, -1)) {
      assertEquals(req.anonymous, true);
      assertEquals(req.headers, {});
    }
    const api = requests.at(-1)!;
    const url = new URL(api.url);
    assertEquals(
      url.origin + url.pathname,
      "https://x.com/i/api/graphql/new-ID/TweetResultByRestId",
    );
    assertEquals(api.headers["X-CSRF-Token"], "fake");
    assertEquals(api.anonymous, false);
    assertEquals(JSON.parse(url.searchParams.get("variables")!), {
      restId: "123",
      withFocalTweet: true,
      __relay_internal__pv__viewerisloggedinrelayprovider: true,
      __relay_internal__pv__optional: false,
    });
    apiStatus = 404;
    requests.length = 0;
    await assertRejects(() => get("123"), Error, "404");
    assertEquals(requests.length, 1);
    apiStatus = 200;
    html = '<script src="' + main + '"></script>';
    assertEquals(await get("123"), { rest_id: "123" });
    const legacy = new URL(requests.at(-1)!.url);
    assertEquals(legacy.pathname, "/i/api/graphql/old/TweetResultByRestId");
    assertEquals(
      JSON.parse(legacy.searchParams.get("variables")!).tweetId,
      "123",
    );
    assertEquals(legacy.searchParams.get("features"), '{"flag":true}');
    assertEquals(
      legacy.searchParams.get("fieldToggles"),
      '{"withGrokAnalyze":false}',
    );
  } finally {
    for (const key of Object.keys(globals)) {
      if (originals[key]) {
        Object.defineProperty(globalThis, key, originals[key]);
      } else Reflect.deleteProperty(globalThis, key);
    }
  }
});
