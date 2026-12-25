-- What the engine can do. `api.methods` holds the methods of the JSON
-- protocol; each takes the `params` object of the request. To answer with a
-- specific error, raise a table: error({ code = "...", message = "..." }).

local json = require("dkjson")

local api = { methods = {} }

-- The numbers the app shows, under PoB's own names.
local STATS = {
	"Life", "EnergyShield",
	"FireResist", "ColdResist", "LightningResist", "ChaosResist",
	"PhysicalMaximumHitTaken", "FireMaximumHitTaken", "ColdMaximumHitTaken",
	"LightningMaximumHitTaken", "ChaosMaximumHitTaken",
	"CombinedDPS", "FullDPS",
}

-- The slots an item is compared in: the gear, without flasks, charms and jewels.
local GEAR_SLOTS = {
	["Weapon 1"] = true, ["Weapon 2"] = true,
	["Helmet"] = true, ["Body Armour"] = true, ["Gloves"] = true, ["Boots"] = true,
	["Amulet"] = true, ["Ring 1"] = true, ["Ring 2"] = true, ["Ring 3"] = true, ["Belt"] = true,
}

-- Largest relative difference that still counts as rounding.
local TOLERANCE = 0.0001

-- JSON has no infinity, but PoB does: with Chaos Inoculation the maximum chaos
-- hit is infinite. This stands in for it and still compares as the largest.
local INFINITE = 1e308

-- A value PoB does not have, or that is not a number, becomes 0.
local function toJsonNumber(value)
	if type(value) ~= "number" or value ~= value then
		return 0
	end
	return math.max(-INFINITE, math.min(INFINITE, value))
end

-- The numbers of STATS from one of PoB's output tables.
local function pickStats(output)
	local stats = {}
	for _, name in ipairs(STATS) do
		stats[name] = toJsonNumber(output[name])
	end
	return stats
end

local function badBuild(message)
	error({ code = "bad_build", message = message })
end

-- Returns the Build element of a PoB build file.
local function parseBuild(xml)
	local document, message = common.xml.ParseXML(xml)
	if not document then
		badBuild("broken XML: " .. message)
	end
	local root = document[1]
	if type(root) ~= "table" or root.elem ~= "PathOfBuilding2" then
		badBuild("not a build of Path of Building for PoE2")
	end
	for _, node in ipairs(root) do
		if type(node) == "table" and node.elem == "Build" then
			return node
		end
	end
	badBuild("the build has no Build element")
end

-- The numbers PoB wrote into the build file when it was saved.
function api.savedStats(xml)
	local stats = {}
	for _, node in ipairs(parseBuild(xml)) do
		if type(node) == "table" and node.elem == "PlayerStat" and node.attrib.stat then
			stats[node.attrib.stat] = tonumber(node.attrib.value)
		end
	end
	return stats
end

-- The numbers PoB calculates now, under the names it saves them with.
local function currentStats(build)
	local output = build.calcsTab.mainOutput
	local stats = {}
	for name, value in pairs(output) do
		stats[name] = value
	end
	for _, row in ipairs(build.displayStats) do
		if row.childStat and output[row.stat] then
			stats[row.stat .. row.childStat] = output[row.stat][row.childStat]
		end
	end
	return stats
end

local function isSame(a, b)
	if a == b or (a ~= a and b ~= b) then
		return true
	end
	-- The division makes this false when one of the two is infinite or not a number.
	return math.abs(a - b) / math.max(math.abs(a), math.abs(b)) <= TOLERANCE
end

-- The saved stats that differ by more than rounding from the current ones.
function api.diffStats(saved, current)
	local differences = {}
	for stat, savedValue in pairsSortByKey(saved) do
		local currentValue = tonumber(current[stat]) or 0
		if not isSame(savedValue, currentValue) then
			table.insert(differences, {
				stat = stat,
				saved = toJsonNumber(savedValue),
				current = toJsonNumber(currentValue),
			})
		end
	end
	return differences
end

-- Opens a build in PoB and lets PoB calculate it.
local function openBuild(xml)
	-- PoB keeps parts of the previous build and trips over them when that one
	-- failed to load. So every build gets a new build screen, and what PoB
	-- keeps elsewhere is cleared.
	main.modes["BUILD"] = LoadModule("Modules/Build")
	main.popups = {}
	launch.promptMsg = nil
	wipeGlobalCache()

	main:SetMode("BUILD", false, "", xml)
	-- Not through runCallback("OnFrame"), which hides errors inside PoB.
	main:OnFrame()

	-- PoB reports a build it cannot open on the screen: as an error message,
	-- or as a popup in front of the build list or of a build without a version.
	local build = main.modes["BUILD"]
	if launch.promptMsg then
		badBuild(StripEscapes(launch.promptMsg))
	elseif main.mode ~= "BUILD" or not build.targetVersion then
		local popup = main.popups[1]
		badBuild("PoB cannot open this build" .. (popup and ": " .. popup.title or ""))
	end
	return build
end

-- The build that items are compared with and the file it came from: { build, xml }.
-- Nil after a load that failed; PoB itself always has some build open, if only an empty one.
local loaded

