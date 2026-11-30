
/**
 * Live @ripbeysio feed for the landing strip.
 * Discovers recent post IDs from the public profile, hydrates each via
 * FixTweet (media + metrics), caches in process memory.
 *
 * Optional: set X_BEARER_TOKEN to prefer the official X API user timeline.
 */

const HANDLE = (process.env.X_HANDLE || "ripbeysio").replace(/^@/, "");
const PROFILE = `https://x.com/${HANDLE}`;
const BOOTSTRAP_IDS = [
  "2084925991940661368",
  "2082727941482647940",
  "2081801892787802536",
];
const CACHE_TTL_SEC = 180;

type FeedMedia = {
  type: "video" | "photo";
  url: string;
  poster: string | null;
  width: number | null;
  height: number | null;
};

type FeedPost = {
  id: string;
  url: string;
  text: string;
  createdAt: string | null;
  likes: number;
  replies: number;
  reposts: number;
  views: number | null;
  author: { handle: string; name: string; avatar: string | null };
  media: FeedMedia[];
  collaborators: { handle: string; name: string; url: string }[];
  quote: { id: string; text: string; author: string | null; url: string | null } | null;
};

type FeedPayload = {
  handle: string;
  profileUrl: string;
  source: string;
  fetchedAt: string;
  posts: FeedPost[];
};

let cache: { value: FeedPayload; expiresAt: number } | null = null;

function timeout(ms: number): AbortSignal | undefined {
  return typeof AbortSignal.timeout === "function" ? AbortSignal.timeout(ms) : undefined;
}

function pickMp4(media: any): string | null {
  const variants = media?.variants || media?.formats || [];
  const mp4s = variants
    .filter((v: any) => String(v.content_type || v.container || "").includes("mp4") && v.url)
    .sort((a: any, b: any) => (b.bitrate || 0) - (a.bitrate || 0));
  return mp4s[0]?.url || media?.url || null;
}

function normalizeTweet(raw: any): FeedPost | null {
  const t = raw?.tweet || raw;
  if (!t?.id) return null;
  const author = t.author || {};
  const screen = String(author.screen_name || author.username || "").replace(/^@/, "");
  const mediaAll: any[] = t.media?.all || [];
  const media: FeedMedia[] = mediaAll
    .map((m) => {
      const isVideo = m.type === "video" || m.type === "gif";
      const url = isVideo ? pickMp4(m) : m.url || m.thumbnail_url;
      return {
        type: isVideo ? ("video" as const) : ("photo" as const),
        url,
        poster: m.thumbnail_url || m.url || null,
        width: m.width || null,
        height: m.height || null,
      } satisfies FeedMedia;
    })
    .filter((m) => m.url);

  const external = t.media?.external;
  const cardImage =
    external?.thumbnail_url ||
    t.card?.image ||
    t.card?.binding_values?.photo_image_full_size?.image_value?.url ||
    t.card?.binding_values?.thumbnail_image_large?.image_value?.url ||
    null;
  if (!media.length && cardImage) {
    media.push({
      type: "photo",
      url: cardImage,
      poster: cardImage,
      width: external?.width || null,
      height: external?.height || null,
    });
  }

  const quote = t.quote || t.quoted_tweet || null;
  const quoteAuthor = quote?.author?.screen_name || quote?.author?.username || null;
  const collaborators: FeedPost["collaborators"] = [];
  if (quoteAuthor && quoteAuthor.toLowerCase() !== HANDLE.toLowerCase()) {
    const h = String(quoteAuthor).replace(/^@/, "");
    collaborators.push({
      handle: h,
      name: quote.author?.name || h,
      url: `https://x.com/${h}`,
    });
  }
  for (const c of t.collaborators || t.coauthors || []) {
    const h = String(c.screen_name || c.username || "").replace(/^@/, "");
    if (h && !collaborators.some((x) => x.handle.toLowerCase() === h.toLowerCase())) {
      collaborators.push({ handle: h, name: c.name || h, url: `https://x.com/${h}` });
    }
  }

  const created =
    t.created_at ||
    (t.created_timestamp ? new Date(t.created_timestamp * 1000).toISOString() : null);

  return {
    id: String(t.id),
    url: `https://x.com/${screen || HANDLE}/status/${t.id}`,
    text: String(t.text || t.raw_text?.text || "").trim(),
    createdAt: created ?? null,
    likes: Number(t.likes ?? t.favorite_count ?? 0),
    replies: Number(t.replies ?? t.reply_count ?? 0),
    reposts: Number(t.retweets ?? t.retweet_count ?? 0),
    views: Number(t.views ?? t.view_count ?? 0) || null,
    author: {
      handle: screen || HANDLE,
      name: author.name || "Rip Beys",
      avatar: author.avatar_url || author.profile_image_url || null,
    },
    media,
    collaborators,
    quote: quote
      ? {
          id: String(quote.id || ""),
          text: String(quote.text || "").trim(),
          author: quoteAuthor,
          url: quote.id ? `https://x.com/${quoteAuthor}/status/${quote.id}` : null,
        }
      : null,
  };
}

