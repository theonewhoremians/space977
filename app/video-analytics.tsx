import { useLayoutEffect, useRef, useState } from "react";
import { ArrowLeft, ArrowUp, Clock, Info } from "lucide-react";
import { videoId, type PublishedVideo } from "./catalog";
import { EditableBarChart } from "./editable-bar-chart";
import { EditableLineChart } from "./editable-line-chart";
import { ImageUpload } from "./image-upload";
import { PercentageText, SharedLabel, percentageWidth, usePercentage } from "./percentage";
import { Carousel, Sparkle, useSwipeTabs } from "./studio-controls";
import { useVideoGraphs } from "./video-graphs";

const tabs = ["Overview", "Reach", "Engagement", "Audience"] as const;
export type VideoAnalyticsTab = typeof tabs[number] | "Geography";
type Props = {
  video: PublishedVideo;
  images: Record<string, string>;
  onImageChange: (key: string, file: File) => void;
  analyticsTab: VideoAnalyticsTab;
  onAnalyticsTabChange: (tab: VideoAnalyticsTab) => void;
  onBack: () => void;
  onToggleEdit: () => void;
};
type Graphs = ReturnType<typeof useVideoGraphs>;
type Metric = {
  name: string;
  value: string;
  ticks: string[];
  left: number;
  note?: string;
  dates?: string[];
};

const views = { name: "Views", value: "", note: "29.5K more than usual", ticks: ["36.0K","24.0K","12.0K","0"], left: 59 };
const metrics: Record<string, Metric> = {
  views,
  subscribers: { name: "Subscribers", value: "+10", ticks: ["12","8","4","0"], left: 43 },
  engagedViews: { name: "Engaged views", value: "17.9K", ticks: ["18.0K","12.0K","6.0K","0"], left: 59 },
  uniqueViewers: { name: "Unique viewers", value: "17.3K", ticks: ["9.3K","6.2K","3.1K","0"], dates: ["Dec 13","Dec 24"], left: 53 },
  watchTime: { name: "Watch time (hours)", value: "218", note: "208 more than usual", ticks: ["225","150","75.0","0.0"], left: 52 },
  averageDuration: { name: "Average view duration", value: "0:42", note: "0:16 more than usual", ticks: ["0:45","0:30","0:15","0:00"], left: 52 },
  retention: { name: "Audience Retention", value: "", ticks: ["100%","66%","33%","0%"], dates: ["0:00","0:54"], left: 64 },
};
const published = "Views · Since published";
const watchTime = "Watch time (hours) · Since published";
const grid = [0, 1/3, 2/3, 1];
// 100% sits partway down the chart because repeat views can exceed 100%.
const retentionGrid = [100, 66, 33, 0].map(tick => 1 - tick / 160.5);

function MetricCard({ id, graphs, legacy, video }: { id: string; graphs: Graphs; legacy?: number; video?: PublishedVideo }) {
  const { editMode } = usePercentage();
  const { name, value, note, ticks, dates, left } = metrics[id];
  const retention = id === "retention";
  const featured = retention && video?.featured;
  const property = id === "views" || id === "averageDuration" ? id : undefined;
  const unique = id === "uniqueViewers";
  const positions = retention ? retentionGrid : grid;
  const data = graphs.get(id)!;
  const upper = graphs.get(id + "Shadow");
  const lower = graphs.get(id + "Lower");

  return <article className={"va-card " + (retention ? "va-retention" : "va-metric")} data-text-group={id} data-legacy-start={featured ? undefined : legacy}>
    {retention ? <>
      <div className="va-pair"><h2 data-legacy-index={featured ? legacy : undefined}>{name}</h2>
        <strong><span data-video-field="averageDuration">{video?.averageDuration ?? metrics.averageDuration.value}</span>{" ("}<span data-text-group="retention-average" data-video-field="average">{video?.average}</span>)</strong>
      </div>
      <p data-legacy-index={featured && legacy ? legacy + 1 : undefined}>Average view duration · Lifetime</p>
    </> : <>
      <h3 data-video-field={id === "views" ? "viewsLabel" : undefined}>{name}</h3>
      <strong className="va-number"><span data-video-field={property}>{property ? video?.[property] ?? value : value}</span>
        {note && <ArrowUp className="va-up" size={19} strokeWidth={2.6}/>}
        {unique && <Clock size={18} color="#aaa"/>}
      </strong>
      {note && <p>{note}</p>}
    </>}
    <div className="va-plot" style={{ paddingLeft: left - 17.5 }}>
      {ticks.map((tick, i) => <small key={i} style={{ top: positions[i] * 100 + "%" }}>{tick}</small>)}
      <EditableLineChart data={data} max={100} grid={positions} color={retention ? "#e63896" : "var(--accent)"}
        strokeWidth={1.85} pending={unique ? 1/11 : 0} editMode={editMode} onChange={next => graphs.set(id, next)}
        shadowData={upper} onShadowChange={next => graphs.set(id + "Shadow", next)}
        lowerData={lower} onLowerChange={next => graphs.set(id + "Lower", next)}/>
      <footer className={dates ? "" : "va-days"}><span>{dates?.[0] ?? "0"}</span><span data-video-field={retention ? "duration" : undefined}>{retention ? video?.duration ?? "0:30" : dates?.[1] ?? "10 days"}</span></footer>
    </div>
  </article>;
}

