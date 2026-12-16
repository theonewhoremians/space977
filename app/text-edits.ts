import { useLayoutEffect, type RefObject } from "react";
import { readSetting, removeSetting, saveSetting } from "./studio-storage";

const selector = "h1,h2,h3,p,span,strong,b,small";
const legacyKey = "creator-studio-saved-text-v3";
type Fields = Record<string, string>;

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
    const fields = readSetting<Fields>(key, {});
    // Older saves could include the entire profile image button in a text slot.
    const pages = readSetting<Record<string, string[]>>(legacyKey, {});
    const old = pages[page] ?? (page === "Analytics-Content" ? pages["Analytics-Content/Shorts"] : undefined);
    let legacy = Array.isArray(old) ? old.filter(value => typeof value === "string" && !value.includes("creator-heart-avatar")) : null;
    const ids = new WeakMap<HTMLElement, { id: string; value: string }>();

    function persist() {
      if (!saveSetting(key, fields)) return false;
      if (legacy) {
        retireLegacyPage(page);
        legacy = null;
      }
      return true;
    }

    function bind(container: HTMLElement) {
      const elements = Array.from(container.querySelectorAll<HTMLElement>(selector)).filter(el =>
        !el.querySelector(selector + ",button,input") && !el.matches(".image-upload-placeholder") && !el.closest("[data-no-edit='true']"),
      );
      const counts = new Map<string, number>();
      // Only positional saves require a matching layout. New fields use stable groups.
      const migrate = !Object.keys(fields).length && legacy?.length === elements.length ? legacy : null;
      elements.forEach((el, index) => {
        const group = el.closest<HTMLElement>("[data-text-group]")?.dataset.textGroup || "page";
        const count = counts.get(group) || 0;
        counts.set(group, count + 1);
        const id = group + "/" + count;
        if (migrate) {
          const value = textFromLegacy(migrate[index]);
          if (value !== el.textContent) fields[id] = value;
        }
        if (typeof fields[id] === "string" && el.textContent !== fields[id]) el.innerText = fields[id];
        ids.set(el, { id, value: el.textContent ?? "" });
        el.contentEditable = editing ? "true" : "false";
        el.spellcheck = editing;
      });
      if (migrate) persist();
    }

    bind(root);
    // Filtered content and replies can mount without changing the page.
    const observer = new MutationObserver(records => {
      if (records.some(record => Array.from(record.addedNodes).some(node =>
        node instanceof HTMLElement && (node.matches("[data-text-group]") || node.querySelector("[data-text-group]")),
      ))) bind(root);
    });
    observer.observe(root, { childList: true, subtree: true });

    function save(target: EventTarget | null) {
      if (!editing || !(target instanceof HTMLElement)) return;
      const el = target.closest<HTMLElement>('[contenteditable="true"]');
      if (!el) return;
      const field = ids.get(el);
      if (!field) return;
      const value = el.textContent ? el.innerText : "";
      if (field.value === value) return;
      fields[field.id] = value;
      if (persist()) field.value = value;
    }
    const onInput = (event: Event) => save(event.target);
    const flush = () => save(document.activeElement);
    const onVisibility = () => { if (document.hidden) flush(); };
    root.addEventListener("input", onInput);
    root.addEventListener("focusout", onInput);
    document.addEventListener("visibilitychange", onVisibility);
    window.addEventListener("pagehide", flush);
    return () => {
      observer.disconnect();
      root.removeEventListener("input", onInput);
      root.removeEventListener("focusout", onInput);
      document.removeEventListener("visibilitychange", onVisibility);
      window.removeEventListener("pagehide", flush);
    };
  }, [canvas, page, editing]);
}
