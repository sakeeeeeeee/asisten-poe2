# SDD ledger — plan: docs/superpowers/plans/2026-12-25-tahap-0-mesin-pob.md

Branch: tahap-0-mesin-pob (from main b8ff370). Execution mode chosen by human partner: subagent-driven.

## Pre-flight scan

| Checked | Produces vs consumes | Finding |
|---|---|---|
| T1 x T2 | T1: bridge.lua boots PoB; T2: make-fixture.lua runs as a script of its own and also needs PoB booted | GAP: no shared boot function -> R1 |
| T1 x T2 | T1: print/ConPrintf go to stderr; T2: fixture written to stdout | OK if io.stdout:write is used -> noted in dispatch |
| T1 x T3 | protocol, PobEngine | consistent |
| T1 x T4 | T1: host chdirs to PoB dir; T4: report goes to the folder where the program was opened | GAP: original folder is lost -> R2 |
| T1 x T4 | T1: every write refused; T4: one file allowed | consistent, stated in T4 |
| T1 x T5 | same C file, Linux + Windows branches; T5 compiles it | consistent; Windows branch unbuilt until T5 (accepted) |
| T2 x T3 | loadBuild, Stats; swapped fixture made by make-fixture.lua in T3 | T3 modifies make-fixture.lua, not in its Files list -> R3 |
| T2 x T4 | savedStats/diffStats, bad_build | consistent |
| T3 x T4 | compareItem | consistent |
| T4 x T5 | --selftest and no-argument start | consistent |
| T1 self | tests vs code | consistent |
| T2 self | fixture saved by the same engine that checks it | round-trip only, not independent; independent evidence is the player's own build (Gerbang keputusan) |
| T3 self | deepEqual on calcFunc output vs mainOutput; constraint allows 0,01% | possible float noise -> R4 |
| T4 self | tests vs code | consistent |
| T5 self | tests vs code | consistent |

Ruling: R1 — stubs.lua exposes boot() used by bridge, make-fixture and selftest — avoids three copies of the start-up code — cheap to move later if wrong
Ruling: R2 — host also exposes host.startDir (folder where the program was opened) — T4 needs it for hasil-tes.txt — one extra field if unused
Ruling: R3 — T3 may modify scripts/make-fixture.lua to emit the swapped build — plan text says the file comes from it — none
Ruling: R4 — where a test compares calculated stats from two code paths, a helper with relative tolerance 0,0001 replaces deepEqual only if exact equality fails — matches the Global Constraint "Selisih yang diterima hanya pembulatan" — could hide a difference below 0,01%
Ruling: R5 — git init, .gitignore and the docs commit from Task 1 Step 1 were done by the controller — the workspace script needs a repo — none

