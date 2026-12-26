import { useCallback, useEffect, useMemo, useState } from "react";
import { videoId, type PublishedVideo } from "./catalog";
import { readStudioEntry, readStudioValue, watchStudioValue } from "./studio-storage";

export const videoFieldsKey = "creator-studio-video-fields-v1";
type Fields = Record<string, string>;
const properties = ["title","metadata","views","likes","comments","ranking","average","duration","averageDuration","realtime"] as const;
type Property = typeof properties[number];
type Edits = Partial<Record<Property, string>>;

// Old pages saved separate copies of a video's values. Use the most recently
// saved page for each field until the user edits the shared value directly.
function previousEdits(catalog: PublishedVideo[]) {
  const pages = new Map<string, ReturnType<typeof readStudioEntry>>();
  function page(name: string) {
    const key = "creator-studio-fields-v1/" + name;
    if (!pages.has(key)) pages.set(key, readStudioEntry(key));
    return pages.get(key)!;
  }
  return catalog.map(video => {
    const edits: Edits = {};
    if (video.id) return edits;
    const id = videoId(video);
    const times: Partial<Record<Property, number>> = {};
    function take(name: Property, value: unknown, time: number) {
      if (typeof value !== "string" || time <= (times[name] ?? -1)) return;
      edits[name] = value;
      times[name] = time;
    }
    function collect(source: string, prefix: string, fields: Partial<Record<Property, (number | string)[]>>) {
      const entry = page(source);
      if (!entry.value) return;
      const saved = entry.value as Fields;
      for (const name of Object.keys(fields) as Property[]) {
        for (const slot of fields[name]!) take(name, saved[prefix + slot], entry.updatedAt);
      }
    }
    collect("Dashboard", "video-" + video.thumb + "/", {
      title:[0], metadata:[1], views:[8,2], likes:[3,12], comments:[4,14], ranking:[6], average:[10],
    });
    const shelf = video.thumb <= 12 ? "Shorts" : "Videos";
    for (const source of ["Content", "Content-" + shelf, "Content-Search"]) {
      collect(source, "media-" + (shelf === "Shorts" ? 1 : 0) + "-" + id + "/", {
        title:[0], views:[1], likes:[2],
      });
    }
    collect("VideoDetail-" + id, "page/", {
      duration:[0], title:[1], metadata:[8], ranking:[10], views:[12], average:[14], likes:[16],
    });
    const report = "VideoAnalytics-" + id;
    collect(report, "", {
      title:["title/0"], views:["views/1","reachViews/1"], averageDuration:["averageDuration/1"],
      duration:["retention/8"], realtime:["live/1"],
    });
    collect(report + "-Overview", "page/", { title:[0], views:[7], realtime:[video.featured ? 27 : 33] });
    collect(report + "-Reach", "page/", { title:[0], views:[6] });
    collect(report + "-Engagement", "page/", { title:[0], averageDuration:[31] });
    collect(report + "-Audience", "page/", { title:[0] });
    const analytics = page(report);
    const retention = (analytics.value as Fields | null)?.["retention/1"];
    const parts = retention?.match(/^(.*?)\s*\((.*?)\)$/);
    if (parts) {
      take("averageDuration", parts[1], analytics.updatedAt);
      take("average", parts[2], analytics.updatedAt);
    } else if (retention !== undefined) take("averageDuration", retention, analytics.updatedAt);
    return edits;
  });
}

export function useVideoCatalog(published: PublishedVideo[], archive: PublishedVideo[]) {
  const [saved, setSaved] = useState(() => readStudioValue<Fields>(videoFieldsKey, {}));
  const refresh = useCallback(() => setSaved(readStudioValue<Fields>(videoFieldsKey, {})), []);
  useEffect(() => watchStudioValue(videoFieldsKey, refresh), [refresh]);
  const catalog = useMemo(() => [...published, ...archive.slice(published.length)], [published, archive]);
  const previous = useMemo(() => previousEdits(catalog), [catalog]);
  // The editor updates visible copies directly. Refresh React's catalog on
  // leaving edit mode so typing never moves the caret or filters a row away.
  const videos = useMemo(() => {
    return catalog.map((video, index) => {
      const copy = { ...video, ...previous[index] };
      const prefix = videoId(video) + "/";
      for (const field of properties) {
        const value = saved[prefix + field];
        if (value !== undefined) copy[field] = value;
      }
      return copy;
    });
  }, [catalog, previous, saved]);
  return { videos, refresh };
}
