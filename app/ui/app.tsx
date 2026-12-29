import { render } from "preact";
import { useEffect, useLayoutEffect, useRef, useState } from "preact/hooks";
import type { View } from "../core/types.ts";
import { api } from "./bridge.ts";
import { LastChange } from "./changes.tsx";
import { HealthPanel } from "./health.tsx";
import { LogbookPanel, SparePoints } from "./logbook.tsx";
import { Opening } from "./opening.tsx";
import { Notices, SkillPicker } from "./parts.tsx";
import { BuyScreen } from "./screens/buy.tsx";
import { CardPanel } from "./screens/card.tsx";
import { Characters, CharacterScreen } from "./screens/character.tsx";
import { CheckScreen } from "./screens/check.tsx";
import { ClaudeScreen } from "./screens/claude.tsx";
import { EditScreen } from "./screens/edit.tsx";
import { type LevelUpPart, LevelUpScreen } from "./screens/levelup.tsx";
import { ResourceScreen } from "./screens/resources.tsx";
import { SetupScreen } from "./screens/setup.tsx";
import { ShelfScreen } from "./screens/shelf.tsx";
import { TransferScreen } from "./screens/transfer.tsx";
import { type Panel, Side, type Trial } from "./side.tsx";

const TABS = { character: "Karakterku", levelup: "Naik level", edit: "Ubah karakter", check: "Cek item", shelf: "Rak", resources: "Resource", buy: "Beli", claude: "Tanya Claude", transfer: "Impor & ekspor" };
type Tab = keyof typeof TABS;
/** Where the player tells the app about the game, and may want to take that back. */
const CHANGING: Tab[] = ["character", "levelup", "edit", "check", "transfer"];

function App() {
  const [view, setView] = useState<View | null>(null);
  const [tab, setTab] = useState<Tab>("character");
  const [part, setPart] = useState<LevelUpPart>("tree");
  const [itemText, setItemText] = useState("");
  const [isOnTop, setOnTop] = useState(false);
  const [version, setVersion] = useState("");
  const [panel, setPanel] = useState<Panel>(null);
  const [trial, setTrial] = useState<Trial | null>(null);
  /** The opening is in front of everything, then the screen shows through it, then it is gone. */
  const [opening, setOpening] = useState<"closed" | "clearing" | null>("closed");

  useEffect(() => {
    const showItem = (text: string) => {
      setItemText(text.replaceAll("\r\n", "\n"));
      setTab("check");
    };
    const stops = [api.onView(setView), api.onItem(showItem)];
    void api.hello().then(({ view, item, isOnTop, version }) => {
      setOnTop(isOnTop);
      setVersion(version);
      setView((newer) => newer ?? view);
      if (item) showItem(item);
    });
    return () => stops.forEach((stop) => stop());
  }, []);

  // What was asked for is in sight, also when the previous screen was scrolled down.
  const page = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    page.current?.scrollTo(0, 0);
    scrollTo(0, 0);
  }, [tab, panel]);

  // What was open above the screen was about the previous character.
  useEffect(() => setPanel(null), [view?.character?.id]);

  // Ctrl+1 to Ctrl+9, in the order of the menu.
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      const tab = event.ctrlKey && !event.altKey && !event.shiftKey ? (Object.keys(TABS) as Tab[])[Number(event.key) - 1] : undefined;
      if (!tab) return;
      event.preventDefault();
      setTab(tab);
    };
    addEventListener("keydown", onKey);
    return () => removeEventListener("keydown", onKey);
  }, []);

  const character = view?.character;
  let screen = null;
  if (view?.isReady && (view.setup !== "done" || !character)) screen = <SetupScreen view={view} onCreated={() => setTab("edit")} />;
  else if (view?.isReady && character) screen = (
    <div class="shell">
      <Side key={character.id} view={view} character={character} trial={trial} isWaiting={opening === "closed"} panel={panel} setPanel={setPanel}>
        <label class="check small">
          <input type="checkbox" checked={isOnTop} onChange={(e) => {
            const isOnTop = e.currentTarget.checked;
            setOnTop(isOnTop);
            void api.setOnTop(isOnTop);
          }} />
          <span>Jendela selalu di atas</span>
        </label>
        <p class="dim small">Versi {version}{view.pob.kind === "ok" && `, mesin hitung PoB ${view.pob.version}`}</p>
      </Side>
      <div class="page" ref={page}>
        <nav aria-label="Menu">
          {Object.entries(TABS).map(([key, name], index) => (
            <button key={key} title={`Ctrl+${index + 1}`} aria-current={key === tab ? "page" : undefined} onClick={() => setTab(key as Tab)}>
              {name}{key === "shelf" && view.shelf.length > 0 && <span class="num count"> {view.shelf.length}</span>}
            </button>
          ))}
          <span class="dim small busy" role="status">{view.busy}</span>
        </nav>
        <main data-ready={view.isReady}>
          <Notices view={view} />
          {panel === "characters" && <Characters view={view} active={character} onCreated={() => {
            setPanel(null);
            setTab("edit");
          }} openTransfer={() => {
            setPanel(null);
            setTab("transfer");
          }} />}
          {panel === "skill" && (
            <section class="panel" aria-label="Ganti skill">
              <SkillPicker character={character} onDone={() => setPanel(null)} onCancel={() => setPanel(null)} />
            </section>
          )}
          {panel === "card" && <CardPanel character={character} onClose={() => setPanel(null)} />}
          {panel === "health" && <HealthPanel view={view} onClose={() => setPanel(null)} />}
          {panel === "logbook" && <LogbookPanel character={character} onClose={() => setPanel(null)} />}
          {CHANGING.includes(tab) && <LastChange character={character} />}
          {CHANGING.includes(tab) && <SparePoints character={character} openTree={tab === "levelup" && part === "tree" ? null : () => {
            setPart("tree");
            setTab("levelup");
          }} />}
          {tab === "character" && <CharacterScreen key={character.id} view={view} character={character} openCard={() => setPanel("card")} open={({ tab, plate }) => {
            if (tab === "levelup") setPart(plate.kind === "gem" ? "gems" : "tree");
            setTab(tab);
          }} />}
          {tab === "edit" && <EditScreen key={character.id} character={character} />}
          {tab === "levelup" && <LevelUpScreen key={character.id} character={character} part={part} setPart={setPart} />}
          {tab === "check" && <CheckScreen character={character} text={itemText} setText={setItemText} setTrial={setTrial} />}
          {tab === "shelf" && <ShelfScreen view={view} openCheck={() => setTab("check")} />}
          {tab === "resources" && <ResourceScreen view={view} openBuy={() => setTab("buy")} />}
          {tab === "buy" && <BuyScreen key={character.id} view={view} openResources={() => setTab("resources")} />}
          {tab === "claude" && <ClaudeScreen claude={view.claude} />}
          {tab === "transfer" && <TransferScreen character={character} onCreated={() => setTab("character")} />}
        </main>
      </div>
    </div>
  );
  return (
    <>
      {screen}
      {opening && <Opening view={view} onReveal={() => setOpening((now) => now && "clearing")} onDone={() => setOpening(null)} />}
    </>
  );
}

render(<App />, document.body);