const sources = [
  ["channelPages", "Channel pages", "12"], ["shortsFeed", "Shorts feed", "1"],
  ["otherFeatures", "Other YouTube features", "0"], ["playlists", "Playlists", "0"],
];

function Realtime({ graphs, video }: { graphs: Graphs; video: PublishedVideo }) {
  const { editMode } = usePercentage();
  const bars = (id: string) => <EditableBarChart data={graphs.get(id)!} editMode={editMode} onChange={next => graphs.set(id, next)}/>;
  return <article className="va-card va-live" data-text-group="live" data-legacy-start={video.featured ? 26 : 32}>
    <h2>Realtime</h2>
    <strong className="va-number" data-video-field="realtime">{video.realtime ?? "13"}</strong><p>Views · 48 hours</p>{bars("realtime")}
    <h3>Top traffic sources</h3>
    {sources.map(([id, name, value]) => <div className="va-source" key={id} data-text-group={id}>
      <span>{name}</span><strong>{value}</strong>{bars(id)}
    </div>)}
  </article>;
}

type Rows = [name: string, value: string, detail?: string][];
const countries: Rows = [["United States","33.6%"],["India","16.9%"],["Germany","5.0%"],["United Kingdom","4.6%"],["Canada","3.0%"]];

function ProgressRows({ id, rows, geography }: { id: string; rows: Rows; geography?: boolean }) {
  const values = usePercentage();
  return <div className="va-progress">{rows.map(([name, value], index) => {
    const key = id + "/" + index;
    const width = percentageWidth(values.get(key, value));
    return <div key={key}>
      <div className="va-pair">
        {geography ? <SharedLabel id={key + "/name"} initial={name}/> :
          <span data-legacy-index={id === "reach/search-terms" && index < 2 ? 26 + index : undefined}>{name}</span>}
        <PercentageText id={key} label={name} initial={value}/>
      </div>
      <div className="va-meter"><i style={{ width: width + "%", minWidth: width ? 7 : 0 }}/></div>
    </div>;
  })}</div>;
}

function ProgressCard({ id, title, subtitle = published, rows, legacy, open }: {
  id: string; title: string; subtitle?: string; rows: Rows; legacy?: number; open?: () => void;
}) {
  const { editMode } = usePercentage();
  const clickable = open && !editMode;
  return <article className="va-card" data-text-group={id}>
    {clickable && <button className="va-open" aria-label="Open top geographies" onClick={open}/>}
    <h2 data-legacy-index={legacy}>{title}</h2><p data-legacy-index={legacy && legacy + 1}>{subtitle}</p>
    <ProgressRows id={id} rows={rows} geography={!!open}/>
  </article>;
}