function api.loadBuild(xml)
	loaded = nil
	local saved = api.savedStats(xml)
	local build = openBuild(xml)

	-- Without a skill PoB calculates a bare punch, which is in no socket group.
	local mainSkill = build.calcsTab.mainEnv.player.mainSkill
	local mainSkillName = mainSkill.socketGroup and build.calcsTab.calcs.getActiveSkillDisplayName(mainSkill)
	local info = {
		className = build.spec.curClassName,
		ascendClassName = build.spec.curAscendClassName,
		level = build.characterLevel,
		mainSkill = mainSkillName or json.null,
		stats = pickStats(build.calcsTab.mainOutput),
		mismatches = api.diffStats(saved, currentStats(build)),
	}
	loaded = { build = build, xml = xml }
	return info
end

-- Makes a PoB item from the text that the game or PoB copies.
local function parseItem(text)
	-- The game adds this section when the character does not meet the requirements.
	-- PoB would take the line for the name of the item.
	text = text:gsub("\nYou cannot use this item%. Its stats will be ignored[ \r]*\n%-*[ \r]*\n?", "\n", 1)
	local header = text:gsub("^%s*Item Class:[^\n]*", "")
	if not header:find("^%s*Rarity: %a") then
		error({ code = "not_an_item", message = "the text does not start like a copied item" })
	end
	-- As it is: PoB's own paste would also copy the runes of the worn item.
	local item = new("Item"):Item(text)
	if not item.base then
		error({ code = "unknown_base", message = "PoB does not know the base of this item: " .. item.name })
	end
	return item
end

-- The stat lines that PoB does not fully understand. It leaves these out of its numbers.
local function unreadLines(item)
	local lines = {}
	for _, modLines in ipairs({ item.enchantModLines, item.runeModLines, item.implicitModLines, item.explicitModLines }) do
		for _, modLine in ipairs(modLines) do
			if modLine.extra then
				table.insert(lines, modLine.line)
			end
		end
	end
	return lines
end

-- The names of the gear slots the item fits, chosen like PoB does for its item tooltip:
-- of the weapon slots only those of the weapon set that the main skill uses.
local function slotsFor(build, item)
	local slotNames = {}
	for _, slot in ipairs(build.itemsTab.orderedSlots) do
		local isUsed
		if slot.weaponSet then
			isUsed = slot.weaponSet == build.calcsTab.mainEnv.weaponSet
		else
			isUsed = slot.shown()
		end
		if isUsed and GEAR_SLOTS[baseWeaponSlotName(slot.slotName)]
			and build.itemsTab:IsItemValidForSlot(item, slot.slotName) then
			table.insert(slotNames, slot.slotName)
		end
	end
	return slotNames
end

-- PoB makes a new group for a skill that a new item grants, and removes the group of the old
-- item. The main skill and the Full DPS tick would be lost, even when both items grant the same
-- skill. So a group that has one of these moves to the new item, as it is.
local function moveSkillGroups(build, slotName, oldItem, newItem)
	for index, group in ipairs(build.skillsTab.socketGroupList) do
		local isChosen = group.includeInFullDPS or index == build.mainSocketGroup
		if isChosen and group.sourceItem == oldItem and group.slot == slotName then
			for _, skill in ipairs(newItem.grantedSkills) do
				if skill.skillId == group.gemList[1].skillId then
					group.source = skill.source -- This is how PoB finds the group of an item.
				end
			end
		end
	end
end

-- Puts the item on like PoB's own list of a slot does, and returns the numbers of the build then.
-- PoB takes off what cannot be worn next to it, and updates the skills that items grant.
local function wear(build, item, slotName)
	local itemsTab = build.itemsTab
	local slot = itemsTab.slots[slotName]
	local oldItem = itemsTab.items[slot.selItemId]
	itemsTab:AddItem(item, true)
	if oldItem then
		moveSkillGroups(build, slotName, oldItem, item)
	end
	slot:SetSelItemId(item.id)
	itemsTab:PopulateSlots()
	build.buildFlag = true
	main:OnFrame()
	if launch.promptMsg then
		error(StripEscapes(launch.promptMsg), 0)
	end
	return pickStats(build.calcsTab.mainOutput)
end

-- Compares an item, as text, with what the build wears in every slot it fits.
-- The build is the same afterwards, or no longer loaded when PoB cannot open it again.
function api.compareItem(text)
	if not loaded then
		error({ code = "no_build", message = "load a build first" })
	end
	local item = parseItem(text)
	local before = pickStats(loaded.build.calcsTab.mainOutput)
	local slots = {}
	for _, slotName in ipairs(slotsFor(loaded.build, item)) do
		local build, xml = loaded.build, loaded.xml
		local itemsTab = build.itemsTab
		local worn = itemsTab.items[itemsTab.slots[slotName].selItemId]

		loaded = nil
		local ok, after = pcall(wear, build, parseItem(text), slotName)
		loaded = { build = openBuild(xml), xml = xml }
		if not ok then
			error(after, 0)
		end
		table.insert(slots, {
			slot = slotName,
			replaces = worn and worn.name or json.null,
			before = before,
			after = after,
		})
	end
	return {
		itemName = item.name,
		quality = item.quality or 0,
		slots = slots,
		unread = unreadLines(item),
	}
end

function api.methods.hello()
	return { pobVersion = launch.versionNumber, treeVersion = latestTreeVersion }
end

function api.methods.loadBuild(params)
	if type(params.xml) ~= "string" then
		error({ code = "bad_request", message = "xml must be a string" })
	end
	return api.loadBuild(params.xml)
end

function api.methods.compareItem(params)
	if type(params.text) ~= "string" then
		error({ code = "bad_request", message = "text must be a string" })
	end
	return api.compareItem(params.text)
end

return api
