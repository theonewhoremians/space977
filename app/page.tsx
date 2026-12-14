"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import type { ChangeEvent, FormEvent } from "react";
import { artwork, defaultPublishedVideos, otherVideos, type PublishedVideo } from "./catalog";
import { Sparkle, useCarousel, useSwipeTabs } from "./studio-controls";
import { StudioSectionPage } from "./studio";
import { Bell, Clock, Heart, Search, ChevronRight, ChevronUp } from "lucide-react";
import { activateLicense, canRefreshLicense, clearLicenseSession, getLicenseStatus, isDefinitiveLicenseFailure, licenseHasExpired, loadLicenseSession, refreshLicense } from "../lib/license";

const iconPath = (name: string) => `/ui-icons/${name}.svg`;
const textStorageKey = "creator-studio-saved-text-v3";
const cardImageStorageKey = "creator-studio-card-images-v1";
const topGapStorageKey = "creator-studio-phone-top-gap-v1";
const youtubeImportStorageKey = "creator-studio-youtube-import-v1";
const PHONE_TOP_GAP_PX = 32;

function percentageValue(text: string | null | undefined) {
  const value = Number.parseFloat((text || "").replace(/[^0-9.-]/g, ""));
  return Number.isFinite(value) ? Math.max(0, Math.min(100, value)) : 0;
}

function syncReachPercentageBars(root: Element) {
  root.querySelectorAll<HTMLElement>(".term-row").forEach((container) => {
    const percentage = percentageValue(container.querySelector("strong")?.textContent);
    const bar = container.querySelector<HTMLElement>(".source-progress i");
    if (bar) bar.style.width = `${percentage}%`;
  });

  const trafficSegments = root.querySelectorAll<HTMLElement>(".traffic-bar i");
  root.querySelectorAll<HTMLElement>(".traffic-list > div").forEach((row, index) => {
    const percentage = percentageValue(row.querySelector("strong")?.textContent);
    const segment = trafficSegments[index];
    if (segment) {
      segment.style.width = `${percentage}%`;
      segment.style.flex = "0 0 auto";
    }
  });

  const engagedSegments = root.querySelectorAll<HTMLElement>(".engaged-bar i");
  root.querySelectorAll<HTMLElement>(".engaged-values strong").forEach((value, index) => {
    const segment = engagedSegments[index];
    if (segment) {
      segment.style.width = `${percentageValue(value.textContent)}%`;
      segment.style.flex = "0 0 auto";
    }
  });

  root.querySelectorAll<HTMLElement>(".audience-row").forEach((row) => {
    const percentage = percentageValue(row.querySelector("strong")?.textContent);
    const bar = row.querySelector<HTMLElement>(".audience-progress i");
    if (bar) bar.style.width = `${percentage}%`;
  });

  const deviceSegments = root.querySelectorAll<HTMLElement>(".device-bar i");
  root.querySelectorAll<HTMLElement>(".device-list > div").forEach((row, index) => {
    const segment = deviceSegments[index];
    if (segment) {
      segment.style.width = `${percentageValue(row.querySelector("strong")?.textContent)}%`;
      segment.style.flex = "0 0 auto";
    }
  });
}

function SvgIcon({ name, size, className = "" }: { name: string; size: number; className?: string }) {
  return <img className={`svg-icon ${className}`} src={iconPath(name)} width={size} height={size} alt="" aria-hidden="true" contentEditable={false} draggable={false} data-no-edit="true" />;
}

function TopHeader({ onSearch, avatarSrc, editMode, topGapEnabled, importing, onToggleEdit, onToggleTopGap, onImportChannel }: { onSearch?: () => void; avatarSrc: string; editMode: boolean; topGapEnabled: boolean; importing: boolean; onToggleEdit: () => void; onToggleTopGap: () => void; onImportChannel: () => void }) {
  const logoTapCountRef = useRef(0);
  const logoTapTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  function handleLogoTap() {
    logoTapCountRef.current += 1;
    if (logoTapCountRef.current >= 2) {
      if (logoTapTimerRef.current) clearTimeout(logoTapTimerRef.current);
      logoTapCountRef.current = 0;
      logoTapTimerRef.current = null;
      onToggleEdit();
      return;
    }

    if (logoTapTimerRef.current) clearTimeout(logoTapTimerRef.current);
    logoTapTimerRef.current = setTimeout(() => {
      logoTapCountRef.current = 0;
      logoTapTimerRef.current = null;
    }, 700);
  }

  return (
    <header className="studio-header">
      <button className={`studio-brand${editMode ? " editing" : ""}`} type="button" onClick={handleLogoTap} aria-pressed={editMode} aria-label={editMode ? "Double tap to save text changes" : "Double tap to edit page text"} title={editMode ? "Double tap to save" : "Double tap to edit"}>
        <img src="/youtube-studio-logo-white.svg" alt="Studio" contentEditable={false} draggable={false} data-no-edit="true" />
      </button>
      <div className="header-actions">
        <button className={`safe-gap-toggle${topGapEnabled ? " active" : ""}`} type="button" aria-label={topGapEnabled ? "Remove phone top gap" : "Add phone top gap"} aria-pressed={topGapEnabled} title={topGapEnabled ? "Turn off phone top gap" : "Turn on phone top gap"} onClick={onToggleTopGap}><SvgIcon name="add-circle" size={25} /></button>
        {onSearch && <button type="button" aria-label="Search content" onClick={onSearch}><Search size={26}/></button>}
        <button className={importing ? "channel-importing" : ""} type="button" aria-label={importing ? "Importing YouTube channel" : "Import YouTube channel"} aria-busy={importing} disabled={importing} onClick={onImportChannel}><Bell size={25} strokeWidth={2.1}/></button>
        <Sparkle />
        <button className="header-avatar" aria-label="Account"><img src={avatarSrc} alt="Channel profile" contentEditable={false} draggable={false} data-no-edit="true" /></button>
      </div>
    </header>
  );
}

// The largest preview is 402 CSS pixels wide. Bound the decoded image size
// and storage cost for large camera uploads while keeping small files intact.
async function previewBlob(file: File): Promise<Blob> {
  if (file.size < 256 * 1024 || typeof createImageBitmap !== "function") return file;
  const image = await createImageBitmap(file);
  try {
    const ratio = Math.min(1, 1600 / Math.max(image.width, image.height));
    if (ratio === 1) return file;
    const canvas = document.createElement("canvas");
    canvas.width = Math.max(1, Math.round(image.width * ratio));
    canvas.height = Math.max(1, Math.round(image.height * ratio));
    const context = canvas.getContext("2d");
    if (!context) return file;
    context.drawImage(image, 0, 0, canvas.width, canvas.height);
    const resized = await new Promise<Blob | null>(resolve => canvas.toBlob(resolve, "image/webp", 0.93));
    return resized && resized.size < file.size ? resized : file;
  } finally {
    image.close();
  }
}

async function readPreview(event: ChangeEvent<HTMLInputElement>, onChange: (src: string) => void) {
  const input = event.currentTarget;
  const file = input.files?.[0];
  input.value = "";
  if (!file || !["image/png", "image/jpeg", "image/webp"].includes(file.type)) return;
  const reader = new FileReader();
  reader.onload = () => {
    if (typeof reader.result === "string") onChange(reader.result);
  };
  reader.readAsDataURL(await previewBlob(file).catch(() => file));
}