const breakdowns: Record<string, { title: string; subtitle: string; rows: Rows; colors: string[]; order: number[]; legacy: number }> = {
  "reach/traffic": {
    title: "How viewers find this video", subtitle: published, legacy: 14,
    rows: [["Shorts feed","94.0%"],["YouTube search","3.8%"],["Other YouTube features","1.9%"],["Channel pages","0.2%"],["Other","0.2%"]],
    colors: ["#dfdbfd","#9c91f9","#6258cb","#bb5ed2","#6d6d6d"], order: [0,2,1,3,4],
  },
  "engagement/viewers": {
    title: "How viewers engaged", subtitle: "Since published", legacy: 45,
    rows: [["Stayed to watch","76.8%"],["Swiped away","23.3%"]], colors: ["#e63896","#972c68"], order: [0,1],
  },
  "audience/behavior": {
    title: "Audience by watch behavior", subtitle: "Unique viewers · Since published", legacy: 21,
    rows: [["New viewers","87.7%"],["Casual viewers","12.3%"],["Regular viewers","< 0.1%"]],
    colors: ["#e6d4f1","#bb65ef","#903cc1"], order: [0,1,2],
  },
  "audience/devices": {
    title: "Device type", subtitle: watchTime, legacy: 27,
    rows: [["Mobile","80.8%"],["Computer","8.7%"],["TV","6.8%","Co-view rate: 1.44"],["Tablet","3.6%"]],
    colors: ["#e6d4f1","#bb65ef","#903cc1","#d554a2"], order: [0,2,3,1],
  },
};

function Breakdown({ id }: { id: string }) {
  const percentages = usePercentage();
  const { rows, title, subtitle, legacy, order, colors } = breakdowns[id];
  const engaged = id === "engagement/viewers";
  const behavior = id === "audience/behavior";
  // Preserve each category's storage key when the presentation order changes.
  const keys = order.map(index => id + "/" + index);
  return <article className="va-card" data-text-group={id}>
    <h2><span data-legacy-index={legacy}>{title}</span>{behavior && <Clock size={18} color="#aaa"/>}</h2>
    <p data-legacy-index={legacy + 1}>{subtitle}</p>
    <div className="va-segments" aria-hidden="true">
      {rows.map(([, value], i) => {
        const width = percentageWidth(percentages.get(keys[i], value));
        return width > 0 && <i key={keys[i]} style={{ background: colors[i], flexBasis: width + "%" }}/>;
      })}
    </div>
    <div className={engaged ? "va-split" : "va-legend"}>
      {rows.map(([name, value, detail], i) => <div key={keys[i]}>
        {!engaged && <i style={{ background: colors[i] }}/>}
        <div><span data-legacy-index={behavior ? undefined : legacy + 2 + order[i]}>{name}</span>{detail && <small>{detail}</small>}</div>
        <PercentageText id={keys[i]} label={name} initial={value}/>
      </div>)}
    </div>
  </article>;
}

const suggestions = [
  ["BACKROOMS #3", "66.7%"],
  ["Mandy Called Jason AGAIN After...", "33.3%"],
];
const watched = [
  ["Jason Aura ♾️++++ | #gta6 #gtavi #shorts", "Decoy Playz · 15.9K views · 11 days ago"],
  ["I will Never leave Chapter 1 😭😭 | #gta6 #shorts", "Decoy Playz · 1.8K views · 10 days ago"],
  ["Dev knew about this already 😁 | #gta6 #shorts", "Decoy Playz · 1.9K views · 9 days ago"],
  ["Bike ❌ Compass ✅ | #gta6 #gtavi #shorts", "Decoy Playz · 3.7K views · 13 days ago"],
  ["Lucia or Mandy?? pt 2 😁😁 | #gta6 #gtavi", "Decoy Playz · 7.1K views · 6 days ago"],
];

