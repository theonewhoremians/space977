import { useRef, type ReactNode } from "react";
import { ArrowLeft, ChevronDown, ChevronRight, CircleHelp, EllipsisVertical, Heart, Info, Search } from "lucide-react";
import { videoId, type CatalogProps } from "./catalog";
import { useVideoGraphs } from "./video-graphs";
import { EditableLineChart } from "./editable-line-chart";
import { EditableBarChart } from "./editable-bar-chart";
import { ImageUpload } from "./image-upload";
import { PercentageText, SharedLabel, percentageWidth, usePercentage } from "./percentage";
import { Carousel, Sparkle, useSwipeTabs } from "./studio-controls";
import { useStudioValue } from "./studio-storage";

type ReportProps = CatalogProps & { section: string; onSection: (value: string) => void };
type Rows = [string, string][];
type Chart = [string, string, string[], number[]];
const views = [0,0,0,1,3,12,79,26,43,17,15,3,37,91,19,26,58,69,49,29,21,18,40,77,35,83,90,100];
const subs = [33,33,33,33,33,33,58,74,33,56,48,33,33,66,58,25,50,58,66,59,50,33,33,74,66,58,91,50,83];
const watch = [0,0,0,2,5,12,63,25,37,12,10,5,28,90,12,29,66,70,44,34,27,29,46,74,39,78,88,97];
const ticks = ["23.1K","15.4K","7.7K","0"];
const subChart: Chart = ["Subscribers","+60",["8","4","0","-4"],subs];
const overview: Chart[] = [["Views","240.8K",ticks,views],["Watch time (hours)","671",["78.3","52.2","26.1","0.0"],watch],subChart];
const shorts: Chart[] = [
  ["Views","240.3K",ticks,views],["Engaged views","122.2K",["11.7K","7.8K","3.9K","0"],watch],
  ["Likes","1.9K",["240","160","80","0"],[0,0,0,0,4,8,42,16,60,8,10,0,60,91,6,28,76,45,32,28,20,18,18,41,46,19,38,32,46]],
  ["Subscribers","+81",["9","6","3","0"],[0,0,0,11,0,34,77,0,34,34,0,0,66,78,0,34,34,44,33,23,0,0,88,66,55,78,33,78]]
];
const longViews = [0,0,0,5,8,8,16,9,28,12,38,68,59,31,36,5,27,52,50,19,11,27,12,15,16,31,14,14];
const longForm: Chart[] = [
  ["Views","554",["90","60","30","0"],longViews],["Thumbnail impressions","17.2K",["3.3K","2.2K","1.1K","0"],watch],
  ["Impressions click-through rate","2.1%",["6%","4%","2%","0%"],longViews],
  ["Average view duration","3:17",["19:30","13:00","6:30","0:00"],[0,0,0,19,15,4,11,14,6,4,11,10,10,4,53,81,19,16,9,4,72,26,99,4,6,4,4,47]]
];

function Graph({chart:[title,value,labels,defaultPoints], points, editMode, onChange}: {chart: Chart; points: number[]; editMode: boolean; onChange: (points: number[]) => void}) {
  return <article className="panel line-card"><p>{title}</p><strong>{value}</strong>
    <div className="plot">
      <div>{labels.map(label => <small key={label}>{label}</small>)}</div>
      <EditableLineChart data={points.length ? points : defaultPoints} max={100} color="var(--accent)" editMode={editMode} onChange={onChange} />
      <footer><small>Nov 15</small><small>Dec 12</small></footer>
    </div>
  </article>;
}

function Charts({data, id, catalog}: {data:Chart[]; id: string; catalog: CatalogProps}) {
  return <Carousel label="Metrics">{data.map(chart => {
    const graphKey = id + "-" + chart[0];
    return <Graph key={graphKey} chart={chart} points={catalog.channelGraphs[graphKey] || chart[3]} editMode={catalog.editMode} onChange={points => catalog.onChannelGraphChange(graphKey, points)} />;
  })}</Carousel>;
}

