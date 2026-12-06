import { msg } from "@lit/localize";
import { html, type TemplateResult } from "lit";
import { repeat } from "lit/directives/repeat.js";
import { unsafeHTML } from "lit/directives/unsafe-html.js";
import { Camera, House, Info, Layers } from "lucide-static";

export type ViewerTab = "home" | "viewport" | "layers" | "about";

interface DecemberShell {
  small: boolean;
  selected: ViewerTab | "";
  select: (tab: ViewerTab | "") => void;
  playback: TemplateResult;
  actions: TemplateResult;
  panels: Record<ViewerTab, TemplateResult>;
}

export function renderDecemberShell({ small, selected, select, playback, actions, panels }: DecemberShell) {
  const tabs = [
    { value: "home", label: msg("Home"), icon: House },
    { value: "viewport", label: msg("Camera"), icon: Camera },
    { value: "layers", label: msg("Layers"), icon: Layers },
    { value: "about", label: msg("About"), icon: Info },
  ] as const;

  const panel = html`
    <div class="december-panel" part="panel">
      <stellar-tabs .orientation=${small ? "horizontal" : "vertical"} activation="automatic" collapsible
        .selectedValue=${selected}
        @change=${(event: CustomEvent<{ value: ViewerTab | "" }>) => select(event.detail.value)}>
        ${tabs.map(({ value, label, icon }) => html`
          <stellar-tab id="viewer-tab-${value}" .value=${value} .label=${label}
            external-panel aria-controls="viewer-panel-${value}" title=${label}>
            <span slot="label" aria-hidden="true">${unsafeHTML(icon)}</span>
          </stellar-tab>
        `)}
      </stellar-tabs>
      <div class="december-content">
        ${tabs.map(({ value }) => html`
          <div id="viewer-panel-${value}" role="tabpanel" aria-labelledby="viewer-tab-${value}"
            ?hidden=${value !== selected} tabindex="0">
            ${panels[value]}
          </div>
        `)}
      </div>
    </div>
  `;

  const regions = { actions, playback, panel };
  const order = small
    ? ["actions", "playback", "panel"] as const
    : ["playback", "panel", "actions"] as const;

  return html`
    <aside class="december-shell" ?data-small=${small} ?data-collapsed=${!selected} part="controls" data-testid="controls">
      ${repeat(order, (region) => region, (region) => regions[region])}
    </aside>
  `;
}
