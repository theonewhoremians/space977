import { useState, type ReactNode } from "react";
import { ArrowLeft, ChartColumn, ChevronDown, ChevronRight, Copyright, EllipsisVertical, Heart, Info, LockKeyhole, Megaphone, MessageSquareText, MessagesSquare, PictureInPicture, ShoppingBag, SlidersHorizontal, ThumbsDown, ThumbsUp, X } from "lucide-react";
import { videoId, type CatalogProps } from "./catalog";
import { ImageUpload } from "./image-upload";
import { Carousel } from "./studio-controls";
import { ChannelAnalytics } from "./channel-analytics";
import { useStudioValue } from "./studio-storage";

type SectionProps = CatalogProps & { section: string; onSection: (section: string) => void };
type StudioProps = SectionProps & { page: string; avatar: string; subscribers: string };

function Heading({title, onMore}: {title:string; onMore?: () => void}) {
  return <div className="s-heading"><h2>{title}</h2>{onMore && <button className="outline-pill" onClick={onMore}>View all</button>}</div>;
}

function Sheet({title, close, children}: {title: string; close: () => void; children: ReactNode}) {
  return <div className="sheet-backdrop" data-no-edit="true">
    <button aria-label="Dismiss" onClick={close}/>
    <section role="dialog" aria-label={title}><div className="s-heading"><h2>{title}</h2><button aria-label="Close" onClick={close}><X/></button></div>{children}</section>
  </div>;
}

const filters: Record<string, string[]> = {
  Type: ["Videos", "Shorts", "Playlists"], Visibility: ["Public", "Private", "Unlisted"],
  Views: ["Under 1K", "1K or more"], Restrictions: ["None", "Copyright", "Age restriction"],
};
function Content({videos, images, openVideo, section, onSection, customImages, onImageChange}: SectionProps) {
  const [filter, setFilter] = useState("");
  const [limits, setLimits] = useStudioValue<Record<string,string>>("creator-studio-content-filters", {});
  const [query, setQuery] = useStudioValue("creator-studio-content-search", "");
  const [menu, setMenu] = useState<number>();
  const groups = ["Videos","Shorts","Playlists"];
  const playlists = ["GTA 6 shorts","GTA 6"];
  const expanded = groups.includes(section);
  const search = section === "Search";
  const shelves = groups.map((title, group) => {
    if ((expanded && section !== title) || (limits.Type && limits.Type !== title)) return null;
    const indices = group === 2 ? [0,1] : videos.map((_,i) => i).filter(i => (i >= 12) === (group === 0));
    const items = indices.map(i => {
      const video = videos[i];
      const name = group === 2 ? playlists[i] : video.title;
      const views = group === 2 ? "0" : video.views;
      const owner = group === 2 ? undefined : videoId(video);
      const large = /[KMB]/i.test(views) || Number(views.replaceAll(",","")) >= 1000;
      if (limits.Views && (limits.Views === "Under 1K") === large) return null;
      if (limits.Visibility && limits.Visibility !== "Public" || limits.Restrictions && limits.Restrictions !== "None") return null;
      if (search && !name.toLowerCase().includes(query.toLowerCase())) return null;
      const open = () => onSection(groups[1-i]);
      return <article className="media-item" key={owner ?? i} data-video-id={owner} data-text-group={`media-${group}-${owner ?? i}`}>
        <ImageUpload src={group === 2 ? customImages["playlist-" + i] : images[i]} label={name + (group === 2 ? " cover image" : " thumbnail")} onChange={file => onImageChange(group === 2 ? "playlist-" + i : "video-" + owner, file)} className="media-art"/>
        <button className="media-item-open" onClick={() => group === 2 ? open() : openVideo(i)} aria-label={name}>
          <h3 data-video-field={owner && "title"}>{name}</h3>
          <div className="media-stats"><ChartColumn size={20}/><span data-video-field={owner && "views"}>{views}</span>{group !== 2 && <>{group === 1 ? <Heart size={20}/> : <ThumbsUp size={18}/>}<span data-video-field="likes">{video.likes}</span></>}</div>
        </button>
        <button className="more" aria-label={"Options for " + name} onClick={() => group === 2 ? open() : setMenu(i)}><EllipsisVertical size={18} strokeWidth={3}/></button>
      </article>;
    }).filter(Boolean);
    return items.length ? <section className={"shelf shelf-" + group} key={title} data-text-group={"shelf-" + group}>
      <Heading title={title} onMore={expanded ? undefined : () => onSection(title)}/>
      <div className={expanded ? "media-grid" : "rail"}>{items}</div>
    </section> : null;
  });
  return <>
    {expanded || search ? <div className="inner-toolbar" data-no-edit="true"><button aria-label="Back to content" onClick={() => onSection("")}><ArrowLeft/></button>{search ? <input value={query} onChange={e => setQuery(e.target.value)} placeholder="Search your content"/> : section}</div> :
    <div className="filter-row rail" data-no-edit="true"><button aria-label="Filters" onClick={() => setFilter("Filters")}><SlidersHorizontal/></button>{Object.keys(filters).map(name => <button key={name} className={limits[name] ? "chosen" : ""} onClick={() => setFilter(name)}>{limits[name] || name}<ChevronDown size={20}/></button>)}</div>}
    {shelves.some(Boolean) ? shelves : <p className="empty" data-text-group="empty">No matching content</p>}
    {!expanded && !search && <section className="toolkit"><Heading title="Creator toolkit"/><div><Megaphone/> Promotions</div></section>}
    {filter && <Sheet title={filter} close={() => setFilter("")}>{filter === "Filters" ?
      <>{Object.keys(filters).map(name => <button key={name} onClick={() => setFilter(name)}>{name}<ChevronRight/></button>)}<button onClick={() => {setLimits({}); setFilter("");}}>Clear all</button></> :
      ["All", ...filters[filter]].map(value => <button key={value} onClick={() => {setLimits({...limits,[filter]: value === "All" ? "" : value}); setFilter("");}}>{value}</button>)}</Sheet>}
    {menu !== undefined && <Sheet title={videos[menu].title} close={() => setMenu(undefined)}><button onClick={() => openVideo(menu)}>Video details<ChevronRight/></button></Sheet>}
  </>;
}

