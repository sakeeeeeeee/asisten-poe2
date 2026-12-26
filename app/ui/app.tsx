import { render } from "preact";
import { useEffect, useState } from "preact/hooks";
import type { View } from "../core/types.ts";
import { api } from "./bridge.ts";
import { ICONS, Mark } from "./icons.tsx";
import { NotAffiliated, Notices } from "./parts.tsx";
import { BuyScreen } from "./screens/buy.tsx";
import { CharacterScreen } from "./screens/character.tsx";
import { CheckScreen } from "./screens/check.tsx";
import { ClaudeScreen } from "./screens/claude.tsx";
import { EditScreen } from "./screens/edit.tsx";
import { LevelUpScreen } from "./screens/levelup.tsx";
import { ResourceScreen } from "./screens/resources.tsx";
import { SetupScreen } from "./screens/setup.tsx";
import { ShelfScreen } from "./screens/shelf.tsx";

const TABS = { character: "Karakterku", levelup: "Naik level", edit: "Ubah karakter", check: "Cek item", shelf: "Rak", resources: "Resource", buy: "Beli", claude: "Tanya Claude" };
type Tab = keyof typeof TABS;

function App() {
  const [view, setView] = useState<View | null>(null);
  const [tab, setTab] = useState<Tab>("character");
  const [itemText, setItemText] = useState("");
  const [isOnTop, setOnTop] = useState(false);
  const [version, setVersion] = useState("");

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

  // Ctrl+1 to Ctrl+8, in the order of the menu.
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

  if (!view?.isReady) return <main class="wizard"><h1>Asisten PoE2</h1><p role="status">{view?.busy ?? "Membuka…"}</p></main>;
  const { character } = view;
  if (view.setup !== "done" || !character) return <SetupScreen view={view} onCreated={() => setTab("edit")} />;
  return (
    <div class="shell">
      <nav aria-label="Menu">
        <b class="brand"><Mark />Asisten PoE2</b>
        {Object.entries(TABS).map(([key, name], index) => (
          <button key={key} title={`Ctrl+${index + 1}`} aria-current={key === tab ? "page" : undefined} onClick={() => setTab(key as Tab)}>
            {ICONS[key as Tab]}<span>{name}</span>{key === "shelf" && view.shelf.length > 0 && <span class="num count">{view.shelf.length}</span>}
          </button>
        ))}
        <p class="dim small busy" role="status">{view.busy}</p>
        <label class="check small pin">
          <input type="checkbox" checked={isOnTop} onChange={(e) => {
            const isOnTop = e.currentTarget.checked;
            setOnTop(isOnTop);
            void api.setOnTop(isOnTop);
          }} />
          <span>Jendela selalu di atas</span>
        </label>
        <span class="dim small version">Versi {version}{view.pob.kind === "ok" && `, mesin hitung PoB ${view.pob.version}`}</span>
        <NotAffiliated />
      </nav>
      <main data-ready={view.isReady}>
        <Notices view={view} />
        {tab === "character" && <CharacterScreen key={character.id} view={view} character={character} open={setTab} />}
        {tab === "edit" && <EditScreen key={character.id} character={character} />}
        {tab === "levelup" && <LevelUpScreen key={character.id} character={character} />}
        {tab === "check" && <CheckScreen character={character} text={itemText} setText={setItemText} />}
        {tab === "shelf" && <ShelfScreen view={view} openCheck={() => setTab("check")} />}
        {tab === "resources" && <ResourceScreen view={view} openBuy={() => setTab("buy")} />}
        {tab === "buy" && <BuyScreen key={character.id} view={view} openResources={() => setTab("resources")} />}
        {tab === "claude" && <ClaudeScreen claude={view.claude} />}
      </main>
    </div>
  );
}

render(<App />, document.body);