function VideoList({ video, images, onImageChange, related = false }: Pick<Props, "video" | "images" | "onImageChange"> & { related?: boolean }) {
  const id = related ? "watched" : "suggestions";
  return <article className={"va-card va-" + id} data-text-group={id} data-legacy-start={related ? 24 : 28}>
    <h2>{related ? "Viewers also watch" : "Content suggesting this Short"}</h2>
    <p>{related ? "Last 90 days" : published}</p>
    <div className="va-videos">
      {(related ? watched : suggestions).map(([title, info], index) => {
        const key = id + "-" + index;
        const imageKey = "video-" + videoId(video) + "-" + key;
        return <div key={key} data-text-group={key}>
          <ImageUpload label={title + " thumbnail"} src={images[imageKey]} onChange={file => onImageChange(imageKey, file)}/>
          <div><span>{title}</span>{related && <small>{info}</small>}</div>
          {!related && <PercentageText id={key} label={title} initial={info}/>}
        </div>;
      })}
    </div>
    {related && <small data-text-group="watched-footer">+10 more</small>}
  </article>;
}

const periods = ["Since published", "First 24H", "7D", "28D", "90D"];

function Geography() {
  const [period, setPeriod] = useState(0);
  const { editMode } = usePercentage();
  const id = period === 0 ? "geography" : "geography-" + period;
  return <>
    <div className="va-periods rail" data-text-group="periods">
      {periods.map((item, i) => <button key={item} aria-pressed={period === i} onClick={() => { if (!editMode) setPeriod(i); }}>
        <span>{item}</span>
      </button>)}
    </div>
    <section key={id} data-text-group={id + "-range"}>
      <div className="va-pair va-dates"><span>{period === 0 ? "Dec 14 – 24, 2026" : periods[period]}</span><span>Views</span></div>
      <ProgressRows id={id} rows={period === 0 ? countries : countries.map(([name]) => [name,"0%"])} geography/>
    </section>
  </>;
}