function Comment({user, picture, age, body, count, replies = 0, avatar, customImages, onImageChange, own = false, hints = false}: {
  user:string; picture:string; age:number; body:string; count:number; replies?:number; avatar:string; customImages:Record<string,string>; onImageChange:(key:string,file:File)=>void; own?:boolean; hints?:boolean;
}) {
  const key = "creator-studio-comment-v1/" + picture;
  const [likes, setLikes] = useStudioValue(key + "/likes", 1);
  const [heart, setHeart] = useStudioValue(key + "/heart", true);
  const [respond, setRespond] = useState(false);
  const [draft, setDraft] = useStudioValue(key + "/draft", "");
  const [sent, setSent] = useStudioValue<string[]>(key + "/replies", []);
  return <div className="comment" data-text-group={"comment-" + picture}>
    <ImageUpload src={customImages[picture]} label={user + " profile image"} onChange={file => onImageChange(picture, file)} className="comment-image"/>
    <div><div className="byline"><span className={own ? "own" : ""}>{user}</span> · {age} hours ago<EllipsisVertical size={18}/></div>
      <p>{body}</p>
      <div className="reactions">
        <button aria-label="Like" aria-pressed={likes === 1} onClick={() => setLikes(likes === 1 ? 0 : 1)}><ThumbsUp size={17} fill={likes === 1 ? "currentColor" : "none"}/>{count - 1 + Number(likes === 1)}</button>
        <button aria-label="Dislike" aria-pressed={likes === -1} onClick={() => setLikes(likes === -1 ? 0 : -1)}><ThumbsDown size={17} fill={likes === -1 ? "currentColor" : "none"}/></button>
        <button aria-label="Reply" onClick={() => setRespond(!respond)}><MessageSquareText size={18}/></button>
        {heart ? <span className="creator-heart"><ImageUpload src={avatar} label="channel profile picture" onChange={file => onImageChange("avatar", file)} className="creator-heart-avatar"/><button aria-label="Remove creator heart" onClick={() => setHeart(false)}><Heart size={12} fill="#f03"/></button></span> : <button aria-label="Add creator heart" onClick={() => setHeart(true)}><Heart size={17}/></button>}
      </div>
      {hints && <div className="suggestions rail" data-no-edit="true">{["Skill issue lol 😂","The struggle is real though 😂"].map(s => <button key={s} onClick={() => {setRespond(true);setDraft(s);}}>{s}</button>)}</div>}
      {replies > 0 && <button className="replies" onClick={() => setRespond(!respond)}>{replies} {replies === 1 ? "reply" : "replies"}</button>}
      {sent.map((message,i) => <p key={i} data-text-group={`reply-${picture}-${i}`}>{message}</p>)}
      {respond && <form data-no-edit="true" onSubmit={e => {e.preventDefault();if(draft.trim()) setSent([...sent,draft]);setDraft("");setRespond(false);}}><input placeholder="Add a reply..." value={draft} onChange={e => setDraft(e.target.value)}/><button>Reply</button></form>}
    </div>
  </div>;
}