## Progress
Ruling: R6 — test command is `npm test` (or `node --test 'tests/*.test.ts'`), not `node --test tests/` — the plan's form fails on Node 22.24 — none
Ruling: R7 — expected test counts in the plan are minimums; T1 added 4 tests (host.*, bad_request, failed start, zlib) — they cover required behaviour — slightly more test code
Task 1: implementer agent aea206c5c8cfc812a, commit 9c057d4, DONE; reviewer a7566841e9a7beee8 dispatched
Task 1: minor (deferred): bridge.lua:34 JSON parse runs outside xpcall; 200,000 nested '[' kills the engine — decode with pcall, answer bad_request
Task 1: minor (carried into Task 2 dispatch): no committed test for the `internal` error path
Ruling: R8 — finding the PoB folder (argument, appdata, program's own folder, ask the player) moves from selftest.lua to C in pobhost.c, incl. writing the "Path of Building tidak ditemukan" report and exit 3 — on Windows Lua itself is loaded from that folder, so Lua cannot search for it; bundling another LuaJIT would clash with PoB's lua-utf8.dll which links to lua51.dll — if wrong, the search has to move again, contained in one C function
Ruling: R9 — boot() refuses to start when `first.run` exists, with a clear message "open PoB once first" — a fresh install would otherwise trigger PoB's updater inside our process — if installers never create the file, one unused check
Ruling: R10 — messages a player can see in the self-test (host, boot, report) are Indonesian; developer/protocol messages stay English — Global Constraint on player text — wording only
Task 1: complete (commits b8ff370..9c057d4, review clean)
Task 2: implementer agent a9017f8a466ac08c8 (resumed once after a session restart), commit 0314967, DONE; review dispatched
Task 2: concern carried to Task 4 dispatch: a file without PlayerStat gives mismatches [] although nothing was compared -> must not be called "cocok"
Task 2: minor (deferred): memory grows to about 1.8 GB after 100 loads (garbage collected late); decide in stage 1
Task 2: minor (carried into Task 3 dispatch): make-fixture.lua hides PoB errors (runCallback instead of main:OnFrame, promptMsg unchecked)
Task 2: minor (deferred): build.test.ts:28 exact comparison of Life*1.05 is brittle if the fixture is regenerated
Task 2: minor (deferred): a NaN mismatch reads as {saved:0,current:0}
Task 2: minor (carried into Task 4 dispatch): unreadable saved values are skipped silently -> report how many stats were compared
Task 2: minor (carried into Task 4 dispatch): bad_build message from PoB's prompt has version line and "Press Enter/Escape" -> show own Indonesian text by code
Task 2: minor (deferred): clearing main.popups has no test
Task 2: complete (commits 9c057d4..0314967, review clean)
Task 3: implementer agent a0e0518a2e3380488, commit fdac034, DONE_WITH_CONCERNS; review dispatched
Ruling: R11 — where calcFunc cannot be right (pasted or displaced item grants a skill; main skill is the weapon's own default attack and the weapon type changes) `after` must come from really wearing the item in a freshly loaded build, then restoring the original — the spec calls invented numbers a failure and Task 3's own test demands "sama dengan benar-benar memakai item"; 0.5-1 s per slot stays inside the 3 s target — if wrong, extra complexity in api.lua that stage 1 could drop. Goes into the fix round with the review findings.
Task 3: deferred to stage 1: result does not say that a two-hander also takes off the shield (numbers are right)
Task 3: review of fdac034: needs fixes. Important: (A) granted skills not updated in `after`; (B) main skill moving to the other weapon set; (C) raised from Minor by controller after checking Exiled Exchange 2's parser: "You cannot use this item" line breaks parsing
Ruling: R12 — replaces R11: `after` always comes from really wearing the item in every slot, then reloading the original build; calcFunc, off-hand workaround and Full DPS fallback go — one method that is right by construction instead of three special cases; about 1 s for a two-slot item, inside the 3 s target — if real builds on the player's laptop turn out slower, stage 1 can bring calcFunc back for plain items (the self-test measures it)
Ruling: R13 — Finding B follows PoB's worn number (skill moves to the other weapon set) — "what PoB says when worn" is the one rule everywhere — a player may read it as the new weapon's own DPS; stage 1 should show which skill/weapon set the DPS is for
Ruling: R14 — the "include in Full DPS" tick is carried over when the new item grants the same skill — otherwise a clear upgrade shows as 0 — differs from literal PoB behaviour in that one case
Task 3: minor (deferred, stage 1): unmet level/attribute requirements not signalled
Task 3: note: reviewer's sweep of uniques was incomplete; no real player builds or passives checked yet
Ruling: R15 — a granted skill that moves to the new item keeps its support gems — the player can put the same supports back, and dropping them would make a better copy look worse — if the game removes them for good, `after` DPS is too high for that case until they are re-socketed
Task 3: carried to Task 5: memory grows to about 1.7 GB over 60 comparisons; run about 100 comparisons with PoB's own lua51.dll under Wine and lower the garbage-collection pause if needed
Task 3: fix round 1/5 (A, B, C addressed; 1 open — a granted skill that is neither main nor ticked loses its supports even when the identical item is pasted; commits fdac034..d2b91a7)
Ruling: R16 — every skill group that both the replaced and the new item grant moves to the new item, with supports, tick and on/off choice — the rule "pasting the identical item changes nothing" must hold — differs from literal PoB behaviour (PoB makes a fresh group); a disabled aura stays disabled
Task 3: minor (deferred): 3-second test could fail now and then on a slow machine
Task 3: fix round 2/5 (1 addressed, 0 open; commits d2b91a7..68d1afb)
Task 3: complete (commits 0314967..68d1afb, review clean)
Ruling: R17 — the self-test also runs one item check on the player's own first good build and reports its time — the 3 s target is unproven on a real build and laptop — a few seconds longer test
Ruling: R18 — the example build only counts as a failure when the installed PoB has the version that made it (0.28.1); with another version a difference is a note — later PoB releases change numbers legitimately, the player's own saved builds are the real evidence — a real engine fault on another version would show only in the player's builds
Ruling: R19 — a build file without readable saved numbers is reported as "tidak bisa dibandingkan", never "cocok"; each "cocok" says how many numbers were compared — "nothing compared" must not look like a match — wording only
Ruling: R20 — --selftest finds engine/lua/selftest.lua and reference.xml relative to the program file, and Task 4's tests assemble such a folder — same shape as the Windows package — none
Task 4: implementer agent a9c6fb1c8e9ad3bcd, commit e4d9522, DONE_WITH_CONCERNS (observations only); review dispatched
Task 4: review of e4d9522: needs fixes. Important: no report before Lua's first step; LULUS without any match; missing "send this" when Lua cannot load. Raised by controller: item check not judged; three places where a first-time player gets stuck
Ruling: R21 — third headline `HASIL: BELUM LENGKAP` (exit 4) when nothing failed but none of the player's own builds matched; LULUS now needs one own match — the headline then says exactly what the plan's gate asks; overrules the plan's "tetap LULUS" for no builds — one more word for the player to understand
Ruling: R22 — the example's item check is judged against stored values with PoB 0.28.1 only — stage 0 is about swapping one item and nothing else checks it on Windows — stored values must be refreshed when the example changes (a test enforces it)
Task 4: minor (deferred): "Memori Lua: sampai" is sampled only between steps
Task 4: minor (carried to Task 5): show the Windows build number (UTF-8 manifest needs 1903 or later)
Task 4: note: a dragged PoE1 PoB folder is accepted as PoB; report text for that case untested
Task 4: fix round 1/5 (5 addressed, 0 open; commits e4d9522..6dbca45)
Ruling: R23 — accept both implementer choices: lua51.dll also required on Linux in the self-test; a file dragged from the PoB folder counts as that folder — first keeps the check testable, second avoids a dead end for the player — none
Task 4: minor (carried to Task 5): "not one number matches" must ignore saved zeros (56 of 114 numbers are 0)
Task 4: minor (carried to Task 5): file dragged from a PoB directly in a drive root gives "C:"
Task 4: minor (deferred): host.home() only used by a test probe
Task 4: complete (commits 68d1afb..6dbca45, review clean)
Task 5: implementer agent a739dfeec63628d08 (resumed once after a restart), commit f07b1f5, DONE_WITH_CONCERNS (observations); review dispatched
Task 5: review of f07b1f5: needs fixes. Important: readme can lead to overwriting an own build; 60 s login limit not mentioned. Raised by controller: other player text, several items on the icon, manifest version
Task 5: note: installer name PathOfBuildingCommunity-PoE2-Setup.exe confirmed (primagames.com, conquestcapped.com); default folder in AppData\Roaming confirmed (advanceduninstaller.com)
Task 5: minor (deferred): with Microsoft's math library a rounded-down number could be 1 lower and give GAGAL; only the laptop can show it, the report has the details
Task 5: minor (deferred): slowest item check 3.2 s under Wine, just over the 3 s target; stage 1 should clean memory between checks
Task 5: fix round 1/5 (5 addressed, 0 open; commits f07b1f5..2659841)
Task 5: minor (deferred): BACA DULU "Don't Save" does not say a never-saved build is lost entirely
Task 5: minor (deferred): BACA DULU does not mention the "League:" dropdown ("All") when the character is not listed
Task 5: minor (deferred): notes say "simpan lagi", but PoB's Save button may be greyed out for an unchanged build
Task 5: minor (deferred): two .lua files dropped together from a PoB subfolder still close the window at once
Task 5: complete (commits 6dbca45..2659841, review clean)
Ruling: R24 — final whole-branch review runs on Opus, not on a costlier tier — the human did not ask for a costlier model — a sharper reviewer might have found more
Plan closing section "Gerbang keputusan": no command to run; it needs the player's own hasil-tes.txt
Final review of b8ff370..2659841: ready with fixes; 0 Critical, 2 Important (notes advise a greyed-out Save; rulings not in the repo). One fix wave sent to agent a739dfeec63628d08
Final fix wave: complete (commits 2659841..1e48639, re-review clean); 2c29928 adds one line to the decisions note
Verification by controller: npm test 85/85 at 2c29928