function ChannelProfile({ avatarSrc, channelName, subscriberCount, onAvatarChange }: { avatarSrc: string; channelName: string; subscriberCount: string; onAvatarChange: (preview: string) => void }) {
  const fileInputRef = useRef<HTMLInputElement>(null);

  return (
    <section className="channel-profile-accurate">
      <div className="avatar-uploader">
        <button className="large-avatar" type="button" aria-label="Change channel profile picture" onClick={() => fileInputRef.current?.click()}>
          <img src={avatarSrc} alt="Channel profile" contentEditable={false} draggable={false} data-no-edit="true" />
        </button>
        <input ref={fileInputRef} type="file" accept="image/png,image/jpeg,image/webp" onChange={event => readPreview(event, onAvatarChange)} hidden />
      </div>
      <div className="channel-copy"><h1>{channelName}</h1><strong>{subscriberCount}</strong><p>Total subscribers</p></div>
    </section>
  );
}

function AnalyticsHeader() {
  return <div className="analytics-heading"><h2>Channel analytics</h2><span>Last 28 days</span></div>;
}

function MetricCard({ label, value }: { label: string; value: string }) {
  return <article className="metric-card-accurate"><span>{label}</span><strong><span>{value}</span></strong></article>;
}

function EngagementStats({ views, likes, comments, expanded, onToggle }: { views: string; likes: string; comments: string; expanded: boolean; onToggle: () => void }) {
  return (
    <div className="engagement-stats" role="button" tabIndex={0} aria-label={expanded ? "Collapse content details" : "Expand content details"} aria-expanded={expanded} onClick={onToggle} onKeyDown={(event) => { if (event.key === "Enter" || event.key === " ") { event.preventDefault(); onToggle(); } }}>
      <span><SvgIcon name="views-studio" size={22} /><span>{views}</span></span>
      <span><Heart size={20}/><span>{likes}</span></span>
      <span><SvgIcon name="comments-studio" size={22} /><span>{comments}</span></span>
      <button className="content-toggle" type="button" aria-label={expanded ? "Collapse content details" : "Expand content details"} aria-expanded={expanded} onClick={(event) => { event.stopPropagation(); onToggle(); }}>
        <ChevronUp className={expanded ? "" : "collapsed-chevron"} size={22} strokeWidth={2.2} />
      </button>
    </div>
  );
}

type StatusIcon = "none" | "right" | "down" | "success";

function StatusIcon({ type }: { type: StatusIcon }) {
  if (type === "none") return null;
  if (type === "right") return <ChevronRight size={21} strokeWidth={2} />;
  return <SvgIcon name={type === "down" ? "down-circle" : "check-circle-green"} size={20} />;
}

function PerformanceRow({ label, value, status }: { label: string; value: string; status: StatusIcon }) {
  return <div className="performance-row"><span>{label}</span><div><b>{value}</b><StatusIcon type={status} /></div></div>;
}

type YouTubeImportPayload = {
  channel: { title: string; avatarUrl: string; subscriberCount: string };
  videos: Array<{ title: string; publishedAt: string; thumbnailUrl: string; views: string; likes: string; comments: string }>;
};

type VideoGraphData = {
  views: number[];
  viewsShadow: number[];
  subscribers: number[];
  subscribersShadow: number[];
  retention: number[];
  reachViews: number[];
  reachViewsShadow: number[];
  engagedViews: number[];
  engagedViewsShadow: number[];
  uniqueViewers: number[];
  uniqueViewersShadow: number[];
  watchTime: number[];
  watchTimeShadow: number[];
  averageDuration: number[];
  averageDurationShadow: number[];
  engagementRetention: number[];
};

