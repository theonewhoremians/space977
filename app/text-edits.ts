import { useLayoutEffect, type RefObject } from "react";
import { onPageHide } from "./studio-controls";
import { videoFieldsKey } from "./video-fields";
import { readSetting, readStudioValue, removeSetting, saveSetting, saveStudioValue, watchStudioValue } from "./studio-storage";

const selector = "h1,h2,h3,p,span,strong,b,small";
const legacyKey = "creator-studio-saved-text-v3";
type Fields = Record<string, string>;

function fieldText(el: HTMLElement) {
  // Keep digits, whitespace and empty values exactly as entered. Only use
  // rendered text when the editor has inserted line breaks or rich text.
  return el.childElementCount && el.textContent ? el.innerText : el.textContent ?? "";
}

function textFromLegacy(html: string) {
  const template = document.createElement("template");
  template.innerHTML = html;
  template.content.querySelectorAll("br").forEach(br => br.replaceWith("\n"));
  return template.content.textContent ?? "";
}

function retireLegacyPage(page: string) {
  const pages = readSetting<Record<string, string[]>>(legacyKey, {});
  delete pages[page];
  if (page === "Analytics-Content") delete pages["Analytics-Content/Shorts"];
  if (Object.keys(pages).length) saveSetting(legacyKey, pages);
  else removeSetting(legacyKey);
}