function Community({videos, images, openVideo, avatar, section, onSection, customImages, onImageChange}: StudioProps) {
  return <>
    {!section && <section className="metrics-grid">{[["Comments","54"],["Monthly audience","107.5K"]].map(([label,value]) => <article key={label} className="metric-card-accurate"><span>{label} <small>28D</small></span><strong>{value}</strong></article>)}</section>}
    {section && <button className="inner-toolbar" onClick={() => onSection("")}><ArrowLeft/>Community</button>}
    {section !== "Viewer posts" && <><Heading title="Comments" onMore={section ? undefined : () => onSection("Comments")}/>
      <section className="panel comments-panel">
        <div className="empty">No unresponded comments</div>
        <div className="comment-video" data-video-id={videoId(videos[1])}><button className="comment-video-title" onClick={() => openVideo(1)}><h3 data-video-field="title">{videos[1].title}</h3></button><ImageUpload src={images[1]} label={videos[1].title + " thumbnail"} onChange={file => onImageChange("video-" + videoId(videos[1]), file)} className="comment-video-image"/></div>
        <Comment user="@ankurpatel7074" picture="comment-ankur" age={10} body="Still got killed 10 time" count={4} avatar={avatar} customImages={customImages} onImageChange={onImageChange} hints/>
        <Comment user="@Decoymyth" picture="avatar" age={17} body="Jason or Lucia ??" count={5} avatar={avatar} customImages={customImages} onImageChange={onImageChange} own replies={2}/>
        <div className="comment-video"><button className="comment-video-title" onClick={() => openVideo(8)}><h3>Why Google Maps 😭😭 | pt 2 | #gta6 #gtavi #shorts #shortsfeed #ytshorts</h3></button><ImageUpload src={images[8]} label="Why Google Maps thumbnail" onChange={file => onImageChange("video-8", file)} className="comment-video-image"/></div>
        <Comment user="@dariod2876" picture="comment-dario" age={12} body="Well, it shows you the closest legal route. If you drive like shit and go over the sidewalk, it redirects you to another legal path." count={1} avatar={avatar} customImages={customImages} onImageChange={onImageChange} replies={1}/>
      </section></>}
    {section !== "Comments" && <><Heading title="Viewer posts" onMore={section ? undefined : () => onSection("Viewer posts")}/><section className="panel"><div className="empty">No published posts yet</div></section></>}
    {!section && <><Heading title="Moderation"/><section className="panel moderation"><div><SlidersHorizontal/>Content controls</div><div><Info/>Learn about comment settings</div></section></>}
  </>;
}


const benefits = [
  ["members", "Memberships", "Create a fan club of members paying monthly for access to exclusive perks"],
  ["supers", "Supers", "Engage with fans who show support through one-time, interactive purchases"],
  ["shop", "Shopping", "Connect your store to showcase your products on YouTube"],
];
const ads = [
  ["watch", "Watch Page Ads", "Earn from ads and YouTube Premium on the Watch Page"],
  ["feed", "Shorts Feed Ads", "Earn from ads and YouTube Premium in the Shorts Feed"],
];