const defaultBars = [15,14,14,18,11,18,17,17,30,39,27,19,16,14,13,11,12,14,13,12,12,11,17,11,14,13,10,9,20,55,45,38,9,8,10,11,10,10,10,10,10,12,9,6,12,8,4,6];

function Panel({title, subtitle="Last 28 days", children, className=""}: {title:string; subtitle?:string; children?:ReactNode; className?:string}) {
  return <article className={"panel " + className}><h2>{title}</h2>{subtitle && <p>{subtitle}</p>}{children}</article>;
}

type Ranked = [number,string,string?][];
const top: Ranked = [[4,"31.9K"],[9,"24.3K"],[10,"22.6K"],[11,"17.7K"],[7,"15.3K"]];
const popular: Ranked = [[9,"7"],[2,"4","Unreal Realism 💀💀 | #gta6"],[3,"4","Karm Karne jata hu Kand Hojata..."],[10,"4"],[0,"3","Rotating Bridge in GTA 6 😭😭"]];
const videos: Ranked = [[19,"141","I Stole The Fast And Furious Supercar"],[16,"91","IGNORING LUCIA while she is..."],[13,"57"],[15,"53"],[20,"46","Deep Sea Fishing In GTA 6 | #gta6"]];
const realtime: Ranked = [7,1,4,6,8].map(index => [index, "13"]);

function RealtimeBars({ id, editMode }: { id: string; editMode: boolean }) {
  const graphs = useVideoGraphs(id);
  return <EditableBarChart data={graphs.get("realtime")!} editMode={editMode} onChange={points => graphs.set("realtime", points)}/>;
}

function Ranking({catalog, rows, live=false, wide=false}: {catalog:CatalogProps;rows:Ranked; live?:boolean;wide?:boolean}) {
  return <div className={"rankings" + (wide ? " wide" : "")}>{rows.map(([index,metric,label]) => {
    const video = catalog.videos[index];
    const id = videoId(video);
    // Custom titles in the casual-viewer list describe different videos.
    const linked = !label || rows !== popular;
    return <div className="ranking-row" key={id} data-video-id={linked ? id : undefined}>
      <ImageUpload src={linked ? catalog.images[index] : catalog.customImages["popular-" + index]} label={(linked ? video.title : label) + " thumbnail"} onChange={file => catalog.onImageChange(linked ? "video-" + id : "popular-" + index, file)} className="ranking-image" />
      <button className="ranking-data" onClick={() => catalog.openVideo(index)}>
        <span data-video-field={linked ? "title" : undefined}>{linked ? video.title : label}</span>
        <strong data-video-field={live ? "realtime" : undefined}>{live ? video.realtime ?? metric : metric}</strong>
        {live && <RealtimeBars id={id} editMode={catalog.editMode}/>}
      </button>
    </div>;
  })}</div>;
}
function Overview({catalog}: {catalog:CatalogProps}) {
  return <>
    <Charts data={overview} id="overview" catalog={catalog}/>
    <div className="panel recap"><span>Your weekly recap is here</span><ImageUpload src={catalog.customImages["weekly-recap"]} label="weekly recap image" onChange={file => catalog.onImageChange("weekly-recap", file)} className="recap-image"/></div>
    <Panel title="Top content" subtitle="Views · Last 28 days"><Ranking catalog={catalog} rows={top}/></Panel>
    <Panel title="Realtime" subtitle="" className="live">
      <div><strong>44,032</strong><p>Views · 48 hours</p><EditableBarChart data={catalog.channelGraphs["realtime-bars"] || defaultBars} editMode={catalog.editMode} onChange={points => catalog.onChannelGraphChange("realtime-bars",points)}/></div><Ranking catalog={catalog} rows={realtime} live/>
    </Panel>
  </>;
}