const defaultVideoGraphs: VideoGraphData = {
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

function PublishedContentCard({ video, initiallyExpanded = false, imageSrc, onImageChange, onOpen }: { video: PublishedVideo; initiallyExpanded?: boolean; imageSrc?: string; onImageChange: (preview: string) => void; onOpen: () => void }) {
  const [expanded, setExpanded] = useState(initiallyExpanded);
  const imageInputRef = useRef<HTMLInputElement>(null);

  return (
    <article className={`latest-card-accurate ${expanded ? "expanded" : "collapsed"}`}>
      <div className="latest-video-row" role="button" tabIndex={0} aria-label={`Open details for ${video.title}`} onClick={onOpen} onKeyDown={(event) => { if (event.key === "Enter" || event.key === " ") onOpen(); }}>
        <div className="thumbnail-uploader">
          <button className={`reference-thumb thumb-${video.thumb}${imageSrc ? " has-upload" : " has-reference"}`} type="button" aria-label={`Change thumbnail for ${video.title}`} onClick={(event) => { event.stopPropagation(); imageInputRef.current?.click(); }}>
            {imageSrc ? <img className="uploaded-thumbnail" src={imageSrc} alt="Video thumbnail" /> : <img className={`reference-sheet reference-sheet-${video.thumb}`} src="/pixel-reference.jpeg" alt="Video thumbnail" />}
          </button>
          <input ref={imageInputRef} type="file" accept="image/png,image/jpeg,image/webp" onChange={event => readPreview(event, onImageChange)} hidden />
        </div>
        <div><h3>{video.title}</h3><p>{video.metadata}</p></div>
      </div>
      <EngagementStats views={video.views} likes={video.likes} comments={video.comments} expanded={expanded} onToggle={() => setExpanded((value) => !value)} />
      <div className="performance-list">
        <PerformanceRow label="Ranking by views" value={video.ranking} status="right" />
        <PerformanceRow label="Views" value={video.views} status={video.artwork ? "success" : "down"} />
        <PerformanceRow label="Average percentage viewed" value={video.average} status={video.average === "—" ? "none" : "down"} />
        <PerformanceRow label="Likes" value={video.average === "—" ? "—" : video.likes} status={video.average === "—" ? "none" : "success"} />
      </div>
      <section className="comments-section"><div><span>Comments</span><b>{video.comments}</b></div><p>No unresponded comments</p></section>
    </article>
  );
}

const navItems = [
  ["dashboard", "Dashboard"],
  ["content", "Content"],
  ["analytics", "Analytics"],
  ["community", "Community"],
  ["earn", "Earn"],
] as const;

type PageName = (typeof navItems)[number][1];

function BottomNavItem({ icon, label, active, onSelect }: { icon: string; label: PageName; active: boolean; onSelect: () => void }) {
  const iconSrc = active
    ? `/nav-icons/${icon}-active.svg`
    : icon === "analytics"
      ? "/nav-icons/analytics-inactive.svg"
      : `/nav-icons/${icon}.svg`;

  return (
    <button className={`bottom-nav-item${active ? " active" : ""}`} aria-label={label} aria-current={active ? "page" : undefined} onClick={onSelect}>
      <img src={iconSrc} alt="" aria-hidden="true" contentEditable={false} draggable={false} data-no-edit="true" />
      <span>{label}</span>
    </button>
  );
}

function BottomNavigation({ active, onSelect }: { active: PageName; onSelect: (page: PageName) => void }) {
  return <nav className="bottom-navigation" aria-label="Studio navigation">{navItems.map(([icon, label]) => <BottomNavItem key={label} icon={icon} label={label} active={active === label} onSelect={() => onSelect(label)} />)}</nav>;
}

function DashboardPage({ avatarSrc, channelName, subscriberCount, videos, onAvatarChange, cardImages, onCardImageChange, onOpenVideo }: { avatarSrc: string; channelName: string; subscriberCount: string; videos: PublishedVideo[]; onAvatarChange: (preview: string) => void; cardImages: string[]; onCardImageChange: (index: number, preview: string) => void; onOpenVideo: (index: number) => void }) {
  return (
    <>
      <ChannelProfile avatarSrc={avatarSrc} channelName={channelName} subscriberCount={subscriberCount} onAvatarChange={onAvatarChange} />
      <AnalyticsHeader />
      <section className="metrics-grid"><MetricCard label="Views" value="240.8K" /><MetricCard label="Watch time (hours)" value="671" /></section>
      <h2 className="latest-title">Latest published content</h2>
      <section className="published-content-list">{videos.map((video, index) => <PublishedContentCard initiallyExpanded={index === 0} key={`${video.title}-${index}`} video={video} imageSrc={cardImages[index]} onImageChange={src => onCardImageChange(index, src)} onOpen={() => onOpenVideo(index)} />)}</section>
    </>
  );
}

function VideoDetailPage({ video, imageSrc, editMode, onBack, onToggleEdit, onOpenAnalytics, onComments, onImageChange }: { onComments: () => void; video: PublishedVideo; imageSrc?: string; editMode: boolean; onBack: () => void; onToggleEdit: () => void; onOpenAnalytics: () => void; onImageChange: (preview: string) => void }) {
  const imageInputRef = useRef<HTMLInputElement>(null);

  return (
    <section className={`video-detail-page${editMode ? " page-editing" : ""}`}>
      <header className="detail-toolbar">
        <button type="button" aria-label="Back to dashboard" onClick={onBack}><SvgIcon name="detail-back" size={30} /></button>
        <div>
          <Sparkle />
          <button className={editMode ? "detail-editing" : ""} type="button" aria-label={editMode ? "Save changes" : "Edit video details"} aria-pressed={editMode} onClick={onToggleEdit}><SvgIcon name="detail-edit" size={29} /></button>
          <button type="button" aria-label="Share video"><SvgIcon name="detail-share" size={31} /></button>
          <button type="button" aria-label="View on YouTube"><SvgIcon name="detail-video" size={30} /></button>
        </div>
      </header>

      <button className={video.artwork?.startsWith("short") ? "detail-preview portrait" : "detail-preview"}  type="button" aria-label="Change detail thumbnail" onClick={() => imageInputRef.current?.click()}>
        {imageSrc ? <img className="detail-uploaded-image" src={imageSrc === artwork("short1") ? artwork("detail") : imageSrc} alt="Video thumbnail" /> : <img className="detail-reference-image" src="/video-detail-reference.jpeg" alt="Video thumbnail" />}
        <span className="detail-duration">{video.duration || "0:30"}</span>
      </button>
      <input ref={imageInputRef} type="file" accept="image/png,image/jpeg,image/webp" onChange={event => readPreview(event, onImageChange)} hidden />

      <div className="detail-copy">
        <h1>{video.artwork === "short1" ? video.title.replace("1 😭", "1\n😭") : video.title}</h1>
        <p>December 14, 2026 · Published</p>
      </div>

      <section className="detail-card detail-info-card">
        <div className="detail-info-row"><span>Visibility</span><strong><SvgIcon name="detail-public" size={22} /><span>Public</span></strong></div>
        <div className="detail-info-row"><span>Notices</span><strong><span>—</span></strong></div>
      </section>

      <div className="detail-card detail-performance-card" role="button" tabIndex={editMode ? -1 : 0} aria-label="Open video performance analytics" onClick={() => { if (!editMode) onOpenAnalytics(); }} onKeyDown={(event) => { if (!editMode && (event.key === "Enter" || event.key === " ")) { event.preventDefault(); onOpenAnalytics(); } }}>
        <h2>Video performance</h2>
        <p>{video.metadata}</p>
        <div className="detail-performance-rows">
          <PerformanceRow label="Ranking by views" value={video.ranking} status="right" />
          <PerformanceRow label="Views" value={video.artwork === "short1" ? "399" : video.views} status={video.artwork ? "success" : "down"} />
          {video.average === "—" ? <>
            <PerformanceRow label="Average percentage viewed" value="—" status="none"/>
            <PerformanceRow label="Likes" value="—" status="none"/>
          </> : <>
            <PerformanceRow label="Average percentage viewed" value={video.average} status="down" />
            <PerformanceRow label="Likes" value={video.likes} status="success" />
          </>}
        </div>
      </div>

      <section className="detail-card detail-comments-card">
        <div className="detail-comments-heading"><h2>Comments</h2><button type="button" onClick={onComments}><span>View all</span></button></div>
        <div className="detail-empty-comments"><span>No unresponded comments</span></div>
      </section>
    </section>
  );
}

function EditableLineChart({ data, shadowData, max, color, editMode, fill = false, onChange, onShadowChange }: { data: number[]; shadowData?: number[]; max: number; color: string; editMode: boolean; fill?: boolean; onChange: (next: number[]) => void; onShadowChange?: (next: number[]) => void }) {
  // A drag only redraws this SVG. Commit the final series to the page once.
  type Drag = { pointer: number; rect: DOMRect; shadow: boolean; values: number[] };
  const drag = useRef<Drag | null>(null);
  const [draft, setDraft] = useState<Pick<Drag,"shadow" | "values"> | null>(null);
  const width = 300;
  const height = 132;
  const pointY = (value: number) => height - (Math.min(max, Math.max(0, value)) / max) * height;
  const seriesPoints = (series: number[]) => series.map((value, index) => [index * width / Math.max(1, series.length - 1), pointY(value)].join(",")).join(" ");
  const line = draft && !draft.shadow ? draft.values : data;
  const editableShadow = fill ? (draft?.shadow ? draft.values : shadowData || line) : undefined;
  const shadowPoints = editableShadow ? seriesPoints(editableShadow) : "";
  const lowerEdge = max === 570
    ? seriesPoints([0,38,102,135,152,171,190,204,210,220,220]).split(" ").reverse().join(" ")
    : width + "," + height;

  function reshapeChart(event: React.PointerEvent<SVGSVGElement>) {
    const active = drag.current;
    if (!editMode || !active || event.pointerId !== active.pointer) return;
    const { rect, values } = active;
    const x = Math.min(1, Math.max(0, (event.clientX - rect.left) / rect.width));
    const y = Math.min(1, Math.max(0, (event.clientY - rect.top) / rect.height));
    const index = Math.round(x * (values.length - 1));
    const value = Math.round((1 - y) * max);
    if (values[index] === value) return;
    active.values = values.slice();
    active.values[index] = value;
    setDraft({ shadow: active.shadow, values: active.values });
  }

  function startReshaping(event: React.PointerEvent<SVGSVGElement>) {
    if (!editMode || drag.current) return;
    event.preventDefault();
    const rect = event.currentTarget.getBoundingClientRect();
    const x = Math.min(1, Math.max(0, (event.clientX - rect.left) / rect.width));
    const y = height * (event.clientY - rect.top) / rect.height;
    const distance = (series: number[]) => Math.abs(y - pointY(series[Math.round(x * (series.length - 1))]));
    const shadow = editableShadow && onShadowChange && distance(editableShadow) < distance(data) ? editableShadow : null;
    drag.current = { pointer: event.pointerId, rect, shadow: !!shadow, values: shadow ?? data };
    event.currentTarget.setPointerCapture(event.pointerId);
    reshapeChart(event);
  }

  function stopReshaping(event: React.PointerEvent<SVGSVGElement>) {
    const active = drag.current;
    if (!active || active.pointer !== event.pointerId) return;
    drag.current = null;
    setDraft(null);
    if (active.shadow && onShadowChange) {
      if (active.values !== shadowData) onShadowChange(active.values);
    } else if (active.values !== data) onChange(active.values);
  }


  return (
    <svg className={`editable-line-chart${editMode ? " chart-editing" : ""}`} viewBox={`0 0 ${width} ${height}`} preserveAspectRatio="none" onPointerDown={startReshaping} onPointerMove={reshapeChart} onLostPointerCapture={stopReshaping} onPointerUp={stopReshaping} onPointerCancel={stopReshaping} aria-label={editMode ? "Editable graph. Drag colored points for the line and gray points for the shadow." : "Analytics graph"}>
      {[0, 44, 88, 132].map((y) => <line key={y} x1="0" y1={y} x2={width} y2={y} stroke="#555" strokeWidth="1" />)}
      {fill && <polygon points={`0,${height} ${shadowPoints} ${lowerEdge}`} fill="rgba(120,120,120,.42)" />}
      <polyline points={seriesPoints(line)} fill="none" stroke={color} strokeWidth="2.5" strokeLinejoin="round" strokeLinecap="round" />
      {editMode && editableShadow && onShadowChange && editableShadow.map((value, index) => (
        <circle className="shadow-graph-point" key={`shadow-${index}`} cx={(index / Math.max(1, editableShadow.length - 1)) * width} cy={pointY(value)} r="5.5" fill="#777" stroke="#f1f1f1" strokeWidth="1.5" />
      ))}
      {editMode && line.map((value, index) => (
        <circle className="line-graph-point" key={index} cx={(index / Math.max(1, line.length - 1)) * width} cy={pointY(value)} r="5.5" fill={color} stroke="#f1f1f1" strokeWidth="1.5" />
      ))}
    </svg>
  );
}

function EngagementMetricCard({ label, value, note, yLabels, xStart, xEnd, data, shadowData, max, color = "#eb3b98", editMode, onChange, onShadowChange }: { label: string; value: string; note?: string; yLabels: string[]; xStart: string; xEnd: string; data: number[]; shadowData: number[]; max: number; color?: string; editMode: boolean; onChange: (data: number[]) => void; onShadowChange: (data: number[]) => void }) {
  return (
    <article className="engagement-metric-card">
      <span>{label}</span><strong><span>{value}</span>{note ? <SvgIcon name="check-circle-green" size={20}/> : label === "Unique viewers" && <Clock size={19} color="#aaa"/>}</strong>{note && <p>{note}</p>}
      <div className="chart-shell engagement-chart-shell">
        <div className="chart-y-labels">{yLabels.map((item) => <span key={item}>{item}</span>)}</div>
        <EditableLineChart data={data} shadowData={shadowData} max={max} color={color} fill editMode={editMode} onChange={onChange} onShadowChange={onShadowChange} />
        <div className="chart-x-labels"><span>{xStart}</span><span>{xEnd}</span></div>
      </div>
    </article>
  );
}

function AudiencePercentageCard({ title, subtitle, rows }: { title: string; subtitle: string; rows: Array<[string, string]> }) {
  return (
    <article className="audience-card audience-percentage-card">
      <h2>{title}</h2><p>{subtitle}</p>
      <div className="audience-rows">{rows.map(([label, value]) => <div className="audience-row" key={label}><div><span>{label}</span><strong>{value}</strong></div><div className="audience-progress"><i style={{ width: value }} /></div></div>)}</div>
    </article>
  );
}

function RetentionNotice() {
  return <article className="analytics-large-card retention-notice">
    <h2>Audience Retention</h2><p>Average view duration · Lifetime</p>
    <div><Clock size={26}/><span>No audience retention data available for this video yet. Processing can take up to two days.</span></div>
  </article>;
}

const videoTabs = ["Overview","Reach","Engagement","Audience"] as const;
type VideoAnalyticsTab = typeof videoTabs[number];

function VideoAnalyticsPage({ video, imageSrc, graphData, analyticsTab, editMode, onBack, onToggleEdit, onAnalyticsTabChange, onGraphChange }: { video: PublishedVideo; imageSrc?: string; graphData: VideoGraphData; analyticsTab: VideoAnalyticsTab; editMode: boolean; onBack: () => void; onToggleEdit: () => void; onAnalyticsTabChange: (tab: VideoAnalyticsTab) => void; onGraphChange: (key: keyof VideoGraphData, data: number[]) => void }) {
  const currentShort = video.artwork === "short1";
  const views = currentShort ? "402" : video.views;
  const titleTapCountRef = useRef(0);
  const titleTapTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const { track, current, sync, select } = useCarousel(analyticsTab);

  function handleTitleTap() {
    titleTapCountRef.current += 1;
    if (titleTapCountRef.current >= 2) {
      if (titleTapTimerRef.current) clearTimeout(titleTapTimerRef.current);
      titleTapCountRef.current = 0;
      titleTapTimerRef.current = null;
      onToggleEdit();
      return;
    }
    if (titleTapTimerRef.current) clearTimeout(titleTapTimerRef.current);
    titleTapTimerRef.current = setTimeout(() => {
      titleTapCountRef.current = 0;
      titleTapTimerRef.current = null;
    }, 700);
  }

  function selectAnalyticsTab(tab: VideoAnalyticsTab) {
    if (editMode) return;
    onAnalyticsTabChange(tab);
    document.querySelector(".screen-scroll")?.scrollTo({ top: 0 });
  }

  const swipe = useSwipeTabs(videoTabs,analyticsTab,selectAnalyticsTab);
  return (
    <section {...swipe} className="video-analytics-page">
      <header className="video-analytics-header">
        <button type="button" aria-label="Back to pencil page" onClick={onBack}><SvgIcon name="detail-back" size={30} /></button>
        <img src={imageSrc || "/video-detail-reference.jpeg"} alt="Video thumbnail" />
        <button className={editMode ? "analytics-title editing" : "analytics-title"} type="button" onClick={handleTitleTap} aria-label={editMode ? "Double tap to save analytics" : "Double tap to edit analytics"} aria-pressed={editMode}><span>{video.title}</span></button><Sparkle />
      </header>

      <nav className="analytics-tabs" aria-label="Video analytics sections">
        {videoTabs.map((tab) => <button key={tab} className={analyticsTab === tab ? "active" : ""} type="button" aria-current={analyticsTab === tab ? "page" : undefined} onClick={() => selectAnalyticsTab(tab)}><span>{tab}</span></button>)}
      </nav>

      {analyticsTab === "Overview" ? <>
        <h1 className="analytics-summary">{currentShort ? "Nice! This Short got 402 views. That’s similar to the 220–560 you usually get." : "This video has gotten " + views + " views since it was published"}</h1>

        <div ref={track} className="analytics-carousel" aria-label="Analytics cards" onScroll={sync}>
          <article className="overview-chart-card">
            <span>Views</span><strong><span>{views}</span><SvgIcon name="check-circle-green" size={20} /></strong><p>About the same as usual</p>
            <div className="chart-shell views-chart-shell">
              <div className="chart-y-labels"><span>570</span><span>380</span><span>190</span><span>0</span></div>
              <EditableLineChart data={graphData.views} shadowData={graphData.viewsShadow || defaultVideoGraphs.viewsShadow} max={570} color="#00a9c7" fill editMode={editMode} onChange={(data) => onGraphChange("views", data)} onShadowChange={(data) => onGraphChange("viewsShadow", data)} />
              <div className="chart-x-labels"><span>0</span><span>51 minutes</span></div>
            </div>
          </article>
          <article className="overview-chart-card">
            <span>Subscribers</span><strong>0</strong>
            <div className="chart-shell subscriber-chart-shell">
              <div className="chart-y-labels"><span>3</span><span>2</span><span>1</span><span>0</span></div>
              <EditableLineChart data={graphData.subscribers} max={3} color="#00a9c7" editMode={editMode} onChange={(data) => onGraphChange("subscribers", data)} />
              <div className="chart-x-labels"><span>0</span><span>51 minutes</span></div>
            </div>
          </article>
        </div>
        <div className="carousel-dots" aria-label="Choose analytics graph">
          <button className={current === 0 ? "active" : ""} type="button" aria-label="Show Views graph" aria-current={current === 0 ? "true" : undefined} onClick={() => select(0)} />
          <button className={current === 1 ? "active" : ""} type="button" aria-label="Show Subscribers graph" aria-current={current === 1 ? "true" : undefined} onClick={() => select(1)} />
        </div>

        {currentShort ? <RetentionNotice/> : <article className="analytics-large-card retention-card">
          <div className="retention-heading"><h2>Audience Retention</h2><strong>0:19 (65.0%)</strong></div><p>Average view duration · Lifetime</p>
          <div className="chart-shell retention-chart-shell">
            <div className="chart-y-labels"><span>100%</span><span>66%</span><span>33%</span><span>0%</span></div>
            <EditableLineChart data={graphData.retention} max={140} color="#d24b90" editMode={editMode} onChange={(data) => onGraphChange("retention", data)} />
            <div className="chart-x-labels"><span>0:00</span><span>0:30</span></div>
          </div>
        </article>}

        <article className="analytics-large-card realtime-card">
          <h2>Realtime</h2><strong>{views}</strong><p>Views · 48 hours</p><div className="recent-bars"><i/><i/></div>
        </article>
      </> : analyticsTab === "Reach" ? (
        <section className="reach-page-content">
          <article className="reach-card reach-views-card">
            <span>Views</span><strong><span>{views}</span><SvgIcon name="check-circle-green" size={21} /></strong><p>About the same as usual</p>
            <div className="chart-shell reach-chart-shell">
              <div className="chart-y-labels"><span>570</span><span>380</span><span>190</span><span>0</span></div>
              <EditableLineChart data={graphData.reachViews || defaultVideoGraphs.reachViews} shadowData={graphData.reachViewsShadow || defaultVideoGraphs.reachViewsShadow} max={570} color="#6254db" fill editMode={editMode} onChange={(data) => onGraphChange("reachViews", data)} onShadowChange={(data) => onGraphChange("reachViewsShadow", data)} />
              <div className="chart-x-labels"><span>0</span><span>51 minutes</span></div>
            </div>
          </article>

          <article className="reach-card traffic-card">
            <h2>How viewers find this video</h2><p>Views · Since published</p>
            <div className="traffic-bar" aria-label="Traffic source distribution"><i /><i /><i /><i /><i /></div>
            <div className="traffic-list">
              {[["Shorts feed","93.8%"],["Other YouTube features","3.5%"],["YouTube search","2.5%"],["Channel pages","0.2%"],["Other","0.0%"]].map(([name, percent]) => <div key={name}><i/><span>{name}</span><strong>{percent}</strong></div>)}
            </div>
          </article>

          <article className="reach-card playlists-card">
            <h2>External sites or apps</h2><p>Views · Since published</p><div><SvgIcon name="detail-info" size={25}/><span>Not enough traffic data to show this report</span></div>
          </article>

          <article className="reach-card search-terms-card">
            <h2>YouTube search terms</h2><p>Views · Since published</p>
            {[["hot girls", "10.0%"], ["vespa modified", "10.0%"]].map(([term, value]) => <div className="term-row" key={term}><div><span>{term}</span><strong>{value}</strong></div><div className="source-progress"><i style={{ width: value }} /></div></div>)}
          </article>

          <article className="reach-card playlists-card">
            <h2>Content suggesting this Short</h2><p>Views · Since published</p><div><SvgIcon name="detail-info" size={25}/><span>Not enough traffic data to show this report</span></div>
          </article>

          <article className="reach-card playlists-card">
            <h2>Playlists featuring this Short</h2><p>Views · Since published</p><div><SvgIcon name="detail-info" size={25} /><span>Not enough traffic data to show this report</span></div>
          </article>
        </section>
      ) : analyticsTab === "Engagement" ? (
        <section className="engagement-page-content">
          <div ref={track} className="engagement-carousel" aria-label="Engagement metric graphs" onScroll={sync}>
            <EngagementMetricCard label="Engaged views" value="171" yLabels={["180", "120", "60", "0"]} xStart="0" xEnd="52 minutes" data={graphData.engagedViews || defaultVideoGraphs.engagedViews} shadowData={graphData.engagedViewsShadow || defaultVideoGraphs.engagedViewsShadow} max={180} editMode={editMode} onChange={(data) => onGraphChange("engagedViews", data)} onShadowChange={(data) => onGraphChange("engagedViewsShadow", data)} />
            <EngagementMetricCard label="Unique viewers" value="0" yLabels={["3", "2", "1", "0"]} xStart="Dec 12" xEnd="Dec 13" data={graphData.uniqueViewers || defaultVideoGraphs.uniqueViewers} shadowData={graphData.uniqueViewersShadow || defaultVideoGraphs.uniqueViewersShadow} max={3} editMode={editMode} onChange={(data) => onGraphChange("uniqueViewers", data)} onShadowChange={(data) => onGraphChange("uniqueViewersShadow", data)} />
            <EngagementMetricCard label="Watch time (hours)" value="1.3" note="About the same as usual" yLabels={["2.0", "1.3", "0.6", "0.0"]} xStart="0" xEnd="52 minutes" data={graphData.watchTime || defaultVideoGraphs.watchTime} shadowData={graphData.watchTimeShadow || defaultVideoGraphs.watchTimeShadow} max={2} editMode={editMode} onChange={(data) => onGraphChange("watchTime", data)} onShadowChange={(data) => onGraphChange("watchTimeShadow", data)} />
            <EngagementMetricCard label="Average view duration" value="0:19" note="About the same as usual" yLabels={["0:21", "0:14", "0:07", "0:00"]} xStart="0" xEnd="52 minutes" data={graphData.averageDuration || defaultVideoGraphs.averageDuration} shadowData={graphData.averageDurationShadow || defaultVideoGraphs.averageDurationShadow} max={21} editMode={editMode} onChange={(data) => onGraphChange("averageDuration", data)} onShadowChange={(data) => onGraphChange("averageDurationShadow", data)} />
          </div>
          <div className="engagement-dots" aria-label="Choose engagement graph">{[0, 1, 2, 3].map((index) => <button key={index} className={current === index ? "active" : ""} type="button" aria-label={`Show engagement graph ${index + 1}`} aria-current={current === index ? "true" : undefined} onClick={() => select(index)} />)}</div>

          <article className="engagement-card hype-card">
            <h2>Hype</h2><p>First 7 days</p><div><section><strong>0</strong><span>Hype points</span></section><section><strong>0</strong><span>Hypes</span></section></div>
          </article>

          <article className="engagement-card viewers-engaged-card">
            <h2>How viewers engaged</h2><p>Since published</p><div className="engaged-bar"><i /><i /></div>
            <div className="engaged-values"><section><strong>51.0%</strong><span>Stayed to watch</span></section><section><strong>49.0%</strong><span>Swiped away</span></section></div>
          </article>

          {currentShort ? <RetentionNotice/> : <article className="analytics-large-card engagement-retention-card">
            <div className="retention-heading"><h2>Audience Retention</h2><strong>0:11 (40.8%)</strong></div><p>Average view duration · Lifetime</p>
            <div className="chart-shell retention-chart-shell">
              <div className="chart-y-labels"><span>100%</span><span>66%</span><span>33%</span><span>0%</span></div>
              <EditableLineChart data={graphData.engagementRetention || defaultVideoGraphs.engagementRetention} max={120} color="#d24b90" editMode={editMode} onChange={(data) => onGraphChange("engagementRetention", data)} />
              <div className="chart-x-labels"><span>0:00</span><span>0:28</span></div>
            </div>
          </article>}
        </section>
      ) : (
        <section className="audience-page-content">
          <div ref={track} className="engagement-carousel" aria-label="Audience metric graphs" onScroll={sync}>
            <EngagementMetricCard label="Unique viewers" value="0" yLabels={["3", "2", "1", "0"]} xStart="Dec 12" xEnd="Dec 13" data={graphData.uniqueViewers || defaultVideoGraphs.uniqueViewers} shadowData={graphData.uniqueViewersShadow || defaultVideoGraphs.uniqueViewersShadow} max={3} color="#932bc5" editMode={editMode} onChange={(data) => onGraphChange("uniqueViewers", data)} onShadowChange={(data) => onGraphChange("uniqueViewersShadow", data)} />
            <EngagementMetricCard label="Subscribers" value="0" yLabels={["3", "2", "1", "0"]} xStart="0" xEnd="52 minutes" data={graphData.subscribers || defaultVideoGraphs.subscribers} shadowData={graphData.subscribersShadow || defaultVideoGraphs.subscribersShadow} max={3} color="#932bc5" editMode={editMode} onChange={(data) => onGraphChange("subscribers", data)} onShadowChange={(data) => onGraphChange("subscribersShadow", data)} />
          </div>
          <div className="engagement-dots" aria-label="Choose audience graph">{[0, 1].map((index) => <button key={index} className={current === index ? "active" : ""} type="button" aria-label={`Show audience graph ${index + 1}`} aria-current={current === index ? "true" : undefined} onClick={() => select(index)} />)}</div>

          <article className="audience-card audience-report-card">
            <h2>Audience by watch behavior</h2><p>Unique viewers · Since published</p><div><SvgIcon name="detail-info" size={25} /><span>Not enough data to show this report</span></div>
          </article>
          <article className="audience-card viewers-also-card"><h2>Viewers also watch</h2><p>Last 90 days</p><span>Not enough data to show this report</span></article>

          <article className="audience-card device-card">
            <h2>Device type</h2><p>Watch time (hours) · Since published</p><div className="device-bar"><i /><i /><i /><i /></div>
            <div className="device-list"><div><i /><span>Mobile</span><strong>77.8%</strong></div><div><i /><span>Tablet</span><strong>12.6%</strong></div><div><i /><span>Computer</span><strong>4.9%</strong></div><div><i /><span>TV</span><strong>4.5%</strong></div></div>
          </article>

          {["Age","Gender","Top geographies","Top subtitle/CC languages"].map(title => <article className="audience-card audience-report-card" key={title}>
            <h2>{title}</h2><p>{title === "Age" || title === "Gender" ? "Since published · Views" : "Views · Since published"}</p>
            <div><SvgIcon name="detail-info" size={25}/><span>Nothing to show for these dates</span></div>
          </article>)}
          <AudiencePercentageCard title="Watch time from subscribers" subtitle="Watch time (hours) · Since published" rows={[["Not subscribed","100.0%"]]} />
        </section>
      )}
    </section>
  );
}

const LICENSE_RECHECK_MS = 30_000;

export default function Home() {
  const [licenseState, setLicenseState] = useState<"checking" | "locked" | "unlocked">("checking");
  const [accessCode, setAccessCode] = useState("");
  const [accessMessage, setAccessMessage] = useState("");
  const [accessBusy, setAccessBusy] = useState(false);
  const [activePage, setActivePage] = useState<PageName>("Dashboard");
  const [section, setSection] = useState("");
  const [selectedVideoIndex, setSelectedVideoIndex] = useState<number | null>(null);
  const [videoAnalyticsOpen, setVideoAnalyticsOpen] = useState(false);
  const [videoAnalyticsTab, setVideoAnalyticsTab] = useState<VideoAnalyticsTab>("Overview");
  const [avatar, setAvatar] = useState({ src: artwork("avatar") });
  const [cardImages, setCardImages] = useState<(string | null)[]>([]);
  const [channelName, setChannelName] = useState("Decoy Playz");
  const [subscriberCount, setSubscriberCount] = useState("69");
  const [publishedVideos, setPublishedVideos] = useState<PublishedVideo[]>(defaultPublishedVideos);
  const [importDialogOpen, setImportDialogOpen] = useState(false);
  const [importQuery, setImportQuery] = useState("");
  const [importingChannel, setImportingChannel] = useState(false);
  const [importError, setImportError] = useState("");
  const [editMode, setEditMode] = useState(false);
  const [topGapEnabled, setTopGapEnabled] = useState(false);
  const [savedText, setSavedText] = useState<Partial<Record<string, string[]>>>({});
  const [videoGraphs, setVideoGraphs] = useState<Record<number, VideoGraphData>>({});
  const canvasRef = useRef<HTMLElement>(null);
  const parentScroll = useRef(0);
  const videos = useMemo(() => [...publishedVideos, ...defaultPublishedVideos.slice(publishedVideos.length), ...otherVideos], [publishedVideos]);
  const images = useMemo(() => videos.map((video, i) => cardImages[i] || (video.artwork ? artwork(video.artwork) : "")), [cardImages, videos]);
  const editContextKey = selectedVideoIndex === null ? [activePage, section || (activePage === "Analytics" ? "Overview" : "")].filter(Boolean).join("-") : videoAnalyticsOpen ? `VideoAnalytics-${selectedVideoIndex}-${videoAnalyticsTab}` : `VideoDetail-${selectedVideoIndex}`;

  useEffect(() => {
    let cancelled = false;
    let checkInFlight = false;

    const unlock = () => { if (!cancelled) setLicenseState("unlocked"); };
    const lock = () => {
      if (cancelled) return;
      clearLicenseSession();
      setLicenseState("locked");
    };

    const validateLicense = async () => {
      if (cancelled || checkInFlight) return;
      checkInFlight = true;
      try {
        const session = loadLicenseSession();
        if (!session) {
          lock();
          return;
        }

        if (licenseHasExpired(session)) {
          lock();
          return;
        }

        // Reuse the saved device login immediately; server checks can finish in the background.
        unlock();
        try {
          if (new Date(session.expiresAt) <= new Date()) {
            await refreshLicense(session);
          } else {
            await getLicenseStatus(session.token);
          }
        } catch (error) {
          if (canRefreshLicense(error)) {
            try {
              await refreshLicense(session);
              unlock();
            } catch (refreshError) {
              if (isDefinitiveLicenseFailure(refreshError)) lock();
              else unlock();
            }
          } else if (isDefinitiveLicenseFailure(error)) {
            lock();
          } else {
            // Keep a locally valid activation during temporary network or relay failures.
            unlock();
          }
        }
      } catch {
        lock();
      } finally {
        checkInFlight = false;
      }
    };

    const recheckWhenVisible = () => {
      if (document.visibilityState === "visible") void validateLicense();
    };

    void validateLicense();
    const intervalId = window.setInterval(() => void validateLicense(), LICENSE_RECHECK_MS);
    window.addEventListener("focus", recheckWhenVisible);
    document.addEventListener("visibilitychange", recheckWhenVisible);

    return () => {
      cancelled = true;
      window.clearInterval(intervalId);
      window.removeEventListener("focus", recheckWhenVisible);
      document.removeEventListener("visibilitychange", recheckWhenVisible);
    };
  }, []);

  function editableElements() {
    const root = canvasRef.current?.querySelector(".page-content");
    if (!root) return [] as HTMLElement[];
    const selector = "h1,h2,h3,p,span,strong,b,small";
    return Array.from(root.querySelectorAll<HTMLElement>(selector)).filter((element) =>
      !element.querySelector(selector) && !element.matches("[data-no-edit]") && !element.closest("[data-no-edit='true']"),
    );
  }

  useEffect(() => {
    const syncScale = () => {
      const reservedTopSpace = topGapEnabled ? PHONE_TOP_GAP_PX : 0;
      const scale = Math.min(1, window.innerWidth / 436);
      const height = (window.innerHeight - reservedTopSpace) / scale;
      document.documentElement.style.setProperty("--canvas-height", Math.min(window.innerWidth <= 500 ? height : 912, height) + "px");
      document.documentElement.style.setProperty("--app-scale", String(scale));
    };
    syncScale();
    window.addEventListener("resize", syncScale);
    return () => window.removeEventListener("resize", syncScale);
  }, [topGapEnabled]);

  useEffect(() => {
    const restore = () => {
      try {
        const stored = window.localStorage.getItem(textStorageKey);
        if (stored) setSavedText(JSON.parse(stored));
        const storedGraphs = window.localStorage.getItem("creator-studio-video-graphs-v1");
        if (storedGraphs) setVideoGraphs(JSON.parse(storedGraphs));
        const storedCardImages = window.localStorage.getItem(cardImageStorageKey);
        if (storedCardImages) {
          const sources = JSON.parse(storedCardImages) as Array<string | null>;
          setCardImages(sources);
        }
        const storedImport = window.localStorage.getItem(youtubeImportStorageKey);
        if (storedImport) {
          const imported = JSON.parse(storedImport) as { channelName: string; subscriberCount: string; avatarSrc: string; videos: PublishedVideo[]; thumbnails: string[] };
          setChannelName(imported.channelName);
          setSubscriberCount(imported.subscriberCount);
          setAvatar({ src: imported.avatarSrc });
          setPublishedVideos(imported.videos);
          if (!storedCardImages) setCardImages(imported.thumbnails);
        }
        setTopGapEnabled(window.localStorage.getItem(topGapStorageKey) === "true");
      } catch {
        // Keep editing available even when browser storage is disabled.
      }
    };
    const frame = window.requestAnimationFrame(restore);
    return () => window.cancelAnimationFrame(frame);
  }, []);

  function toggleTopGap() {
    setTopGapEnabled((current) => {
      const next = !current;
      try { window.localStorage.setItem(topGapStorageKey, String(next)); } catch { /* Keep the setting for this session. */ }
      return next;
    });
  }

  useEffect(() => {
    if (licenseState !== "unlocked") return;
    const values = savedText[editContextKey];
    // Fresh pages already have the correct text and are non-editable by default.
    if (!editMode && !values) {
      const root = canvasRef.current?.querySelector(".video-analytics-page");
      if (root) syncReachPercentageBars(root);
      return;
    }
    const frame = window.requestAnimationFrame(() => {
      const elements = editableElements();
      // Saved text is positional. Only restore it when the stored layout still
      // matches the current page so newly added sections cannot inherit labels
      // from an older layout.
      if (values?.length === elements.length) {
        values.forEach((value, index) => {
          if (elements[index].innerHTML !== value) elements[index].innerHTML = value;
        });
      }
      elements.forEach((element) => {
        element.contentEditable = editMode ? "true" : "false";
        element.spellcheck = editMode;
      });
      const root = canvasRef.current?.querySelector(".page-content");
      if (root && !editMode && videoAnalyticsOpen) syncReachPercentageBars(root);
    });
    return () => window.cancelAnimationFrame(frame);
  }, [licenseState, editContextKey, editMode, savedText, videoAnalyticsOpen]);

  useEffect(() => {
    if (Object.keys(videoGraphs).length === 0) return;
    const saveTimer = window.setTimeout(() => {
      try { window.localStorage.setItem("creator-studio-video-graphs-v1", JSON.stringify(videoGraphs)); } catch { /* Keep graph changes for this session. */ }
    }, 160);
    return () => window.clearTimeout(saveTimer);
  }, [videoGraphs]);

  function toggleTextEditing() {
    if (!editMode) {
      setEditMode(true);
      return;
    }

    const nextSaved = { ...savedText, [editContextKey]: editableElements().map((element) => element.innerHTML) };
    setSavedText(nextSaved);
    setEditMode(false);
    try {
      window.localStorage.setItem(textStorageKey, JSON.stringify(nextSaved));
    } catch {
      // The current page still retains saved text for this session.
    }
  }

  function selectPage(page: PageName) {
    if (editMode) return;
    setSelectedVideoIndex(null);
    setVideoAnalyticsOpen(false);
    setSection("");
    setActivePage(page);
    document.querySelector(".screen-scroll")?.scrollTo({ top: 0 });
  }

  function openVideo(index: number) {
    if (editMode) return;
    parentScroll.current = document.querySelector(".screen-scroll")?.scrollTop || 0;
    setSelectedVideoIndex(index);
    setVideoAnalyticsOpen(false);
    setVideoAnalyticsTab("Overview");
    document.querySelector(".screen-scroll")?.scrollTo({ top: 0 });
  }

  function closeVideo() {
    if (editMode) toggleTextEditing();
    setSelectedVideoIndex(null);
    setVideoAnalyticsOpen(false);
    requestAnimationFrame(() => document.querySelector(".screen-scroll")?.scrollTo({top:parentScroll.current}));
  }

  function openVideoAnalytics() {
    if (editMode || selectedVideoIndex === null) return;
    setVideoAnalyticsOpen(true);
    setVideoAnalyticsTab("Overview");
    document.querySelector(".screen-scroll")?.scrollTo({ top: 0 });
  }

  function closeVideoAnalytics() {
    if (editMode) toggleTextEditing();
    setVideoAnalyticsOpen(false);
    document.querySelector(".screen-scroll")?.scrollTo({ top: 0 });
  }

  function updateGraph(videoIndex: number, key: keyof VideoGraphData, data: number[]) {
    setVideoGraphs((current) => {
      const next = { ...current, [videoIndex]: { ...(current[videoIndex] || defaultVideoGraphs), [key]: data } };
      return next;
    });
  }

  function updateCardImage(videoIndex: number, src: string) {
    const next = [...cardImages];
    next[videoIndex] = src;
    setCardImages(next);
    try { window.localStorage.setItem(cardImageStorageKey, JSON.stringify(next)); } catch { /* Keep uploaded images for this session. */ }
  }

  async function importYouTubeChannel(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (importingChannel || !importQuery.trim()) return;
    setImportingChannel(true);
    setImportError("");
    try {
      const response = await fetch("/api/youtube-import", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ channel: importQuery.trim() }),
      });
      const payload = await response.json() as YouTubeImportPayload & { error?: string };
      if (!response.ok) throw new Error(payload.error || "Could not import this YouTube channel.");
      if (!payload.videos?.length) throw new Error("This channel has no public uploads to import.");

      const relativeTime = new Intl.RelativeTimeFormat("en", { numeric: "auto" });
      const videos = payload.videos.slice(0, 3).map((video, index): PublishedVideo => ({
        title: video.title,
        metadata: `Published ${relativeTime.format(-Math.max(0, Math.floor((Date.now() - new Date(video.publishedAt).getTime()) / 86_400_000)), "day")}`,
        views: video.views,
        likes: video.likes,
        comments: video.comments,
        ranking: "—",
        average: "—",
        thumb: index + 1,
      }));
      const thumbnails = payload.videos.slice(0, 3).map((video) => video.thumbnailUrl);
      setChannelName(payload.channel.title);
      setSubscriberCount(payload.channel.subscriberCount);
      if (payload.channel.avatarUrl) setAvatar({ src: payload.channel.avatarUrl });
      setPublishedVideos(videos);
      setCardImages(thumbnails);
      try {
        window.localStorage.setItem(cardImageStorageKey, JSON.stringify(thumbnails));
        window.localStorage.setItem(youtubeImportStorageKey, JSON.stringify({ channelName: payload.channel.title, subscriberCount: payload.channel.subscriberCount, avatarSrc: payload.channel.avatarUrl, videos, thumbnails }));
      } catch { /* Keep the imported channel for this session. */ }
      setImportDialogOpen(false);
    } catch (error) {
      setImportError(error instanceof Error ? error.message : "Could not import this YouTube channel.");
    } finally {
      setImportingChannel(false);
    }
  }

  function updateAccessCode(value: string) {
    const raw = value.toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 12);
    setAccessCode(raw.match(/.{1,4}/g)?.join("-") ?? raw);
  }

  async function submitAccessCode(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (accessBusy) return;
    setAccessBusy(true);
    setAccessMessage("");
    try {
      await activateLicense(accessCode);
      setLicenseState("unlocked");
    } catch (error) {
      setAccessMessage(error instanceof Error ? error.message : "Activation failed.");
    } finally {
      setAccessBusy(false);
    }
  }

  if (licenseState !== "unlocked") {
    return (
      <main className="access-gate">
        <section className="access-card" aria-live="polite">
          <img src="/youtube-studio-logo-white.svg" alt="Studio" />
          <p className="access-eyebrow">Youtube Insight</p>
          <h1>Enter Access Code</h1>
          {licenseState === "checking" ? <p className="access-checking">Checking your access…</p> : (
            <form onSubmit={submitAccessCode}>
              <label htmlFor="youtube-insight-access-code">Access Code</label>
              <input id="youtube-insight-access-code" value={accessCode} onChange={(event) => updateAccessCode(event.target.value)} placeholder="A8KD-4F9Q-LX7P" maxLength={14} autoComplete="off" autoCapitalize="characters" spellCheck={false} required />
              {accessMessage && <p className="access-error" role="alert">{accessMessage}</p>}
              <button type="submit" disabled={accessBusy || accessCode.length !== 14}>{accessBusy ? "Activating…" : "Activate"}</button>
            </form>
          )}
        </section>
      </main>
    );
  }

  return (
    <main className={`reference-canvas${editMode ? " text-edit-mode" : ""}${topGapEnabled ? " phone-top-gap" : ""}`} ref={canvasRef}>
      {importDialogOpen && (
        <div className="youtube-import-backdrop">
          <form className="youtube-import-dialog" aria-label="Import YouTube channel" onSubmit={importYouTubeChannel}>
            <h2>Import YouTube channel</h2>
            <p>Enter a public channel URL, @handle, or channel ID. No API key is required.</p>
            <input value={importQuery} onChange={(event) => setImportQuery(event.target.value)} placeholder="@channel or YouTube URL" autoCapitalize="none" autoCorrect="off" spellCheck={false} />
            {importError && <p className="youtube-import-error" role="alert">{importError}</p>}
            <div><button type="button" disabled={importingChannel} onClick={() => setImportDialogOpen(false)}>Cancel</button><button type="submit" disabled={importingChannel || !importQuery.trim()}>{importingChannel ? "Importing…" : "Import latest 3"}</button></div>
          </form>
        </div>
      )}
      <div className="screen-scroll">
        {selectedVideoIndex === null && !section.startsWith("Geography") && <TopHeader avatarSrc={avatar.src} onSearch={activePage === "Content" ? () => {if (!editMode) setSection("Search");} : undefined} editMode={editMode} topGapEnabled={topGapEnabled} importing={importingChannel} onToggleEdit={toggleTextEditing} onToggleTopGap={toggleTopGap} onImportChannel={() => { setImportError(""); setImportDialogOpen(true); }} />}
        <div className="page-content" onClickCapture={event => {
          if (editMode && selectedVideoIndex === null) event.stopPropagation();
        }}>
          {selectedVideoIndex !== null ? (
            videoAnalyticsOpen ? (
              <VideoAnalyticsPage key={videoAnalyticsTab} video={videos[selectedVideoIndex]} imageSrc={images[selectedVideoIndex]} graphData={videoGraphs[selectedVideoIndex] || defaultVideoGraphs} analyticsTab={videoAnalyticsTab} editMode={editMode} onBack={closeVideoAnalytics} onToggleEdit={toggleTextEditing} onAnalyticsTabChange={setVideoAnalyticsTab} onGraphChange={(key, data) => updateGraph(selectedVideoIndex, key, data)} />
            ) : (
              <VideoDetailPage video={videos[selectedVideoIndex]} imageSrc={images[selectedVideoIndex]} editMode={editMode} onBack={closeVideo} onToggleEdit={toggleTextEditing} onOpenAnalytics={openVideoAnalytics} onComments={() => {if (!editMode) {selectPage("Community");setSection("Comments");}}} onImageChange={src => updateCardImage(selectedVideoIndex, src)} />
            )
          ) : activePage === "Dashboard" ? (
            <DashboardPage avatarSrc={avatar.src} channelName={channelName} subscriberCount={subscriberCount} videos={publishedVideos} onAvatarChange={src => setAvatar({ src })} cardImages={images} onCardImageChange={updateCardImage} onOpenVideo={openVideo} />
          ) : <StudioSectionPage key={activePage} page={activePage} section={section} onSection={value => {if (!editMode) setSection(value);}} videos={videos} images={images} openVideo={openVideo} avatar={avatar.src} subscribers={subscriberCount} />}
        </div>
      </div>
      <BottomNavigation active={activePage} onSelect={selectPage} />
    </main>
  );
}
