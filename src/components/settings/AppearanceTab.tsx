/**
 * The three look pages. Appearance: what applies everywhere (shape, colour, dither). Notch: the everyday one.
 * Dictation look: while you talk. One card per setting, with the real thing as its preview.
 */
import { useEffect, useRef, useState, type ReactNode } from "react";
import type {
  CollapsedStyle,
  ResetStyle,
  UsageStyle,
} from "../../../shared/types";
import type { ProviderId } from "../../../shared/usage";
import type {
  Accent,
  Background,
  DictationSettings,
  DitherMethod,
  NotchAnimation,
} from "../../../shared/dictation/settings";
import { bus } from "../../dictation/ui/levelBus";
import { ACCENT_HEX } from "../../dictation/ui/palette";
import { PROVIDER_META } from "../../lib/providers";
import { useStore } from "../../store/appStore";
import { BACK_SIZE, BackReset } from "../BackReset";
import { DICT_NOTCH, DictationNotch } from "../DictationNotch";
import {
  DictationPill,
  type PillStatus,
  type PillWord,
} from "../DictationPill";
import { IdleBackground } from "../IdleBackground";
import { CollapsedPill, useChips } from "../Notch";
import { AGENT_POP_ENABLED } from "../../../shared/agentState";
import { AGENT_SIZE, AgentPop } from "../AgentPop";
import { ProviderPicker } from "../ProviderPicker";
import { Segmented, Switch } from "../ui";
import { RingRow, WindowRow } from "../WindowRow";
import { MiniNotch, PicCard } from "./GeneralTab";
import { useAtRest } from "./previewRest";
import "../../styles/settingsGeneral.css";
import "../../styles/settingsAppearance.css";

type Opt<T> = ReadonlyArray<{ value: T; label: string }>;
const ANIMS: Opt<NotchAnimation> = [
  { value: "bolt", label: "Bolt" },
  { value: "arc", label: "Arc" },
  { value: "silk", label: "Silk" },
  { value: "strands", label: "Strands" },
  { value: "dotscope", label: "Dot scope" },
];
const BGS: Opt<Background> = [
  { value: "none", label: "None" },
  { value: "contours", label: "Contours" },
  { value: "contoursFine", label: "Fine" },
  { value: "ripples", label: "Ripples" },
];
const DITHERS: Opt<DitherMethod> = [
  { value: "none", label: "Off" },
  { value: "bayer2", label: "Bayer 2" },
  { value: "bayer4", label: "Bayer 4" },
  { value: "bayer8", label: "Bayer 8" },
  { value: "blueNoise", label: "Blue noise" },
  { value: "atkinson", label: "Atkinson" },
];
const STYLES: Opt<CollapsedStyle> = [
  { value: "chips", label: "Percentages" },
  { value: "compact", label: "Compact" },
  { value: "edge", label: "Edge glow" },
  { value: "mini", label: "Mini" },
];
const ROWS: Opt<UsageStyle> = [
  { value: "bars", label: "Bars" },
  { value: "rings", label: "Rings" },
];
const RESETS: Opt<ResetStyle> = [
  { value: "ring", label: "Ring" },
  { value: "logo", label: "Logo" },
];
const ACCENT_LIST = Object.keys(ACCENT_HEX) as Accent[];

type PreviewState = "idle" | "recording" | "transcribing" | "done" | "failed";

const SAMPLE =
  "Okay so the plan is to ship the dictation update on Friday and then look at the pill".split(
    " ",
  );

/** Simulated voice for the preview (only while this tab is open). */
export function useFakeVoice(): void {
  const rest = useAtRest();
  useEffect(() => {
    if (rest) return;
    const id = window.setInterval(() => {
      const t = performance.now() / 1000;
      bus.target = Math.max(
        0,
        Math.sin(t * 5.1) * Math.sin(t * 1.3) * 0.5 + 0.45,
      );
    }, 80);
    return () => {
      window.clearInterval(id);
      bus.target = 0;
    };
  }, [rest]);
}

