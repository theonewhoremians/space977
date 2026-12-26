import { useStudioValue } from "./studio-storage";

// The previous editor stored the entire set, including unchanged sample curves,
// whenever any one graph was edited. Only carry over user-modified series.
const legacySamples: Record<string, number[]> = {
  realtime: [26,44],
  views: [0,0,9,21,49,72,86,111,129,139,149,166,189,204,223,245,265,273,287,310,319,337,347,363,381,396,400,402],
  viewsShadow: [0,28,140,176,198,220,292,341,390,418,464,492,520,560],
  subscribers: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0],
  subscribersShadow: [1, 1, 1, 1, 1, 1, 1, 1, 1, 1],
  retention: [138, 112, 106, 106, 106, 88, 81, 72, 72, 60, 53, 53, 44, 44, 44, 36, 36],
  reachViews: [0,0,9,21,49,72,86,111,129,139,149,166,189,204,223,245,265,273,287,310,319,337,347,363,381,396,400,402],
  reachViewsShadow: [0,28,140,176,198,220,292,341,390,418,464,492,520,560],
  engagedViews: [0,0,5,10,21,27,31,41,45,49,53,59,67,83,89,100,103,112,122,129,136,140,146,154,165,169,171],
  engagedViewsShadow: [0,0],
  uniqueViewers: [0,0],
  uniqueViewersShadow: [3,3],
  watchTime: [0,0.01,0.03,0.15,0.29,0.34,0.45,0.51,0.6,0.73,0.87,0.95,1.03,1.15,1.3],
  watchTimeShadow: [0,0.1,0.4,0.8,1.6],
  averageDuration: [0,2,4,6,8,10,12,14,16,18,19],
  averageDurationShadow: [0,1,3,6,12,17,21],
  engagementRetention: [112, 108, 106, 104, 84, 74, 64, 57, 43, 32, 28, 26, 23, 21, 18, 16, 14, 13, 12, 10, 8, 8],
};


const legacyMaximum: Record<string, number> = {
  views: 570, reachViews: 570, subscribers: 3, retention: 140, engagementRetention: 120,
  engagedViews: 180, uniqueViewers: 3, watchTime: 2, averageDuration: 21,
};

// The horizontal and vertical coordinates are percentages of the visible plot.
// Use evenly spaced samples for drawing, preserving the shape between anchors.
function curve(anchors: [number, number][]) {
  let right = 1;
  return Array.from({ length: 101 }, (_, x) => {
    while (x > anchors[right][0]) right++;
    const [x0, y0] = anchors[right - 1];
    const [x1, y1] = anchors[right];
    return y0 + (y1 - y0) * (x - x0) / (x1 - x0);
  });
}

const views = curve([[0,0],[1,7.3],[3,17.4],[8,57.1],[9,62.6],[12,71.3],[16,71.8],[18,73.8],[19,76.2],[21,82.8],[23,87],[25,88.7],[31,91.8],[35,92.5],[52,92.5],[53,93.3],[100,93.3]]);
const viewsShadow = curve([[0,0],[2,4],[10,10.5],[15,11.2],[100,11.2]]);
const viewsLower = curve([[0,0],[10,3],[100,3]]);
const realtime = Array.from({ length: 48 }, (_, i) =>
  [3,12,42].includes(i) ? 50 : [16,17,20,37,38].includes(i) ? 100 : 0);

const samples: Record<string, number[]> = {
  views, viewsShadow, viewsLower,
  subscribers: curve([[0,0],[1,17],[2,25],[4,25],[5,33.3],[6,33.3],[7,66.7],[12,66.7],[13,75],[20,75],[21,83.3],[100,83.3]]),
  retention: curve([[0,100],[1,94.3],[2,85.7],[3,79.7],[4,75.9],[6,72.5],[7,71.6],[13,61.6],[15,59.3],[19,56.3],[28,52.4],[35,49.1],[40,47.6],[50,45.3],[60,43.6],[70,43],[80,42.1],[90,40.9],[95,39.6],[100,39.2]]),
  engagedViews: curve([[0,0],[1,7.9],[3,19],[8,62.1],[9,67.8],[12,77.4],[16,78],[18,80.3],[20,86.6],[22,92],[24,94.8],[32,98.7],[40,99.4],[100,99.4]]),
  uniqueViewers: [0,100,46,31,5,1,1,0,0,0,0],
  watchTime: curve([[0,0],[1,6.9],[3,17],[8,63.6],[9,68.6],[12,78.2],[16,78.7],[18,80.5],[20,85.2],[22,90.6],[26,94.1],[33,96.4],[50,97.1],[100,97.1]]),
  watchTimeShadow: curve([[0,0],[8,4],[18,5],[100,5]]),
  watchTimeLower: curve([[0,0],[12,1.4],[100,1.4]]),
  averageDuration: [0,97,93,82,74,68,74,65,56,76,40,15],
  averageDurationShadow: [0,55,60,64,56,23,52,23,65,24,59,50],
  averageDurationLower: [0,9,13,18,9,0,7,0,19,0,13,4],
  realtime,
  channelPages: realtime.map((n, i) => i === 3 ? 0 : n),
  shortsFeed: realtime.map((n, i) => i === 3 ? n : 0),
  otherFeatures: Array(48).fill(0),
  playlists: Array(48).fill(0),
};

type Graphs = Record<string, number[]>;

export function useVideoGraphs(video: string) {
  const [sets, setGraphs] = useStudioValue<Record<string, Graphs>>("creator-studio-video-graphs-v1", {});
  const saved = sets[video] ?? {};

  function changed(key: string) {
    const series = saved[key];
    return series && series.some((value, i) => value !== legacySamples[key]?.[i]);
  }

  function get(id: string): number[] | undefined {
    if (saved["plot/" + id]) return saved["plot/" + id];
    const reach = id.startsWith("views") ? id.replace("views", "reachViews") : undefined;
    if (reach && saved["plot/" + reach]) return saved["plot/" + reach];
    const old = changed(id) ? id : reach ?? (id === "retention" ? "engagementRetention" : id);
    if (!changed(old)) return samples[id];
    if (old === "realtime") return [...saved[old], ...Array(48).fill(0)].slice(0, 48);
    const max = legacyMaximum[old.replace(/Shadow$/, "")];
    return saved[old].map(value => value * 100 / max);
  }

  function set(id: string, values: number[]) {
    setGraphs(current => {
      const next = { ...current[video], ["plot/" + id]: values };
      delete next[id];
      if (id.startsWith("views")) {
        const reach = id.replace("views", "reachViews");
        delete next[reach];
        delete next["plot/" + reach];
      }
      if (id === "retention") delete next.engagementRetention;
      return { ...current, [video]: next };
    });
  }

  return { get, set };
}