export function useTextEdits(canvas: RefObject<HTMLElement | null>, page: string, editing: boolean) {
  useLayoutEffect(() => {
    const root = canvas.current?.querySelector<HTMLElement>(".page-content");
    if (!root) return;
    const key = "creator-studio-fields-v1/" + page;
    const video = page.match(/^VideoAnalytics-.+(?=-(?:Overview|Reach|Engagement|Audience|Geography)$)/)?.[0];
    const sharedKey = video ? "creator-studio-fields-v1/" + video
      : page.startsWith("Content-") ? "creator-studio-fields-v1/Content"
      : page.startsWith("Community-") ? "creator-studio-fields-v1/Community" : key;
    // Older saves could include the entire profile image button in a text slot.
    const pages = readSetting<Record<string, string[]>>(legacyKey, {});
    const old = pages[page] ?? (page === "Analytics-Content" ? pages["Analytics-Content/Shorts"] : undefined);
    let legacy = Array.isArray(old) ? old.filter(value => typeof value === "string" && !value.includes("creator-heart-avatar")) : null;
    const ids = new WeakMap<HTMLElement, { key: string; id: string; value: string }>();
    const copies = new Map<string, HTMLElement[]>();

    // Browsers may leave a <br> or a nested empty line after the last deletion.
    // Keep the field tappable without inserting placeholder text into the save.
    function sizeEmptyField(el: HTMLElement, value: string) {
      if (!editing || value.trim()) {
        delete el.dataset.emptyField;
      } else if (!el.dataset.emptyField) {
        el.dataset.emptyField = getComputedStyle(el).display === "inline" ? "inline" : "true";
      }
    }

    function persist(fields: Fields) {
      if (!saveStudioValue(key, fields)) return;
      if (legacy) {
        retireLegacyPage(page);
        legacy = null;
      }
    }

    function bind(container: HTMLElement) {
      copies.clear();
      const videoFields = readStudioValue<Fields>(videoFieldsKey, {});
      const fields = { ...readStudioValue<Fields>(key, {}) };
      const shared = sharedKey === key ? fields : readStudioValue<Fields>(sharedKey, {});
      const elements = Array.from(container.querySelectorAll<HTMLElement>(selector)).filter(el =>
        !el.closest("[data-no-edit='true']") && !el.matches(".image-upload-placeholder") &&
        !el.parentElement?.closest("[data-studio-field]") &&
        (el.hasAttribute("data-studio-field") || !el.querySelector(selector + ",button,input")),
      );
      const counts = new Map<string, number>();
      // Only positional saves require a matching layout. New fields use stable groups.
      const migrate = !Object.keys(fields).length && legacy?.length === elements.length ? legacy : null;
      elements.forEach((el, index) => {
        const section = el.closest<HTMLElement>("[data-text-group]");
        const group = section?.dataset.textGroup || "page";
        const count = counts.get(group) || 0;
        counts.set(group, count + 1);
        const owner = el.closest<HTMLElement>("[data-video-id]")?.dataset.videoId;
        const property = el.dataset.videoField;
        const linked = owner !== undefined && !!property;
        const localId = group + "/" + count;
        const id = linked ? owner + "/" + property : localId;
        if (linked) {
          const peers = copies.get(id) ?? [];
          peers.push(el);
          copies.set(id, peers);
        }
        if (migrate) {
          const value = textFromLegacy(migrate[index]);
          if (value !== el.textContent) fields[localId] = value;
        }
        // Reports repeated in two tabs share a group within this video. Old
        // per-tab saves used positional fields before the reports had names.
        const sharedItem = !!video || /^(media-|shelf-|comment-|reply-)/.test(group);
        const start = section?.dataset.legacyStart;
        const position = el.dataset.legacyIndex ?? (start ? Number(start) + count : undefined);
        const previous = video && position !== undefined ? fields["page/" + position] : undefined;
        const oldReach = video && group === "views" ? shared["reachViews/" + count] : undefined;
        const local = sharedItem ? shared[localId] ?? oldReach ?? fields[localId] ?? previous : fields[localId];
        const oldLabel = property?.endsWith("Label") || property === "commentStatus";
        const value = linked ? videoFields[id] ?? (oldLabel || migrate ? local : undefined) : local;
        if (typeof value === "string" && (fieldText(el) !== value || (!editing && el.querySelector(":not(br)")))) el.innerText = value;
        const current = fieldText(el);
        ids.set(el, { key: linked ? videoFieldsKey : sharedItem ? sharedKey : key, id, value: current });
        el.dataset.studioField = id;
        el.contentEditable = editing ? "true" : "false";
        el.spellcheck = editing;
        sizeEmptyField(el, current);
      });
      if (migrate) persist(fields);
    }

    bind(root);
    const refresh = () => bind(root);
    const unsubscribe = watchStudioValue(key, refresh);
    const unsubscribeVideos = watchStudioValue(videoFieldsKey, refresh);
    const unsubscribeShared = sharedKey !== key ? watchStudioValue(sharedKey, refresh) : undefined;
    // Search results and report sections can be replaced without a page change.
    // Don't treat a render of default text as a new edit.
    const observer = new MutationObserver(records => {
      for (const record of records) {
        const target = record.target instanceof HTMLElement ? record.target : record.target.parentElement;
        if (!target || target.closest("[data-no-edit='true']")) continue;
        const field = target.closest<HTMLElement>("[data-studio-field]");
        if (field) {
          const stored = ids.get(field);
          if (!stored || stored.value === fieldText(field)) continue;
          if (field === document.activeElement && editing) {
            save(field);
            continue;
          }
          const value = readStudioValue<Fields>(stored.key, {})[stored.id];
          if (typeof value === "string" && fieldText(field) !== value) field.innerText = value;
          stored.value = fieldText(field);
          sizeEmptyField(field, stored.value);
          continue;
        }
        if (Array.from(record.addedNodes).some(node => node instanceof HTMLElement &&
          (node.matches(selector) || node.querySelector(selector)))) {
          bind(root);
          break;
        }
      }
    });
    observer.observe(root, { childList: true, characterData: true, subtree: true });

    function save(target: EventTarget | null) {
      if (!editing || !(target instanceof HTMLElement)) return;
      const el = target.closest<HTMLElement>("[data-studio-field]");
      if (!el) return;
      const field = ids.get(el);
      if (!field) return;
      const value = fieldText(el);
      if (field.value === value) return;
      sizeEmptyField(el, value);
      // Merge only the modified field into the newest saved copy, even when
      // the user left this tab open while editing another one.
      const fields = { ...readStudioValue<Fields>(field.key, {}), [field.id]: value };
      if (field.key === key) persist(fields);
      else saveStudioValue(field.key, fields);
      field.value = value;
      if (field.key === videoFieldsKey) {
        // Reflect duplicates on screen without replacing the active text node
        // or disturbing its caret, including when the new value is empty.
        for (const peer of copies.get(field.id) ?? []) {
          if (peer === el || !peer.isConnected) continue;
          const other = ids.get(peer);
          if (!other || other.value === value) continue;
          other.value = value;
          peer.innerText = value;
          sizeEmptyField(peer, value);
        }
      }
    }
    const onInput = (event: Event) => save(event.target);
    const stopFlush = editing ? onPageHide(() => save(document.activeElement)) : undefined;
    root.addEventListener("input", onInput);
    root.addEventListener("compositionend", onInput);
    root.addEventListener("focusout", onInput);
    return () => {
      observer.disconnect();
      unsubscribe();
      unsubscribeVideos();
      unsubscribeShared?.();
      stopFlush?.();
      root.removeEventListener("input", onInput);
      root.removeEventListener("compositionend", onInput);
      root.removeEventListener("focusout", onInput);
    };
  }, [canvas, page, editing]);
}
