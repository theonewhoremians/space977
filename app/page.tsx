"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import type { FormEvent } from "react";
import { defaultPublishedVideos, otherVideos, videoId, type PublishedVideo } from "./catalog";
import { useVideoCatalog } from "./video-fields";
import { VideoAnalyticsPage, type VideoAnalyticsTab } from "./video-analytics";
import { ImageUpload } from "./image-upload";
import { useStudioImages } from "./studio-images";
import { useStudioStorage, useStudioValue } from "./studio-storage";
import { useTextEdits } from "./text-edits";
import { PercentageProvider } from "./percentage";
import { Sparkle } from "./studio-controls";
import { StudioSectionPage } from "./studio";
import { Bell, Heart, Search, ChevronRight, ChevronUp } from "lucide-react";
import { activateLicense, canRefreshLicense, clearLicenseSession, getLicenseStatus, isDefinitiveLicenseFailure, licenseHasExpired, loadLicenseSession, refreshLicense } from "../lib/license";

const iconPath = (name: string) => `/ui-icons/${name}.svg`;
const channelGraphStorageKey = "creator-studio-channel-graphs-v1";
const percentageStorageKey = "creator-studio-percentages-v1";
const topGapStorageKey = "creator-studio-phone-top-gap-v1";
const youtubeImportStorageKey = "creator-studio-youtube-import-v1";
const PHONE_TOP_GAP_PX = 32;
const EARN_HOLD_MS = 1_000;
const sampleCatalog = [...defaultPublishedVideos, ...otherVideos];

function SvgIcon({ name, size, className = "" }: { name: string; size: number; className?: string }) {
  return <img className={`svg-icon ${className}`} src={iconPath(name)} width={size} height={size} alt="" aria-hidden="true" contentEditable={false} draggable={false} data-no-edit="true" />;
}

function TopHeader({ onSearch, avatarSrc, editMode, topGapEnabled, importing, onToggleEdit, onToggleTopGap, onImportChannel, onAvatarChange }: { onSearch?: () => void; avatarSrc: string; editMode: boolean; topGapEnabled: boolean; importing: boolean; onToggleEdit: () => void; onToggleTopGap: () => void; onImportChannel: () => void; onAvatarChange: (file: File) => void }) {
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
      <button className={`studio-brand${editMode ? " editing" : ""}`} type="button" onClick={handleLogoTap} aria-pressed={editMode} aria-label={editMode ? "Double tap to save edits" : "Double tap to edit text and graphs"} title={editMode ? "Double tap to save" : "Double tap to edit"}>
        <img src="/youtube-studio-logo-white.svg" alt="Studio" contentEditable={false} draggable={false} data-no-edit="true" />
      </button>
      <div className="header-actions">
        <button className={`safe-gap-toggle${topGapEnabled ? " active" : ""}`} type="button" aria-label={topGapEnabled ? "Remove phone top gap" : "Add phone top gap"} aria-pressed={topGapEnabled} title={topGapEnabled ? "Turn off phone top gap" : "Turn on phone top gap"} onClick={onToggleTopGap}><SvgIcon name="add-circle" size={25} /></button>
        {onSearch && <button type="button" aria-label="Search content" onClick={onSearch}><Search size={26}/></button>}
        <button className={importing ? "channel-importing" : ""} type="button" aria-label={importing ? "Importing YouTube channel" : "Import YouTube channel"} aria-busy={importing} disabled={importing} onClick={onImportChannel}><Bell size={25} strokeWidth={2.1}/></button>
        <Sparkle />
        <ImageUpload src={avatarSrc} label="channel profile picture" onChange={onAvatarChange} className="header-avatar" />
      </div>
    </header>
  );
}