/** Words arrive one by one; each turns white once two more have followed (same idea as the real tracker). */
export function useReplayWords(replayKey: number): PillWord[] {
  const [n, setN] = useState(0);
  const rest = useAtRest();
  const step = useRef(0);
  useEffect(() => {
    step.current = 0;
    setN(0);
  }, [replayKey]);
  useEffect(() => {
    if (rest) return;
    const id = window.setInterval(() => {
      step.current = step.current >= SAMPLE.length + 3 ? 0 : step.current + 1;
      setN(Math.min(step.current, SAMPLE.length));
    }, 330);
    return () => window.clearInterval(id);
  }, [replayKey, rest]);
  return SAMPLE.slice(0, n)
    .map((text, idx) => ({ text, final: idx < n - 2 || n === SAMPLE.length }))
    .slice(-9);
}

function Row({
  title,
  hint,
  children,
}: {
  title: string;
  hint: string;
  children: ReactNode;
}) {
  return (
    <div className="gn-row">
      <span>
        <b>{title}</b>
        <small>{hint}</small>
      </span>
      {children}
    </div>
  );
}

function Card({
  title,
  hint,
  control,
  children,
}: {
  title: string;
  hint: string;
  control: ReactNode;
  children: ReactNode;
}) {
  return (
    <section className="gn-warn lk-card" aria-label={title}>
      <Row title={title} hint={hint}>
        {control}
      </Row>
      {children}
    </section>
  );
}

/** A strip of screen with the notch hanging from it. */
function Stage({ height, children }: { height: number; children: ReactNode }) {
  return (
    <div className="gn-art lk-stage" style={{ height }}>
      {children}
    </div>
  );
}

/** The everyday notch as it looks right now. */
function useClosedNotch() {
  const settings = useStore((s) => s.settings);
  const chips = useChips();
  const [width, setWidth] = useState(96);
  const d = settings.dictation;
  return (
    <MiniNotch
      width={width}
    >
      <IdleBackground
        kind={d.baseBackground}
        look={d}
        reduceMotion={settings.reduceMotion}
      />
      <CollapsedPill chips={chips} style={settings.collapsedStyle} onWidth={setWidth} />
    </MiniNotch>
  );
}

function useLook() {
  const settings = useStore((s) => s.settings);
  const patch = useStore((s) => s.patchSettings);
  const d = settings.dictation;
  // merged into the current store state, so two quick changes don't overwrite each other
  const patchDictation = useStore((s) => s.patchDictation);
  const set = (change: Partial<DictationSettings>): void =>
    void patchDictation(change);
  return { settings, patch, d, set };
}

export function AppearanceTab() {
  const { settings, patch, d, set } = useLook();
  const closed = useClosedNotch();
  useFakeVoice();
  // dither is the grain of the backgrounds, so with none on there is nothing for it to change
  const grained =
    d.baseBackground !== "none" ||
    d.notchBackground !== "none" ||
    d.pillBackground !== "none";
  const shown =
    d.notchBackground !== "none" ? d.notchBackground : d.baseBackground;

  return (
    <div className="gn lk">
      <h2 className="gn-sr">Appearance</h2>
      <div className="gn-cards" role="radiogroup" aria-label="Shape">
        <PicCard
          role="radio"
          kind="lk-notch"
          title="Notch"
          hint="Joined to the top of the screen"
          on={settings.notchShape === "notch"}
          onChange={() => void patch({ notchShape: "notch" })}
        >
          {closed}
        </PicCard>
        <PicCard
          role="radio"
          kind="lk-island"
          title="Dynamic Island"
          hint="Floats just below the top"
          on={settings.notchShape === "island"}
          onChange={() => void patch({ notchShape: "island" })}
        >
          {closed}
        </PicCard>
      </div>
      <Card
        title="Colour"
        hint="Your voice wave and the backgrounds"
        control={
          <div className="ap-swatches">
            {ACCENT_LIST.map((a) => (
              <button
                key={a}
                type="button"
                className={`ap-dot ${d.accent === a ? "on" : ""}`}
                style={{ background: ACCENT_HEX[a] }}
                onClick={() => set({ accent: a })}
                title={a}
                aria-label={a}
                aria-pressed={d.accent === a}
              />
            ))}
          </div>
        }
      >
        <Stage height={96}>
          <MiniNotch width={DICT_NOTCH.width} height={DICT_NOTCH.height}>
            <DictationNotch
              mode="recording"
              look={{ ...d, notchBackground: shown }}
              reduceMotion={settings.reduceMotion}
            />
          </MiniNotch>
        </Stage>
        <Row
          title="Dither"
          hint={grained ? "Grain of the backgrounds" : "Needs a background on"}
        >
          <div className={grained ? "" : "lk-off"} aria-disabled={!grained}>
            <Segmented<DitherMethod>
              value={d.dither}
              onChange={(dither) => set({ dither })}
              options={DITHERS}
            />
          </div>
        </Row>
      </Card>
    </div>
  );
}

