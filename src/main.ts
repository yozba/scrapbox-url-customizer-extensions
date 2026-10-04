import type { Scrapbox } from "jsr:@cosense/types@^0.10.10/userscript";
import {
  convert,
  convertGyazoURL,
  convertScrapboxURL,
  expandShortURL,
  formatURL,
  formatWikipedia,
  redirectGoogleSearch,
  redirectWikiwand,
  shortenAmazonURL,
} from "./deps/scrapbox_url_customizer.ts";
import { insertText, takeSelection } from "./deps/cosense_std.ts";
import { formatBlueskyPost } from "./bluesky/format_post.ts";
import { formatMastodonPost } from "./fediverse/mastodon.ts";
import { formatMisskeyPost } from "./fediverse/misskey.ts";
import { formatInstagramPost } from "./instagram/format_post.ts";
import { formatAuthenticatedTweet } from "./twitter/authenticated_tweet.ts";
import { getLeadingIndent, indentFollowingLines } from "./indent.ts";

declare const scrapbox: Scrapbox;

const middlewares = [
  redirectGoogleSearch,
  expandShortURL,
  redirectGoogleSearch,
  redirectWikiwand,
  shortenAmazonURL,
  convertScrapboxURL(),
  convertGyazoURL,
  formatAuthenticatedTweet(),
  formatBlueskyPost(),
  formatInstagramPost(),
  formatMastodonPost(),
  formatMisskeyPost(),
  formatWikipedia,
  formatURL(),
] as const;

scrapbox.PopupMenu.addButton({
  title: (text) => /https?:\/\/\S+/.test(text) ? "URL" : "",
  onClick: (text) => {
    const selection = takeSelection();
    const { start } = selection.getRange({ normalizeOrder: true });
    const indent = getLeadingIndent(selection.lines[start.line]?.text ?? "");
    const converted = convert(text, ...middlewares);
    if (typeof converted === "string") {
      return text === converted
        ? undefined
        : indentFollowingLines(converted, indent);
    }
    converted.then((result) => {
      if (text !== result) {
        return insertText(indentFollowingLines(result, indent));
      }
    });
    return undefined;
  },
});
