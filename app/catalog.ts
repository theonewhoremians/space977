export type PublishedVideo = {
  // Persist imported identities even when a later import changes the order.
  id?: string;
  title: string;
  metadata: string;
  views: string;
  likes: string;
  comments: string;
  ranking: string;
  average: string;
  thumb: number;
  duration?: string;
  averageDuration?: string;
  realtime?: string;
  isSample?: boolean;
  featured?: boolean;
};

export function videoId(video: PublishedVideo) {
  // Existing local saves use zero-based catalog slots. The artwork number
  // is one-based and stays fixed when a list is filtered or reordered.
  return video.id ?? String(video.thumb - 1);
}

export const defaultPublishedVideos: PublishedVideo[] = [
  { title: "I will Never leave Chapter 1 😭😭 | #gta6 #gtavi #shorts #shortsfeed", metadata: "First 52 minutes", views: "398", likes: "3", comments: "1", ranking: "7 of 10", average: "—", thumb: 1, duration: "0:32", isSample: true, featured: true },
  { title: "Jason Aura ♾️++++ | #gta6 #gtavi #shorts #shortsfeed #ytshorts", metadata: "First 17 hours 6 minutes", views: "11K", likes: "423", comments: "4", ranking: "3 of 10", average: "—", thumb: 2, isSample: true },
  { title: "Myth Busting in GTA 6 | part 1", metadata: "First 23 hours 36 minutes", views: "184", likes: "2", comments: "0", ranking: "9 of 10", average: "—", thumb: 3, isSample: true },
];

const archive: [string, string, string, string?][] = [
  ["1 Hp Moment | #gta6 #gtavi", "2.7K", "27"],
  ["Why Google Maps 😭😭 | #gta6 #gtavi #shorts #shortsfeed #ytshorts", "31K", "86"],
  ["They don't want you to know", "1.2K", "31"],
  ["Isn't that a good idea 🤔", "1.4K", "10"],
  ["Rockstar When it Comes To Details...", "17K", "73"],
  ["Bike ❌ Compass ✅", "1.2K", "7"],
  ["The Immortal NPC in GTA 6 😱", "24.3K", "31"],
  ["why rockstar? 😭😭 | #gta6 #gtavi", "22.6K", "45"],
  ["itne glitches kyu 😭😭 pt 2 | Gta 6", "17.7K", "40"],
  ["I Finally Earned Over 3000...", "9", "1", "26:25"],
  ["Killed The Immortal NPC in GTA 6", "57", "1", "1:15"],
  ["Finding Donnie’s Package", "9", "1", "39:35"],
  ["Road To Millionaire in GTA 6 ❤️", "53", "2", "27:08"],
  ["IGNORING LUCIA while she is...", "91", "5", "17:11"],
  ["Finally Lucia is Back in GTA 6", "20", "0", "49:58"],
  ["Playing Games in GTA 6", "14", "0", "30:00"],
  ["I Stole The Fast And Furious Supercar", "141", "0"],
  ["Deep Sea Fishing In GTA 6 | #gta6", "46", "0"],
];

export const otherVideos: PublishedVideo[] = archive.map(([title, views, likes, duration], i) => ({
  title, views, likes, duration, isSample: true, thumb: i + 4, metadata: "Since published",
  comments: "0", ranking: "—", average: "—",
}));

export type CatalogProps = {
  videos: PublishedVideo[];
  images: string[];
  openVideo: (index: number) => void;
  editMode: boolean;
  onToggleEdit: () => void;
  customImages: Record<string, string>;
  channelGraphs: Record<string, number[]>;
  onChannelGraphChange: (key: string, points: number[]) => void;
  onImageChange: (key: string, file: File) => void;
};