export function VideoAnalyticsPage(props: Props) {
  const { video, images, onImageChange, analyticsTab: tab, onAnalyticsTabChange, onBack, onToggleEdit } = props;
  const { editMode } = usePercentage();
  const id = videoId(video);
  const graphs = useVideoGraphs(id);
  const titleTap = useRef(0);
  const audienceScroll = useRef(0);
  const geography = tab === "Geography";
  const imageKey = "video-" + id;

  function toggleEditing() {
    const now = Date.now();
    if (now - titleTap.current < 700) {
      onToggleEdit();
      titleTap.current = 0;
    } else titleTap.current = now;
  }

  function select(next: VideoAnalyticsTab) {
    if (editMode || next === tab || geography) return;
    if (next === "Geography") audienceScroll.current = document.querySelector(".screen-scroll")?.scrollTop ?? 0;
    onAnalyticsTabChange(next);
  }

  useLayoutEffect(() => {
    const scroll = document.querySelector(".screen-scroll");
    if (scroll) scroll.scrollTop = tab === "Audience" ? audienceScroll.current : 0;
    if (tab !== "Geography") audienceScroll.current = 0;
    titleTap.current = 0;
  }, [tab]);

  function back() {
    if (!geography) return onBack();
    if (editMode) onToggleEdit();
    onAnalyticsTabChange("Audience");
  }

  const swipe = useSwipeTabs(tabs, tab, select);
  return <section {...swipe} className={"va va-" + tab.toLowerCase()} data-video-id={id}>
    <header className="va-header">
      <button type="button" aria-label="Back" onClick={back}><ArrowLeft size={30} strokeWidth={1.7}/></button>
      {!geography && <ImageUpload src={images[imageKey]} label={video.title + " thumbnail"} onChange={file => onImageChange(imageKey, file)}/>}
      <button type="button" className="va-title" onClick={toggleEditing} aria-pressed={editMode}
        aria-label={editMode ? "Double tap to finish editing analytics" : "Double tap to edit analytics"}>
        <span key={geography ? "geo" : "title"} data-video-field={geography ? undefined : "title"} data-text-group={geography ? "geography" : "title"} data-legacy-index={geography ? undefined : 0}>
          {geography ? "Top geographies" : video.title}
        </span>
      </button>
      <Sparkle/>
    </header>
    {!geography && <nav className="va-tabs" aria-label="Video analytics sections" data-text-group="tabs" data-legacy-start="1">
      {tabs.map(name => <button key={name} aria-current={tab === name ? "page" : undefined} onClick={() => select(name)}><span>{name}</span></button>)}
    </nav>}
    <div key={tab} className="va-content">
      {tab === "Overview" && <>
        <h1 data-text-group="summary" data-legacy-index="5">{"Great job! Views are 8.4 times higher\nthan your other Shorts and your Short\ngot shared more."}</h1>
        <Carousel label="Overview graph">
          <MetricCard graphs={graphs} id="views" legacy={6} video={video}/>
          <MetricCard graphs={graphs} id="subscribers" legacy={15}/>
        </Carousel>
        <MetricCard graphs={graphs} id="retention" legacy={23} video={video}/>
        <Realtime graphs={graphs} video={video}/>
      </>}
      {tab === "Reach" && <>
        <MetricCard graphs={graphs} id="views" legacy={5} video={video}/>
        <Breakdown id="reach/traffic"/>
        <ProgressCard id="reach/external" title="External sites or apps" legacy={21} rows={[["com.whatsapp","100.0%"]]}/>
        <ProgressCard id="reach/search-terms" title="YouTube search terms" legacy={24}
          rows={[["gta 6 gameplay","14.9%"],["gta 6 sexualities","5.5%"],["gta vi gameplay","1.6%"]]}/>
        <VideoList {...props}/>
        <article className="va-card" data-text-group="reach/playlists" data-legacy-start="31">
          <h2>Playlists featuring this Short</h2><p>{published}</p>
          <div className="va-message"><Info size={26}/><span>Not enough traffic data to show this report</span></div>
        </article>
      </>}
      {tab === "Engagement" && <>
        <Carousel label="Engagement graph">
          <MetricCard graphs={graphs} id="engagedViews" legacy={5}/>
          <MetricCard graphs={graphs} id="uniqueViewers" legacy={13}/>
          <MetricCard graphs={graphs} id="watchTime" legacy={21}/>
          <MetricCard graphs={graphs} id="averageDuration" legacy={30} video={video}/>
        </Carousel>
        <article className="va-card" data-text-group="hype" data-legacy-start="39">
          <h2>Hype</h2><p>First 7 days</p>
          <div className="va-hype">
            <div><strong className="va-number">0</strong><p>Hype points</p></div>
            <div><strong className="va-number">0</strong><p>Hypes</p></div>
          </div>
        </article>
        <Breakdown id="engagement/viewers"/>
        <MetricCard graphs={graphs} id="retention" legacy={49} video={video}/>
      </>}
      {tab === "Audience" && <>
        <Carousel label="Audience graph">
          <MetricCard graphs={graphs} id="uniqueViewers" legacy={5}/>
          <MetricCard graphs={graphs} id="subscribers" legacy={13}/>
        </Carousel>
        <Breakdown id="audience/behavior"/>
        <VideoList {...props} related/>
        <Breakdown id="audience/devices"/>
        <ProgressCard id="age" title="Age" legacy={33} subtitle="Since published · Views"
          rows={[["13–17 years","6.8%"],["18–24 years","20.6%"],["25–34 years","51.0%"],["35–44 years","17.1%"],["45–54 years","4.0%"],["55–64 years","0.4%"],["65+ years","0.2%"]]}/>
        <ProgressCard id="gender" title="Gender" legacy={36} subtitle="Since published · Views"
          rows={[["Male","93.2%"],["Female","6.6%"],["User-specified","0.1%"]]}/>
        <ProgressCard id="geography" title="Top geographies" legacy={39} rows={countries.slice(0, 3)} open={() => select("Geography")}/>
        <ProgressCard id="subtitles" title="Top subtitle/CC languages" legacy={42} rows={[["No subtitles/CC","98.1%"],["English","1.8%"]]}/>
        <ProgressCard id="Watch time from subscribers" title="Watch time from subscribers" legacy={45} subtitle={watchTime} rows={[["Not subscribed","100.0%"]]}/>
      </>}
      {geography && <Geography/>}
    </div>
  </section>;
}