export function NotchTab() {
  const { settings, patch, d, set } = useLook();
  const closed = useClosedNotch();
  const providers = useStore((s) => s.providers);
  const usage = useStore((s) => s.usage);
  const [now] = useState(() => Date.now());
  const [replay, setReplay] = useState(0);
  const pillable = providers.filter(
    (p) => p.enabled && p.installed && p.supportsLimits,
  );
  const hidden = new Set(settings.pillHidden as ProviderId[]);
  const togglePill = (id: ProviderId): void => {
    const next = new Set(hidden);
    if (next.has(id)) next.delete(id);
    else if (pillable.filter((p) => !next.has(p.id)).length > 1) next.add(id); // keep at least one on
    void patch({ pillHidden: [...next] });
  };
  const shownTool = pillable.find(
    (p) => (usage[p.id]?.windows.length ?? 0) > 0,
  );
  const windows = (shownTool && usage[shownTool.id]?.windows.slice(0, 2)) ?? [];

  return (
    <div className="gn lk">
      <h2 className="gn-sr">Notch</h2>
      <Card
        title="Closed notch"
        hint="What you see all day"
        control={
          <Segmented<CollapsedStyle>
            value={settings.collapsedStyle}
            onChange={(collapsedStyle) => void patch({ collapsedStyle })}
            options={STYLES}
          />
        }
      >
        <Stage height={72}>{closed}</Stage>
      </Card>
      <Card
        title="Usage rows"
        hint="How limits look when the notch opens"
        control={
          <Segmented<UsageStyle>
            value={settings.usageStyle}
            onChange={(usageStyle) => void patch({ usageStyle })}
            options={ROWS}
          />
        }
      >
        <div className="lk-rows">
          {shownTool ? (
            <div className="pgroup">
              {windows.map((w) =>
                settings.usageStyle === "rings" ? (
                  <RingRow
                    key={w.id}
                    window={w}
                    now={now}
                    provider={shownTool.id}
                    sub={shownTool.label}
                  />
                ) : (
                  <WindowRow
                    key={w.id}
                    window={w}
                    now={now}
                    provider={shownTool.id}
                  />
                ),
              )}
            </div>
          ) : (
            <span className="gn-off">No limits to show yet</span>
          )}
        </div>
      </Card>
      <Card
        title="Limit reset"
        hint="Plays when a nearly empty limit fills up again"
        control={
          <Segmented<ResetStyle>
            value={settings.resetStyle}
            onChange={(resetStyle) => {
              void patch({ resetStyle });
              setReplay((n) => n + 1);
            }}
            options={RESETS}
          />
        }
      >
        <Stage height={72}>
          <MiniNotch {...BACK_SIZE[settings.resetStyle]}>
            <BackReset
              key={replay}
              back={{
                provider: pillable[0]?.id ?? "claude",
                from: 8,
                remaining: 100,
              }}
            />
          </MiniNotch>
        </Stage>
      </Card>
      {AGENT_POP_ENABLED && (
        <Card
          title="Agent finished"
          hint="Claude Code or Codex finishes, or stops to ask you"
          control={
            <Switch
              checked={settings.agentPop}
              onChange={(agentPop) => void patch({ agentPop })}
              label="Agent finished"
            />
          }
        >
          <Stage height={72}>
            <MiniNotch {...AGENT_SIZE}>
              <AgentPop
                event={{
                  tool: pillable[0]?.id === "codex" ? "codex" : "claude",
                  kind: "done",
                  seconds: 192,
                }}
              />
            </MiniNotch>
          </Stage>
        </Card>
      )}
      <div className="gn-list">
        <Row title="Background" hint="Behind the closed notch">
          <Segmented<Background>
            value={d.baseBackground}
            onChange={(baseBackground) => set({ baseBackground })}
            options={BGS}
          />
        </Row>
        {pillable.length > 1 && (
          <Row title="Tools in the notch" hint="Which ones show when closed">
            <ProviderPicker
              items={pillable.map((p) => ({
                id: p.id,
                name: PROVIDER_META[p.id].short,
              }))}
              hidden={hidden}
              onToggle={togglePill}
              allLabel="All tools"
            />
          </Row>
        )}
      </div>
    </div>
  );
}