function Goal({amount, label, target, period}: {amount:string; label:string; target:string; period?:number}) {
  const numeric = (s:string) => parseFloat(s.replaceAll(",","")) * (s.endsWith("M") ? 1e6 : s.endsWith("K") ? 1e3 : 1);
  return <div className="goal">
    <div><i style={{width: Math.min(100, numeric(amount) / numeric(target) * 100) + "%"}}/></div>
    <strong>{amount} {label}</strong><b>{target}</b>{period && <p>last {period} days</p>}
  </div>;
}

function Milestone({future = false, subscribers, customImages, onImageChange}: {future?:boolean; subscribers:string; customImages:Record<string,string>; onImageChange:(key:string,file:File)=>void}) {
  return <section className="milestone">
    <small><span>{future ? "Future" : "Next"} milestone</span> <LockKeyhole size={27}/></small>
    <h2>{future ? "Continue to grow" : "Start your earning journey"}</h2>
    <p>{future ? "Unlock even more ways to earn — including the option to show ads on videos" : "Earn income while connecting with your fans and gain access to support forums and creator tools"}</p>
    <Carousel label="Earning options" className="benefits">
      {(future ? ads : benefits).map(([id,name,copy]) => <article key={id}>
        {id === "shop" ? <ShoppingBag size={100} color="#fb9bcc"/> : <ImageUpload src={customImages["earn-" + id]} label={name + " image"} onChange={file => onImageChange("earn-" + id, file)} className="benefit-image"/>}
        <h2>{name}</h2><p>{copy}</p>
      </article>)}
    </Carousel>
    <h2>Eligibility</h2>
    <div className="eligibility"><Info size={22}/><strong>Showing data as of: Dec 9, 2026</strong><a href="https://support.google.com/youtube/answer/72851" target="_blank" rel="noreferrer">Learn more</a></div>
    <Goal amount={subscribers} label="subscribers" target={future ? "1,000" : "500"}/>
    {!future && <Goal amount="3" label="video uploads" target="3" period={90}/>}
    <div className="either">and one of the following</div>
    <Goal amount="19" label="qualified watch hours" target={future ? "4,000" : "3,000"} period={365}/>
    <Goal amount="92K" label="qualified Shorts views" target={future ? "10M" : "3M"} period={90}/>
  </section>;
}

function Earn({subscribers, customImages, onImageChange}: {subscribers:string; customImages:Record<string,string>; onImageChange:(key:string,file:File)=>void}) {
  return <>
    <h1>Become a YouTube Partner</h1>
    <Milestone subscribers={subscribers} customImages={customImages} onImageChange={onImageChange}/>
    <section className="next-steps">
      <p>Some benefits may have additional eligibility criteria</p><h2>Next steps</h2>
      <a href="https://support.google.com/youtube/answer/72851" target="_blank" rel="noreferrer">Learn more about applying</a>
      <button disabled>Apply now</button><p>We’ll let you know when you’re eligible</p>
    </section>
    <Milestone future subscribers={subscribers} customImages={customImages} onImageChange={onImageChange}/>
    <h2>Creator resources &amp; tools</h2>
    {[[MessagesSquare,"YouTube Creator Support","3545535"],[Copyright,"Copyright Match Tool","7648743"],[PictureInPicture,"Video end screens","6388789"]].map(([Icon,title,id]) => typeof Icon !== "string" && <a className="resource" key={String(id)} href={"https://support.google.com/youtube/answer/" + id} target="_blank" rel="noreferrer"><Icon size={26}/>{String(title)}<ChevronRight/></a>)}
  </>;
}

export function StudioSectionPage(props: StudioProps) {
  return <section className={"studio-page " + props.page.toLowerCase()}>
    {props.page === "Content" ? <Content {...props}/> : props.page === "Analytics" ? <ChannelAnalytics {...props}/> : props.page === "Community" ? <Community {...props}/> : <Earn subscribers={props.subscribers} customImages={props.customImages} onImageChange={props.onImageChange}/>}
  </section>;
}