async function discoverIds(): Promise<string[]> {
  const ids = new Set(BOOTSTRAP_IDS);
  const sources = [
    `https://r.jina.ai/http://x.com/${HANDLE}`,
    `https://r.jina.ai/https://x.com/${HANDLE}`,
  ];
  for (const url of sources) {
    try {
      const res = await fetch(url, {
        headers: { Accept: "text/plain", "User-Agent": "ripbeys-feed/1.0" },
        signal: timeout(12_000),
      });
      if (!res.ok) continue;
      const body = await res.text();
      for (const m of body.matchAll(/status\/(\d{10,})/g)) ids.add(m[1] as string);
      if (ids.size >= 4) break;
    } catch {
      /* try next */
    }
  }
  return [...ids].slice(0, 12);
}

async function hydrateId(id: string): Promise<FeedPost | null> {
  try {
    const res = await fetch(`https://api.fxtwitter.com/status/${id}`, {
      headers: { Accept: "application/json", "User-Agent": "ripbeys-feed/1.0" },
      signal: timeout(10_000),
    });
    if (!res.ok) return null;
    return normalizeTweet(await res.json());
  } catch {
    return null;
  }
}

async function fetchOfficialTimeline(): Promise<FeedPost[] | null> {
  const token = process.env.X_BEARER_TOKEN;
  if (!token) return null;
  try {
    const userRes = await fetch(
      `https://api.x.com/2/users/by/username/${HANDLE}?user.fields=profile_image_url,name`,
      { headers: { Authorization: `Bearer ${token}` }, signal: timeout(10_000) },
    );
    if (!userRes.ok) return null;
    const userJson = await userRes.json();
    const userId = userJson?.data?.id;
    if (!userId) return null;
    const tl = await fetch(
      `https://api.x.com/2/users/${userId}/tweets?max_results=10&exclude=replies&tweet.fields=created_at,public_metrics,attachments,entities,referenced_tweets&expansions=attachments.media_keys,referenced_tweets.id,referenced_tweets.id.author_id,author_id&media.fields=preview_image_url,url,type,variants,width,height&user.fields=name,username,profile_image_url`,
      { headers: { Authorization: `Bearer ${token}` }, signal: timeout(12_000) },
    );
    if (!tl.ok) return null;
    const data = await tl.json();
    const users = new Map<string, any>((data.includes?.users || []).map((u: any) => [u.id, u]));
    const mediaMap = new Map<string, any>((data.includes?.media || []).map((m: any) => [m.media_key, m]));
    const tweets: FeedPost[] = [];
    for (const t of data.data || []) {
      const author = users.get(t.author_id) || userJson.data;
      const mediaKeys = t.attachments?.media_keys || [];
      const media = mediaKeys
        .map((k: string) => mediaMap.get(k))
        .filter(Boolean)
        .map((m: { type: string; variants?: { content_type: string; bit_rate?: number; url: string }[]; url?: string; preview_image_url?: string; width?: number; height?: number }) => {
          const isVideo = m.type === "video" || m.type === "animated_gif";
          const url = isVideo
            ? [...(m.variants || [])]
                .filter((v) => v.content_type === "video/mp4")
                .sort((a, b) => (b.bit_rate || 0) - (a.bit_rate || 0))[0]?.url || m.preview_image_url
            : m.url || m.preview_image_url;
          return {
            type: isVideo ? ("video" as const) : ("photo" as const),
            url: url || "",
            poster: m.preview_image_url || m.url || null,
            width: m.width || null,
            height: m.height || null,
          } satisfies FeedMedia;
        })
        .filter((m: FeedMedia) => m.url);
      tweets.push({
        id: t.id,
        url: `https://x.com/${author.username}/status/${t.id}`,
        text: t.text || "",
        createdAt: t.created_at,
        likes: t.public_metrics?.like_count ?? 0,
        replies: t.public_metrics?.reply_count ?? 0,
        reposts: t.public_metrics?.retweet_count ?? 0,
        views: t.public_metrics?.impression_count ?? null,
        author: {
          handle: author.username,
          name: author.name,
          avatar: author.profile_image_url || null,
        },
        media,
        collaborators: [],
        quote: null,
      });
    }
    return tweets;
  } catch (err) {
    console.warn("[xfeed] official api failed", (err as Error)?.message || err);
    return null;
  }
}

export async function loadRipBeysFeed(): Promise<FeedPayload> {
  const now = Date.now();
  if (cache && cache.expiresAt > now) return cache.value;

  let payload: FeedPayload;
  const official = await fetchOfficialTimeline();
  if (official?.length) {
    payload = {
      handle: HANDLE,
      profileUrl: PROFILE,
      source: "x-api",
      fetchedAt: new Date().toISOString(),
      posts: official,
    };
  } else {
    const ids = await discoverIds();
    const hydrated = (await Promise.all(ids.map(hydrateId))).filter(Boolean) as FeedPost[];
    const posts = hydrated.filter(
      (p) => p.author.handle.toLowerCase() === HANDLE.toLowerCase(),
    );
    payload = {
      handle: HANDLE,
      profileUrl: PROFILE,
      source: "live",
      fetchedAt: new Date().toISOString(),
      posts: posts.length ? posts : hydrated.slice(0, 6),
    };
  }

  cache = { value: payload, expiresAt: now + CACHE_TTL_SEC * 1000 };
  return payload;
}