function ChannelProfile({ avatarSrc, channelName, subscriberCount, onAvatarChange }: { avatarSrc: string; channelName: string; subscriberCount: string; onAvatarChange: (file: File) => void }) {
  return (
    <section className="channel-profile-accurate">
      <div className="avatar-uploader">
        <ImageUpload src={avatarSrc} label="channel profile picture" onChange={onAvatarChange} className="large-avatar" />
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
    <div className="engagement-stats" role="button" tabIndex={0} aria-label={expanded ? "Collapse content details" : "Expand content details"} aria-expanded={expanded} onClick={onToggle} onKeyDown={(event) => { if (event.target === event.currentTarget && (event.key === "Enter" || event.key === " ")) { event.preventDefault(); onToggle(); } }}>
      <span><SvgIcon name="views-studio" size={22} /><span data-video-field="views">{views}</span></span>
      <span><Heart size={20}/><span data-video-field="likes">{likes}</span></span>
      <span><SvgIcon name="comments-studio" size={22} /><span data-video-field="comments">{comments}</span></span>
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

const performanceFields = {
  "Ranking by views": "ranking", "Views": "views", "Average percentage viewed": "average", "Likes": "likes",
} as const;

function PerformanceRow({ label, value, status }: { label: keyof typeof performanceFields; value: string; status: StatusIcon }) {
  return <div className="performance-row"><span data-video-field={performanceFields[label] + "Label"}>{label}</span><div><b data-video-field={performanceFields[label]}>{value}</b><StatusIcon type={status} /></div></div>;
}

type YouTubeImportPayload = {
  channel: { title: string; avatarUrl: string; subscriberCount: string };
  videos: Array<{ videoId?: string; title: string; publishedAt: string; thumbnailUrl: string; views: string; likes: string; comments: string }>;
};

function PublishedContentCard({ video, initiallyExpanded = false, imageSrc, onImageChange, onOpen }: { video: PublishedVideo; initiallyExpanded?: boolean; imageSrc?: string; onImageChange: (file: File) => void; onOpen: () => void }) {
  const [expanded, setExpanded] = useStudioValue("creator-studio-expanded-video/" + (video.id ?? video.thumb), initiallyExpanded);

  return (
    <article className={`latest-card-accurate ${expanded ? "expanded" : "collapsed"}`} data-video-id={videoId(video)} data-text-group={"video-" + (video.id ?? video.thumb)}>
      <div className="latest-video-row" role="button" tabIndex={0} aria-label={`Open details for ${video.title}`} onClick={onOpen} onKeyDown={(event) => { if (event.key === "Enter" || event.key === " ") onOpen(); }}>
        <div className="thumbnail-uploader">
          <ImageUpload src={imageSrc} label={`${video.title} thumbnail`} onChange={onImageChange} className={`video-thumbnail thumb-${video.thumb}`} imageClassName="uploaded-thumbnail" />
        </div>
        <div><h3 data-video-field="title">{video.title}</h3><p data-video-field="metadata">{video.metadata}</p></div>
      </div>
      <EngagementStats views={video.views} likes={video.likes} comments={video.comments} expanded={expanded} onToggle={() => setExpanded((value) => !value)} />
      <div className="performance-list">
        <PerformanceRow label="Ranking by views" value={video.ranking} status="right" />
        <PerformanceRow label="Views" value={video.views} status={video.isSample ? "success" : "down"} />
        <PerformanceRow label="Average percentage viewed" value={video.average} status={video.average === "—" ? "none" : "down"} />
        <PerformanceRow label="Likes" value={video.likes} status={video.average === "—" ? "none" : "success"} />
      </div>
      <section className="comments-section"><div><span data-video-field="commentsLabel">Comments</span><b data-video-field="comments">{video.comments}</b></div><p data-video-field="commentStatus">No unresponded comments</p></section>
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

function BottomNavItem({ icon, label, active, onSelect, onHold }: { icon: string; label: PageName; active: boolean; onSelect: () => void; onHold?: () => void }) {
  const press = useRef<{ pointerId: number; timer: number } | null>(null);
  const suppressClick = useRef(false);
  const canHold = Boolean(onHold);
  const iconSrc = active
    ? `/nav-icons/${icon}-active.svg`
    : icon === "analytics"
      ? "/nav-icons/analytics-inactive.svg"
      : `/nav-icons/${icon}.svg`;

  function endPress(cancelled = false) {
    if (!press.current) return;
    if (cancelled) suppressClick.current = true;
    window.clearTimeout(press.current.timer);
    press.current = null;
  }

  useEffect(() => {
    if (!canHold) return;
    const cancelPress = () => endPress(true);
    window.addEventListener("blur", cancelPress);
    document.addEventListener("visibilitychange", cancelPress);
    return () => {
      window.removeEventListener("blur", cancelPress);
      document.removeEventListener("visibilitychange", cancelPress);
      endPress();
    };
  }, [canHold]);

  return (
    <button
      className={`bottom-nav-item${active ? " active" : ""}${canHold ? " has-hold" : ""}`}
      aria-label={label}
      aria-current={active ? "page" : undefined}
      aria-describedby={canHold ? "earn-hold-description" : undefined}
      onContextMenu={canHold ? event => event.preventDefault() : undefined}
      onPointerDown={event => {
        if (!onHold || !event.isPrimary || event.button !== 0 || press.current) return;
        suppressClick.current = false;
        event.currentTarget.setPointerCapture(event.pointerId);
        const timer = window.setTimeout(() => {
          press.current = null;
          suppressClick.current = true;
          onHold();
        }, EARN_HOLD_MS);
        press.current = { pointerId: event.pointerId, timer };
      }}
      onPointerMove={event => {
        if (press.current?.pointerId !== event.pointerId) return;
        const rect = event.currentTarget.getBoundingClientRect();
        if (event.clientX < rect.left || event.clientX > rect.right || event.clientY < rect.top || event.clientY > rect.bottom) endPress(true);
      }}
      onPointerUp={event => { if (press.current?.pointerId === event.pointerId) endPress(); }}
      onPointerCancel={event => { if (press.current?.pointerId === event.pointerId) endPress(true); }}
      onLostPointerCapture={event => { if (press.current?.pointerId === event.pointerId) endPress(true); }}
      onClick={event => {
        // A held pointer can still produce a click on release. Keyboard clicks have detail 0.
        if (suppressClick.current && event.detail !== 0) return;
        onSelect();
      }}
    >
      <img src={iconSrc} alt="" aria-hidden="true" contentEditable={false} draggable={false} data-no-edit="true" />
      <span>{label}</span>
      {canHold && <span id="earn-hold-description" hidden>Hold for one second to toggle the top gap</span>}
    </button>
  );
}

function BottomNavigation({ active, onSelect, onToggleTopGap }: { active: PageName; onSelect: (page: PageName) => void; onToggleTopGap: () => void }) {
  return <nav className="bottom-navigation" aria-label="Studio navigation">
    {navItems.map(([icon, label]) => <BottomNavItem key={label} icon={icon} label={label} active={active === label} onSelect={() => onSelect(label)} onHold={label === "Earn" ? onToggleTopGap : undefined} />)}
  </nav>;
}

function DashboardPage({ avatarSrc, channelName, subscriberCount, videos, onAvatarChange, cardImages, onCardImageChange, onOpenVideo }: { avatarSrc: string; channelName: string; subscriberCount: string; videos: PublishedVideo[]; onAvatarChange: (file: File) => void; cardImages: string[]; onCardImageChange: (index: number, file: File) => void; onOpenVideo: (index: number) => void }) {
  return (
    <>
      <ChannelProfile avatarSrc={avatarSrc} channelName={channelName} subscriberCount={subscriberCount} onAvatarChange={onAvatarChange} />
      <AnalyticsHeader />
      <section className="metrics-grid"><MetricCard label="Views" value="240.8K" /><MetricCard label="Watch time (hours)" value="671" /></section>
      <h2 className="latest-title">Latest published content</h2>
      <section className="published-content-list">{videos.map((video, index) => <PublishedContentCard initiallyExpanded={index === 0} key={videoId(video)} video={video} imageSrc={cardImages[index]} onImageChange={file => onCardImageChange(index, file)} onOpen={() => onOpenVideo(index)} />)}</section>
    </>
  );
}

function VideoDetailPage({ video, imageSrc, editMode, onBack, onToggleEdit, onOpenAnalytics, onComments, onImageChange }: { onComments: () => void; video: PublishedVideo; imageSrc?: string; editMode: boolean; onBack: () => void; onToggleEdit: () => void; onOpenAnalytics: () => void; onImageChange: (file: File) => void }) {
  return (
    <section className={`video-detail-page${editMode ? " page-editing" : ""}`} data-video-id={videoId(video)}>
      <header className="detail-toolbar">
        <button type="button" aria-label="Back to dashboard" onClick={onBack}><SvgIcon name="detail-back" size={30} /></button>
        <div>
          <Sparkle />
          <button className={editMode ? "detail-editing" : ""} type="button" aria-label={editMode ? "Save changes" : "Edit video details"} aria-pressed={editMode} onClick={onToggleEdit}><SvgIcon name="detail-edit" size={29} /></button>
          <button type="button" aria-label="Share video"><SvgIcon name="detail-share" size={31} /></button>
          <button type="button" aria-label="View on YouTube"><SvgIcon name="detail-video" size={30} /></button>
        </div>
      </header>

      <ImageUpload src={imageSrc} label={`${video.title} thumbnail`} onChange={onImageChange} className="detail-preview" imageClassName="detail-uploaded-image">
        <span className="detail-duration" data-video-field="duration">{video.duration ?? "0:30"}</span>
      </ImageUpload>

      <div className="detail-copy">
        <h1 data-video-field="title">{video.title}</h1>
        <p>December 14, 2026 · Published</p>
      </div>

      <section className="detail-card detail-info-card">
        <div className="detail-info-row"><span>Visibility</span><strong><SvgIcon name="detail-public" size={22} /><span>Public</span></strong></div>
        <div className="detail-info-row"><span>Notices</span><strong><span>—</span></strong></div>
      </section>

      <div className="detail-card detail-performance-card" role="button" tabIndex={editMode ? -1 : 0} aria-label="Open video performance analytics" onClick={() => { if (!editMode) onOpenAnalytics(); }} onKeyDown={(event) => { if (!editMode && (event.key === "Enter" || event.key === " ")) { event.preventDefault(); onOpenAnalytics(); } }}>
        <h2>Video performance</h2>
        <p data-video-field="metadata">{video.metadata}</p>
        <div className="detail-performance-rows">
          <PerformanceRow label="Ranking by views" value={video.ranking} status="right" />
          <PerformanceRow label="Views" value={video.views} status={video.isSample ? "success" : "down"} />
          {video.average === "—" ? <>
            <PerformanceRow label="Average percentage viewed" value={video.average} status="none"/>
            <PerformanceRow label="Likes" value={video.likes} status="none"/>
          </> : <>
            <PerformanceRow label="Average percentage viewed" value={video.average} status="down" />
            <PerformanceRow label="Likes" value={video.likes} status="success" />
          </>}
        </div>
      </div>

      <section className="detail-card detail-comments-card">
        <div className="detail-comments-heading"><h2 data-video-field="commentsLabel">Comments</h2><button type="button" onClick={onComments}><span>View all</span></button></div>
        <div className="detail-empty-comments"><span data-video-field="commentStatus">No unresponded comments</span></div>
      </section>
    </section>
  );
}

const LICENSE_RECHECK_MS = 30_000;

export default function Home() {
  const [licenseState, setLicenseState] = useState<"checking" | "locked" | "unlocked">("checking");
  const [accessCode, setAccessCode] = useState("");
  const [accessMessage, setAccessMessage] = useState("");
  const [accessBusy, setAccessBusy] = useState(false);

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

  return <Studio />;
}

function Studio() {
  useStudioStorage();
  const [activePage, setActivePage] = useState<PageName>("Dashboard");
  const [section, setSection] = useState("");
  const [selectedVideoIndex, setSelectedVideoIndex] = useState<number | null>(null);
  const [videoAnalyticsOpen, setVideoAnalyticsOpen] = useState(false);
  const [videoAnalyticsTab, setVideoAnalyticsTab] = useState<VideoAnalyticsTab>("Overview");
  const { images: imageUploads, updateImage } = useStudioImages();
  const [channel, setChannel] = useStudioValue(youtubeImportStorageKey, {
    channelName: "Decoy Playz", subscriberCount: "69", videos: defaultPublishedVideos,
  });
  const { channelName, subscriberCount, videos: publishedVideos } = channel;
  const [importDialogOpen, setImportDialogOpen] = useState(false);
  const [importQuery, setImportQuery] = useStudioValue("creator-studio-import-query", "");
  const [importingChannel, setImportingChannel] = useState(false);
  const [importError, setImportError] = useState("");
  const [editMode, setEditMode] = useState(false);
  const [topGapEnabled, setTopGapEnabled] = useStudioValue(topGapStorageKey, false);
  const [channelGraphs, setChannelGraphs] = useStudioValue<Record<string, number[]>>(channelGraphStorageKey, {});
  const [percentages, setPercentages] = useStudioValue<Record<string, string>>(percentageStorageKey, {});
  const canvasRef = useRef<HTMLElement>(null);
  const parentScroll = useRef(0);
  const { videos, refresh: refreshVideos } = useVideoCatalog(publishedVideos, sampleCatalog);
  const images = useMemo(() => videos.map(video => imageUploads["video-" + videoId(video)] || ""), [imageUploads, videos]);
  const selectedId = selectedVideoIndex === null ? null : videoId(videos[selectedVideoIndex]);
  const avatar = imageUploads.avatar || "";
  const report = section === "Content/Shorts" ? "Content" : section || "Overview";
  const editContextKey = selectedVideoIndex === null
    ? [activePage, activePage === "Analytics" ? report : section].filter(Boolean).join("-")
    : videoAnalyticsOpen ? `VideoAnalytics-${selectedId}-${videoAnalyticsTab}` : `VideoDetail-${selectedId}`;

  useTextEdits(canvasRef, editContextKey, editMode);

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

  function toggleTopGap() {
    setTopGapEnabled(current => !current);
  }

  function toggleTextEditing() {
    if (editMode) refreshVideos();
    setEditMode(current => !current);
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

  function updateChannelGraph(key: string, points: number[]) {
    setChannelGraphs(current => ({ ...current, [key]: points }));
  }

  function updatePercentage(key: string, value: string) {
    setPercentages(current => ({ ...current, [key]: value }));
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
        id: "yt-" + (video.videoId || encodeURIComponent(payload.channel.title + "/" + video.publishedAt + "/" + index)),
        title: video.title,
        metadata: `Published ${relativeTime.format(-Math.max(0, Math.floor((Date.now() - new Date(video.publishedAt).getTime()) / 86_400_000)), "day")}`,
        views: video.views,
        likes: video.likes,
        comments: video.comments,
        ranking: "—",
        average: "—",
        thumb: index + 1,
      }));
      setChannel({ channelName: payload.channel.title, subscriberCount: payload.channel.subscriberCount, videos });
      setImportDialogOpen(false);
    } catch (error) {
      setImportError(error instanceof Error ? error.message : "Could not import this YouTube channel.");
    } finally {
      setImportingChannel(false);
    }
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
        {selectedVideoIndex === null && !section.startsWith("Geography") && <TopHeader avatarSrc={avatar} onAvatarChange={file => updateImage("avatar", file)} onSearch={activePage === "Content" ? () => {if (!editMode) setSection("Search");} : undefined} editMode={editMode} topGapEnabled={topGapEnabled} importing={importingChannel} onToggleEdit={toggleTextEditing} onToggleTopGap={toggleTopGap} onImportChannel={() => { setImportError(""); setImportDialogOpen(true); }} />}
        <PercentageProvider scope={selectedId === null ? "channel" : `video-${selectedId}`} editMode={editMode} values={percentages} update={updatePercentage}>
        <div className="page-content" onClickCapture={event => {
          if (editMode && selectedVideoIndex === null && !(event.target as Element).closest(".image-upload,input,[data-edit-control]")) event.stopPropagation();
        }}>
          {selectedVideoIndex !== null ? (
            videoAnalyticsOpen ? (
              <VideoAnalyticsPage key={selectedId} video={videos[selectedVideoIndex]}
                images={imageUploads} onImageChange={updateImage} analyticsTab={videoAnalyticsTab}
                onAnalyticsTabChange={setVideoAnalyticsTab} onBack={closeVideoAnalytics} onToggleEdit={toggleTextEditing} />
            ) : (
              <VideoDetailPage key={selectedId} video={videos[selectedVideoIndex]} imageSrc={images[selectedVideoIndex]} editMode={editMode} onBack={closeVideo} onToggleEdit={toggleTextEditing} onOpenAnalytics={openVideoAnalytics} onComments={() => {if (!editMode) {selectPage("Community");setSection("Comments");}}} onImageChange={file => updateImage(`video-${selectedId}`, file)} />
            )
          ) : activePage === "Dashboard" ? (
            <DashboardPage avatarSrc={avatar} channelName={channelName} subscriberCount={subscriberCount} videos={videos.slice(0, publishedVideos.length)} onAvatarChange={file => updateImage("avatar", file)} cardImages={images} onCardImageChange={(index, file) => updateImage("video-" + videoId(videos[index]), file)} onOpenVideo={openVideo} />
          ) : <StudioSectionPage key={activePage} page={activePage} section={section} onSection={value => {if (!editMode || section === "Geography") setSection(value);}} videos={videos} images={images} openVideo={openVideo} avatar={avatar} subscribers={subscriberCount} editMode={editMode} onToggleEdit={toggleTextEditing} customImages={imageUploads} onImageChange={updateImage} channelGraphs={channelGraphs} onChannelGraphChange={updateChannelGraph} />}
        </div>
        </PercentageProvider>
      </div>
      <BottomNavigation active={videoAnalyticsOpen ? "Analytics" : activePage} onSelect={selectPage} onToggleTopGap={toggleTopGap} />
    </main>
  );
}