function Breakdown({rows, id, geography=false}: {rows: Rows; id: string; geography?: boolean}) {
  const percentages = usePercentage();
  const num = (value:string) => parseFloat(value.replace(/[^.\d]/g,"")) * (value.endsWith("K") ? 1000 : 1);
  const values = rows.map(([,value], index) => value.endsWith("%") ? percentages.get(`${id}/${index}`, value) : value);
  const total = rows.some(([,v]) => v.endsWith("%")) ? 100 : values.reduce((acc,value) => acc+num(value),0) || 1;
  return <div className="breakdown">{rows.map(([label,value], index) => <div key={index}>
    <div>{geography ? <SharedLabel id={`${id}/name/${index}`} initial={label}/> : <span>{label}</span>}
      {value.endsWith("%") ? <PercentageText id={`${id}/${index}`} initial={value} label={label}/> : <strong>{value}</strong>}</div>
    <div className="meter"><i style={{width: (value.endsWith("%") ? percentageWidth(values[index]) : num(values[index]) / total * 100) + "%"}}/></div>
  </div>)}</div>;
}
function Report({title,rows,subtitle}: {title:string;rows:Rows;subtitle?:string}) {
  return <Panel title={title} subtitle={subtitle}><Breakdown rows={rows} id={`report/${title}`}/></Panel>;
}
function Distribution({rows, id}: {rows:Rows; id: string}) {
  const percentages = usePercentage();
  return <><div className="distribution">{rows.map(([label,value], index) => <i key={label} style={{width: percentageWidth(percentages.get(`${id}/${index}`, value)) + "%"}}/>)}</div>
    <div className="legend">{rows.map(([label,value], index) => <div key={label}><i/><span>{label}{label === "TV" && <small>Co-view rate: 1.56</small>}</span><PercentageText id={`${id}/${index}`} initial={value} label={label}/></div>)}</div></>;
}
function SplitDistribution({rows, id}: {rows: Rows; id: string}) {
  const percentages = usePercentage();
  return <><div className="distribution">{rows.map(([,value], index) => <i key={index} style={{width: percentageWidth(percentages.get(`${id}/${index}`, value)) + "%"}}/>)}</div>
    <div className="split">{rows.map(([label,value], index) => <div key={label}><PercentageText id={`${id}/${index}`} initial={value} label={label}/><span>{label}</span></div>)}</div></>;
}
function EmptyReport({nothing=false}: {nothing?:boolean}) {
  return <div className="empty"><Info size={23}/><span>{nothing ? "Nothing to show for these dates" : "Not enough data to show this report"}</span></div>;
}
function AllFormats() {
  return <>
    <Carousel label="Viewers">
      <Report title="New viewers" rows={[["Shorts","97.4K"],["Videos","272"]]}/>
      <Report title="Regular viewers" rows={[["Shorts","7"],["Videos","0"]]}/>
      <Report title="Subscribers" rows={[["Shorts","+81"],["Videos","0"]]}/>
    </Carousel>
    <Report title="Views" rows={[["Shorts","240.3K"],["Videos","554"]]}/>
    <Report title="Published content" rows={[["Shorts","50"],["Videos","16"],["Posts","1"]]}/>
    <Panel title="Viewers across formats" subtitle="Returning viewers · Last 28 days"><Distribution id="content/formats" rows={[["Shorts only","97%"],["Watching both","2%"],["Videos only","1%"]]}/></Panel>
    <Panel title="Typical views" subtitle="First 28 days"><EmptyReport/></Panel>
    <Panel title="How viewers find you" subtitle="Views · Last 28 days"><Distribution id="content/discovery" rows={[["Shorts feed","96.1%"],["YouTube search","2.5%"],["Other YouTube features","0.9%"],["Channel pages","0.1%"],["Other","0.3%"]]}/></Panel>
    <Panel title="Top remixed"><EmptyReport/></Panel>
  </>;
}

