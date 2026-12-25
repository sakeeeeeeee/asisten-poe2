-- Creates the example builds for the tests and prints one as a PoB build file, or prints the
-- numbers that the first one gets with another ring.
-- Usage: .dev/bin/pobhost .dev/pob-installed scripts/make-fixture.lua > tests/fixtures/reference.xml
--        .dev/bin/pobhost .dev/pob-installed scripts/make-fixture.lua ring-swapped > tests/fixtures/reference-ring-swapped.xml
--        .dev/bin/pobhost .dev/pob-installed scripts/make-fixture.lua item-check > tests/fixtures/reference.json
local variant = ...
dofile(host.scriptDir .. "/../engine/lua/stubs.lua").boot()

-- The elemental resistances stay well below the 75% cap, so that more
-- resistance on an item always shows in the results.
local items = {
	["Weapon 1"] = [[
		Rarity: Rare
		Storm Pillar
		Barbarous Quarterstaff
		Quality: 10
		62% increased Physical Damage
		Adds 7 to 124 Lightning Damage
		15% increased Attack Speed
		+22 to Dexterity
	]],
	["Helmet"] = [[
		Rarity: Rare
		Raven Veil
		Oak Mask
		+58 to maximum Life
		+27% to Fire Resistance
		+21% to Cold Resistance
	]],
	["Body Armour"] = [[
		Rarity: Rare
		Dusk Shelter
		Ascetic Garb
		45% increased Evasion and Energy Shield
		+84 to maximum Life
		+30% to Lightning Resistance
		+13% to Chaos Resistance
	]],
	["Ring 1"] = [[
		Rarity: Rare
		Ember Loop
		Ruby Ring
		Implicits: 1
		+25% to Fire Resistance
		Adds 5 to 9 Fire damage to Attacks
		+31 to maximum Life
		+24% to Lightning Resistance
	]],
	["Ring 2"] = [[
		Rarity: Rare
		Frost Band
		Sapphire Ring
		Implicits: 1
		+26% to Cold Resistance
		+120 to Accuracy Rating
		+17 to Intelligence
		+22% to Fire Resistance
	]],
	["Belt"] = [[
		Rarity: Rare
		Gale Cord
		Heavy Belt
		Implicits: 2
		Has 1 Charm Slot
		25% increased Stun Threshold
		+67 to maximum Life
		+19 to Strength
		+23% to Cold Resistance
		+20% to Lightning Resistance
	]],
}

if variant == "ring-swapped" then
	-- The same ring as ringFire30 in tests/fixtures/items.ts.
	items["Ring 1"] = [[
		Rarity: Rare
		Cinder Coil
		Iron Ring
		Implicits: 1
		Adds 1 to 4 Physical Damage to Attacks
		+30% to Fire Resistance
	]]
elseif variant and variant ~= "item-check" then
	error("unknown variant: " .. variant, 0)
end

-- Lets PoB calculate. Not through runCallback("OnFrame"), which hides errors inside PoB.
local function runFrame()
	main:OnFrame()
	if launch.promptMsg then
		error(StripEscapes(launch.promptMsg), 0)
	end
end

main:SetMode("BUILD", false, "")
runFrame()
local build = main.modes["BUILD"]

build.characterLevel = 60
build.characterLevelAutoMode = false
build.spec:SelectClass(build.spec.tree.classNameMap["Monk"])
build.configTab:BuildModList()

for slotName, text in pairsSortByKey(items) do
	local item = new("Item"):Item(text)
	build.itemsTab:AddItem(item, true)
	build.itemsTab.slots[slotName]:SetSelItemId(item.id)
end
build.itemsTab:PopulateSlots()

build.skillsTab:PasteSocketGroup("Ice Strike 13/0  1")
build.skillsTab.socketGroupList[1].includeInFullDPS = true

build.buildFlag = true
runFrame()

local xml = build:SaveDB("reference.xml")
if variant ~= "item-check" then
	io.stdout:write(xml)
	return
end

local api = dofile(host.scriptDir .. "/../engine/lua/api.lua")
-- ringFire30 in tests/fixtures/items.ts, like the game copies it.
local ring = [[
Item Class: Rings
Rarity: Rare
Cinder Coil
Iron Ring
--------
Item Level: 41
--------
Adds 1 to 4 Physical Damage to Attacks (implicit)
--------
+30% to Fire Resistance
]]
local expected = { pobVersion = launch.versionNumber, item = ring, after = {} }
local keyOrder = { "pobVersion", "item", "after", "Ring 1", "Ring 2" }
for stat in pairsSortByKey(api.loadBuild(xml).stats) do
	table.insert(keyOrder, stat)
end
for _, slot in ipairs(api.compareItem(ring).slots) do
	expected.after[slot.slot] = slot.after
end
io.stdout:write(require("dkjson").encode(expected, { indent = true, keyorder = keyOrder }), "\n")