const STATES: Opt<Exclude<PreviewState, "idle">> = [
  { value: "recording", label: "Recording" },
  { value: "transcribing", label: "Transcribing" },
  { value: "done", label: "Done" },
  { value: "failed", label: "Missed" },
];

export function DictationLookTab() {
  const { settings, d, set } = useLook();
  const closed = useClosedNotch();
  const [state, setState] = useState<Exclude<PreviewState, "idle">>(
    () =>
      (new URLSearchParams(location.search).get("pstate") as Exclude<
        PreviewState,
        "idle"
      > | null) ?? "recording",
  );
  const [replay, setReplay] = useState(0);
  useFakeVoice();
  const words = useReplayWords(replay);
  const pillStatus: PillStatus =
    state === "done"
      ? { icon: "check", title: "Pasted into VS Code", detail: "14 words" }
      : state === "failed"
        ? {
            icon: "quiet",
            title: "Didn't catch that",
            detail: "move closer",
            shake: true,
          }
        : state === "transcribing"
          ? { icon: "spinner", title: "Transcribing", scramble: true }
          : { title: "Listening", detail: "say something", esc: true };

  return (
    <div className="gn lk">
      <h2 className="gn-sr">Dictation look</h2>
      <Card
        title="Voice animation"
        hint="What moves while you talk"
        control={
          <Segmented<NotchAnimation>
            value={d.notchAnimation}
            onChange={(notchAnimation) => set({ notchAnimation })}
            options={ANIMS}
          />
        }
      >
        <Stage height={210}>
          {/* nothing heard: as in real dictation, the notch goes back to the everyday one and only the pill explains */}
          {state === "failed" ? (
            closed
          ) : (
            <MiniNotch width={DICT_NOTCH.width} height={DICT_NOTCH.height}>
              <DictationNotch
                mode={state}
                look={d}
                reduceMotion={settings.reduceMotion}
              />
            </MiniNotch>
          )}
          <div className="lk-pill">
            <DictationPill
              words={state === "recording" ? words : []}
              layout={d.pillLayout}
              background={d.pillBackground}
              look={d}
              reduceMotion={settings.reduceMotion}
              status={pillStatus}
            />
          </div>
          <div className="lk-states" role="group" aria-label="Preview state">
            {STATES.map((o) => (
              <button
                key={o.value}
                type="button"
                className={state === o.value ? "on" : ""}
                aria-pressed={state === o.value}
                onClick={() => {
                  setState(o.value);
                  setReplay((n) => n + 1); // start the sample sentence again
                }}
              >
                {o.label}
              </button>
            ))}
          </div>
        </Stage>
      </Card>
      <div className="gn-list">
        <Row title="Background" hint="Notch and word pill">
          <Segmented<Background>
            value={d.notchBackground}
            onChange={(bg) => set({ notchBackground: bg, pillBackground: bg })}
            options={BGS}
          />
        </Row>
        <Row title="Esc hint on the pill" hint="Reminds you how to cancel">
          <Switch
            checked={d.pillLayout === "escHint"}
            onChange={(on) => set({ pillLayout: on ? "escHint" : "text" })}
            label="Esc hint on the pill"
          />
        </Row>
      </div>
    </div>
  );
}