function ByFormat({catalog, format}: {catalog:CatalogProps;format:string}) {
  if (format === "All") return <AllFormats/>;
  if (format === "Posts") return <><Report title="Published posts" rows={[["Posts","1"]]}/><Panel title="Top posts"><EmptyReport/></Panel></>;
  if (format === "Playlists") return <Report title="Top playlists" subtitle="Views · Last 28 days" rows={[["GTA 6 shorts","0"],["GTA 6","0"]]}/>;
  const short = format === "Shorts";
  return <><div className={short ? "" : "long-form"}><Charts data={short ? shorts : longForm} id={"content-" + format.toLowerCase()} catalog={catalog}/></div>
    {short && <Panel title="How viewers engaged">
      <SplitDistribution id="content/engaged" rows={[["Stayed to watch","70.0%"],["Swiped away","30.0%"]]}/>
    </Panel>}
    <Panel title={"Top " + (short ? "Shorts" : "videos")} subtitle="Views · Last 28 days"><Ranking rows={short ? top : videos} catalog={catalog} wide={!short}/></Panel>
    <Carousel label="Discovery">
      <Report title="Content suggesting you" subtitle="Views · Last 28 days" rows={[["Unang NAKAW na VINTAGE CAR...","2.3%"],["MY FIRST MISSION WITH LUCIA |...","2.3%"],["STEALING MILLIONAIRES CARS I...","2.3%"]]}/>
      <Report title="YouTube search terms" subtitle="Views · Last 28 days" rows={[["ignoring lucia","3.2%"],["mrbeast","1.5%"]]}/>
    </Carousel>
    {!short && <Panel title="Key moments for audience retention" subtitle="Latest videos · Last 365 days">
      <div className="retention-options"><button className="chosen">Intros</button>{["Top moments","Spikes","Dips"].map(item => <button disabled key={item}>{item}</button>)}</div>
      <small>Still watching at 0:30</small><Ranking catalog={catalog} rows={[[19,"44%",videos[0][2]]]} wide/>
    </Panel>}
  </>;
}


