import type { Scrapbox } from "jsr:@cosense/types@^0.12.1/userscript";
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
import { formatBlueskyPost } from "./bluesky/format_post.ts";
import { formatMastodonPost } from "./fediverse/mastodon.ts";
import { formatMisskeyPost } from "./fediverse/misskey.ts";
import { formatInstagramPost } from "./instagram/format_post.ts";
import { formatAuthenticatedTweet } from "./twitter/authenticated_tweet.ts";
import { convertSelection, getSelectedLineIndent } from "./indent.ts";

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

// Cosense awaits popup callbacks before replacing the selection. The 0.12.1
// typings only describe synchronous callbacks. Returning the replacement avoids
// the editor's paste transformations on synthetic input events.
const popup = scrapbox.PopupMenu as {
  addButton(button: {
    title: (text: string) => string;
    onClick: (text: string) => string | undefined | Promise<string | undefined>;
  }): void;
};

popup.addButton({
  title: (text) => /https?:\/\/\S+/.test(text) ? "URL" : "",
  onClick: async (text) => {
    const { lines, selection, cursor, id } = scrapbox.Page;
    const indent = getSelectedLineIndent(lines, selection, text, cursor);
    const result = await convertSelection(
      text,
      indent,
      (line) => convert(line, ...middlewares),
    );
    // A slow media upload may finish after the user has moved elsewhere.
    const current = scrapbox.Page.selection;
    if (
      id !== scrapbox.Page.id || (selection && (
        current?.start.line !== selection.start.line ||
        current.start.char !== selection.start.char ||
        current.end.line !== selection.end.line ||
        current.end.char !== selection.end.char
      ))
    ) return;
    return result;
  },
});