const countries: Rows = [["India","41.3%"],["United States","6.1%"],["Indonesia","4.8%"],["Germany","2.4%"],["Russia","2.0%"],["Brazil","2.0%"],["Pakistan","1.8%"],["Bangladesh","1.8%"],["Iran","1.8%"],["France","1.7%"]];
const channels = [["VIPER","5.7K"],["JayCH","1.0K"],["Burger","74"],["SPIDERRIZZ GTA","3.4K"],["Reel Review","239"]];
const watched = [
  ["GTA 5 vs GTA 6... HELICOPTER Crash P...","JayCH · 25.4K views · 3 days ago"],
  ["GTA VI 🌹 #gta6 #gtagta #gta5 #trevor ...","PRIMEGTAS · 25.5K views · 3 days ago"],
  ["GTA 6 EXTENDED LOOK VS GTA 5 (Char...","Reel Review · 13.9K views · 3 days ago"],
  ["Jason assist in GTA 6","VIPER · 24.4K views · 6 days ago"],
  ["Jason is built different 💀 #shorts #gta...","Nosux Gaming · 21.8K views · 4 days ago"],
];
function ViewerList({catalog, isChannels=false}: {catalog: CatalogProps; isChannels?:boolean}) {
  return <Panel title={isChannels ? "Channels your audience watches" : "What your audience watches"} subtitle={isChannels ? "Last 28 days" : "Last 7 days"}>
    <div className={"viewers" + (isChannels ? " channels" : "")}>{(isChannels ? channels : watched).map(([title,sub],i) =>
      <div key={title}><ImageUpload src={catalog.customImages[(isChannels ? "channel-" : "watched-") + i]} label={title + " profile image"} onChange={file => catalog.onImageChange((isChannels ? "channel-" : "watched-") + i, file)} className="viewer-image"/><div><span>{title}</span><small>{sub}{isChannels && " subscribers"}</small></div></div>)}</div>
    <small>+10 more</small>
  </Panel>;
}
function HeatMap() {
  return <Panel title="When your viewers are on YouTube" subtitle="Your local time (GMT +0530) · Last 28 days">
    <div className="heatmap"><div>{["11:59 PM","5:59 AM","11:59 AM","5:59 PM"].map(time => <small key={time}>{time}</small>)}</div>
      {Array.from("SMTWTFS").map((day,d) => <div key={d}><small>{day}</small>{Array.from({length:24},(_,h) =>
        <i key={h} style={{opacity: Math.max(.04, Math.min(1,(h-5)/17 + .12*Math.cos(h*2+d*3) + .08*Math.sin(d*3)))}}/>)}</div>)}
    </div>
  </Panel>;
}
function Audience({catalog, onGeo}: {catalog:CatalogProps; onGeo:()=>void}) {
  return <>
    <Charts data={[["Monthly audience","107.5K",["120K","80K","40K","0"],[0,1,2,3,11,14,17,19,20,21,22,28,34,36,38,44,50,55,59,61,64,66,70,73,78,83,90]],subChart]} id="audience" catalog={catalog}/>
    <Panel title="Audience by watch behavior" subtitle="Monthly audience · Dec 12, 2026"><Distribution id="audience/behavior" rows={[["New viewers","98.6%"],["Casual viewers","1.4%"],["Regular viewers","< 0.1%"]]}/></Panel>
    <Carousel label="Popular videos">
      <Panel title="Popular with new viewers" subtitle="Views · Last 28 days"><Ranking rows={top} catalog={catalog}/></Panel>
      <Panel title="Popular with casual viewers" subtitle="Views · Last 28 days"><Ranking rows={popular} catalog={catalog}/></Panel>
      <Panel title="Popular with regular viewers" subtitle="Views · Last 28 days"><EmptyReport nothing/></Panel>
    </Carousel>
    <HeatMap/>
    <Panel title="Device type" subtitle="Watch time (hours) · Last 28 days"><Distribution id="audience/devices" rows={[["Mobile","66.1%"],["TV","23.8%"],["Computer","5.5%"],["Tablet","4.4%"]]}/></Panel>
    <Report title="Age" subtitle="Last 28 days · Views" rows={[["13–17","10.7%"],["18–24","20.9%"],["25–34","34.7%"],["35–44","22.2%"],["45–54","8.2%"],["55–64","1.8%"],["65+","1.4%"]]}/>
    <Report title="Gender" subtitle="Last 28 days · Views" rows={[["Male","78.4%"],["Female","21.6%"],["User-specified","0.0%"]]}/>
    <div role="button" tabIndex={0} className="geography-link" onClick={() => {if (!catalog.editMode) onGeo();}} onKeyDown={e => {if(e.key === "Enter" && e.target === e.currentTarget && !catalog.editMode) onGeo();}}>
      <Panel title="Geography" subtitle="Views · Last 28 days"><Breakdown id="geography" geography rows={countries.slice(0,3)}/></Panel>
    </div>
    <Report title="Top subtitle/CC languages" subtitle="Views · Last 28 days" rows={[["No subtitles/CC","99.4%"],["English","0.4%"],["Hindi","0.1%"]]}/>
    <Report title="Watch time from subscribers" subtitle="Watch time (hours) · Last 28 days" rows={[["Not subscribed","99.9%"]]}/>
    <ViewerList catalog={catalog}/><ViewerList catalog={catalog} isChannels/>
    <Panel title="Formats your viewers watch on YouTube">
      <Breakdown id="audience/formats" rows={[["Videos","100%"],["Shorts","100%"],["Live","100%"]]}/>
      <footer><small>Nobody watches</small><small>Everybody watches</small></footer>
    </Panel>
  </>;
}

function Geography({back, editMode, onToggleEdit}: {back:()=>void; editMode:boolean; onToggleEdit:()=>void}) {
  const [type,setType] = useStudioValue("creator-studio-geography-format", "All");
  const [period,setPeriod] = useStudioValue("creator-studio-geography-period", "28D");
  return <div className="geography">
    <div className="inner-toolbar"><button data-edit-control="true" onClick={() => {if (editMode) onToggleEdit(); back();}} aria-label="Back to audience"><ArrowLeft size={28}/></button>Geography<button data-edit-control="true" className="geography-edit" onClick={onToggleEdit}>{editMode ? "Save" : "Edit"}</button><Sparkle/></div>
    <div className="chip-row rail">
      <label>{period}<ChevronDown size={18}/><select aria-label="Date range" value={period} onChange={e => setPeriod(e.target.value)}>{["7D","28D","90D"].map(p => <option key={p}>{p}</option>)}</select></label>
      {["All","Videos","Shorts"].map(item => <button className={type === item ? "chosen" : ""} key={item} onClick={() => setType(item)}>{item}</button>)}
    </div>
    <footer key={period} data-text-group={period === "28D" ? "page" : "period-" + period}><small>{period === "28D" ? "Nov 15 – Dec 12, 2026" : "Last " + parseInt(period) + " days"}</small><small>Views</small></footer>
    {period === "28D" && type === "All" ? <Breakdown id="geography" geography rows={countries}/> : <EmptyReport/>}
  </div>;
}

function Trends({catalog}: {catalog: CatalogProps}) {
  const [query, setQuery] = useStudioValue("creator-studio-trends-search", "");
  const [saved, setSaved] = useStudioValue<string[]>("creator-studio-saved-topics-v1", []);
  const [savedOnly, setSavedOnly] = useStudioValue("creator-studio-trends-saved-only", false);
  const topics = ["gta v wala franklin","gta v spiderman","gta 6 trailer"].filter(item => (!savedOnly || saved.includes(item)) && item.includes(query.toLowerCase()));
  return <section className="trends">
    <div className="s-heading"><h2>Explore topics</h2><CircleHelp/><button onClick={() => setSavedOnly(!savedOnly)} aria-label="Saved topics"><Heart fill={savedOnly ? "currentColor" : "none"}/>{saved.length}</button></div>
    <label><Search/><input placeholder="Search" value={query} onChange={e => setQuery(e.target.value)}/></label>
    <div className="s-heading"><h2>Top searches</h2><ChevronRight/></div>
    <div className="rail">{topics.map(topic => <article key={topic} className="panel" data-text-group={"topic-" + topic}><h2>{topic}</h2><div><button aria-label={"Save " + topic} onClick={() => setSaved(saved.includes(topic) ? saved.filter(s => s !== topic) : [...saved,topic])}><Heart fill={saved.includes(topic) ? "currentColor" : "none"}/></button><EllipsisVertical/></div></article>)}
      {!topics.length && <p data-text-group="empty">No matching topics</p>}
    </div>
    <div className="s-heading"><h2>Recent videos</h2><ChevronRight/></div>
    <div className="rail">{["GTA V React to Grand Theft Auto VI | GTA 6 | Jason and Lucia | Gacha ...","Cal Ke Saath Jason Aur Lucia"].map((title,i) => <article key={title}><ImageUpload src={catalog.customImages["trend-" + i]} label={title + " thumbnail"} onChange={file => catalog.onImageChange("trend-" + i, file)} className="trend-image"/><h3>{title}</h3><small>{i ? "The Prolific Gamer" : "God of Reaction Videos · 40.6K views · 2 weeks ago"}</small></article>)}</div>
  </section>;
}

export function ChannelAnalytics(props: ReportProps) {
  const previousScroll = useRef(0);
  const [tab="Overview",format="Shorts"] = (props.section || "Overview").split("/");
  const change = (name:string,top=0) => {
    props.onSection(name);
    requestAnimationFrame(() => document.querySelector(".screen-scroll")?.scrollTo({top}));
  };
  const tabs = ["Overview","Content","Audience","Trends"];
  const swipe = useSwipeTabs(tabs,tab,change);
  if (tab === "Geography") return <Geography editMode={props.editMode} onToggleEdit={props.onToggleEdit} back={() => change("Audience",previousScroll.current)}/>;
  return <div {...swipe} className={"report report-" + tab}>
    <div className="report-header" data-no-edit="true">
      <nav aria-label="Channel analytics sections">{tabs.map(name => <button aria-current={tab === name ? "page" : undefined} key={name} onClick={() => change(name)}>{name}</button>)}</nav>
      {tab === "Content" && <div className="chip-row rail">{["All","Videos","Shorts","Posts","Playlists"].map(name => <button className={name === format ? "chosen" : ""} key={name} onClick={() => change("Content/" + name)}>{name}</button>)}</div>}
    </div>
    <div key={tab + "/" + format} className="reports">
      {tab === "Overview" ? <Overview catalog={props}/> : tab === "Content" ? <ByFormat catalog={props} format={format}/> : tab === "Trends" ? <Trends catalog={props}/> :
      <Audience catalog={props} onGeo={() => {previousScroll.current = document.querySelector(".screen-scroll")?.scrollTop || 0; change("Geography");}}/>}
    </div>
  </div>;
}
