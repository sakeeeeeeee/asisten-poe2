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

local RESISTS = { "Fire", "Cold", "Lightning", "Chaos" }
local ATTRIBUTES = { "Str", "Dex", "Int" }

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

-- The most that each resistance can be, under the name of its element.
local function pickResistCaps(output)
	local caps = {}
	for _, name in ipairs(RESISTS) do
		caps[name] = toJsonNumber(output[name .. "Resist"]) + toJsonNumber(output["Missing" .. name .. "Resist"])
	end
	return caps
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

-- ---- Skills -----------------------------------------------------------------

-- Lets PoB calculate the build again after a change.
local function recalculate(build)
	build.buildFlag = true
	main:OnFrame()
	if launch.promptMsg then
		error(StripEscapes(launch.promptMsg), 0)
	end
end

-- All skills of the build in PoB's order. `nth` tells skills with the same name apart, because
-- their positions change when the player imports the character again.
local function listSkills(build)
	local skills, seen = {}, {}
	for groupIndex, group in ipairs(build.skillsTab.socketGroupList) do
		for activeIndex, activeSkill in ipairs(group.displaySkillList or {}) do
			local name = build.calcsTab.calcs.getActiveSkillDisplayName(activeSkill)
			seen[name] = (seen[name] or 0) + 1
			table.insert(skills, {
				name = name,
				nth = seen[name],
				inFullDps = group.enabled and group.includeInFullDPS and true or false,
				groupIndex = groupIndex,
				activeIndex = activeIndex,
			})
		end
	end
	return skills
end

-- What the file chooses: the main skill, or Full DPS when the player ticked several skill groups.
local function fileSkill(build, skills)
	local tickedGroups = {}
	for _, skill in ipairs(skills) do
		if skill.inFullDps then
			tickedGroups[skill.groupIndex] = true
		end
	end
	local first = next(tickedGroups)
	if first and next(tickedGroups, first) then
		return { kind = "full" }
	end
	local group = build.skillsTab.socketGroupList[build.mainSocketGroup]
	for _, skill in ipairs(skills) do
		if skill.groupIndex == build.mainSocketGroup and skill.activeIndex == (group.mainActiveSkill or 1) then
			return { kind = "skill", name = skill.name, nth = skill.nth }
		end
	end
end

local function selectSkill(build, skill)
	build.mainSocketGroup = skill.groupIndex
	build.skillsTab.socketGroupList[skill.groupIndex].mainActiveSkill = skill.activeIndex
	recalculate(build)
end

-- Makes PoB calculate for the chosen skill. Returns false when the build does not have it.
local function applySkill(build, choice)
	for _, skill in ipairs(listSkills(build)) do
		if choice.kind == "full" then
			if skill.inFullDps then
				return true
			end
		elseif skill.name == choice.name and skill.nth == choice.nth then
			selectSkill(build, skill)
			return true
		end
	end
	return false
end

-- The damage per second that the app shows and compares. Without a number in PoB it is null, but
-- a skill that cannot be used now, for example with the wrong weapon, has 0.
local function pickDps(build, isFull)
	local output = build.calcsTab.mainOutput
	local minion = output.Minion
	local dps = { kind = "skill", value = toJsonNumber(output.CombinedDPS) }
	if isFull then
		dps = { kind = "full", value = toJsonNumber(output.FullDPS) }
	elseif minion and dps.value == 0 then
		dps = { kind = "minion", value = toJsonNumber(minion.CombinedDPS) }
	end
	if dps.value == 0 and not build.calcsTab.mainEnv.player.mainSkill.activeEffect.statSet.skillFlags.disable then
		dps.value = json.null
	end
	return dps
end

-- ---- The enemy ----------------------------------------------------------------

-- What the app calls an enemy of the level of the character, and PoB's name for its kind.
local ENEMIES = { monster = "None", boss = "Boss" }

-- What the player can fill in about the enemy in PoB. It belongs to the enemy that was chosen there.
local function isAboutEnemy(name)
	return name:match("^enemy%a*Level$") or name:match("^enemy%a*Resist$") or name:match("^enemy%a*Damage$") or name:match("^enemy%a*Pen$")
		or name == "enemyArmour" or name == "enemyEvasion" or name == "enemySpeed" or name == "enemyCritChance" or name == "enemyPhysicalOverwhelm"
end

-- Lets PoB calculate against another enemy than the one in the build file. level: nil for that of the character.
local function applyEnemy(build, enemy, level)
	local set = build.configTab.configSets[build.configTab.activeConfigSetId]
	for _, values in ipairs({ set.input, set.placeholder }) do
		for name in pairs(copyTable(values, true)) do
			if isAboutEnemy(name) then
				values[name] = nil
			end
		end
	end
	set.input.enemyIsBoss = ENEMIES[enemy]
	set.input.enemyLevel = level
	-- The first time PoB finds out what this enemy is like, and the second time it uses all of that.
	build.configTab:BuildModList()
	build.configTab:BuildModList()
	recalculate(build)
end

local function describeEnemy(build)
	local env, total = build.calcsTab.mainEnv, 0
	for _, element in ipairs({ "Fire", "Cold", "Lightning" }) do
		total = total + env.enemyDB:Sum("BASE", nil, element .. "Resist", "ElementalResist")
	end
	return { kind = build.configTab.configSets[build.configTab.activeConfigSetId].input.enemyIsBoss or "Pinnacle", level = env.enemyLevel, resist = round(total / 3) }
end

-- ---- Builds -----------------------------------------------------------------

-- The build that items are compared with: { build, xml, skill, enemy, isFull, shelf, bases }. `skill` and
-- `enemy` are the choices that replace those in the file, or nil. `shelf` and `bases` belong to craft.lua.
-- Nil after a load that failed; PoB itself always has some build open, if only an empty one.
local loaded

-- Opens the same build again, in the state it had after api.loadBuild.
local function reload(previous)
	local build = openBuild(previous.xml)
	if previous.skill then
		applySkill(build, previous.skill)
	end
	if previous.enemy then
		applyEnemy(build, previous.enemy)
	end
	return { build = build, xml = previous.xml, skill = previous.skill, enemy = previous.enemy, isFull = previous.isFull,
		shelf = previous.shelf, bases = previous.bases }
end

-- The stat lines that PoB does not fully understand. It leaves these out of its numbers.
-- The text of a line. Some keep the range of the mod, and apart from it where in the range this item is.
local function lineText(modLine)
	return modLine.range and itemLib.applyRange(modLine.line, modLine.range, modLine.valueScalar, modLine.corruptedRange) or modLine.line
end

local function unreadLines(item)
	local lines = {}
	for _, modLines in ipairs({ item.enchantModLines, item.runeModLines, item.implicitModLines, item.explicitModLines }) do
		for _, modLine in ipairs(modLines) do
			if modLine.extra then
				table.insert(lines, lineText(modLine))
			end
		end
	end
	return lines
end

-- The items that the character wears, in PoB's order, with both weapon sets: { slot, item }.
local function wornItems(build)
	local worn = {}
	for _, slot in ipairs(build.itemsTab.orderedSlots) do
		local item = build.itemsTab.items[slot.selItemId]
		if item and GEAR_SLOTS[baseWeaponSlotName(slot.slotName)] and (slot.weaponSet or slot.shown()) then
			table.insert(worn, { slot = slot.slotName, item = item })
		end
	end
	return worn
end

local function listGear(build)
	local gear = {}
	for _, worn in ipairs(wornItems(build)) do
		local runes = setmetatable({}, { __jsontype = "array" })
		for _, name in ipairs(worn.item.runes or {}) do
			if name ~= "None" then
				table.insert(runes, name)
			end
		end
		table.insert(gear, { slot = worn.slot, name = worn.item.name, rarity = worn.item.rarity, runes = runes, unread = unreadLines(worn.item) })
	end
	return gear
end

-- The support gems next to the main skill.
local function listSupports(build)
	local group, names = build.skillsTab.socketGroupList[build.mainSocketGroup], setmetatable({}, { __jsontype = "array" })
	for _, gem in ipairs(group and group.gemList or {}) do
		if gem.gemData and gem.gemData.grantedEffect.support then
			table.insert(names, gem.gemData.name)
		end
	end
	return names
end

-- The names of the gear slots that are in use: of the weapon slots only those of the weapon set that
-- the main skill uses, like in PoB's item tooltip.
local function usedSlots(build)
	local slotNames = {}
	for _, slot in ipairs(build.itemsTab.orderedSlots) do
		local isUsed
		if slot.weaponSet then
			isUsed = slot.weaponSet == build.calcsTab.mainEnv.weaponSet
		else
			isUsed = slot.shown()
		end
		if isUsed and GEAR_SLOTS[baseWeaponSlotName(slot.slotName)] then
			table.insert(slotNames, slot.slotName)
		end
	end
	return slotNames
end

-- Whether the boots have it, because it does not count in the value of an item.
local function hasMovementSpeed(build)
	local boots = build.itemsTab.items[build.itemsTab.slots["Boots"].selItemId]
	for _, modLines in ipairs(boots and { boots.explicitModLines, boots.implicitModLines, boots.enchantModLines } or {}) do
		for _, modLine in ipairs(modLines) do
			if modLine.line:match("increased Movement Speed") and boots:CheckModLineVariant(modLine) then
				return true
			end
		end
	end
	return false
end

-- Where the character can wear something. An empty weapon slot is left out: what fits there depends on
-- the other hand and on the skill.
local function listSlots(build)
	local slotNames = setmetatable({}, { __jsontype = "array" })
	for _, slotName in ipairs(usedSlots(build)) do
		if not slotName:match("^Weapon") or build.itemsTab.items[build.itemsTab.slots[slotName].selItemId] then
			table.insert(slotNames, slotName)
		end
	end
	return slotNames
end

-- The act that the resistances are calculated for: every act takes 10% off, and 7 is the end of the game. guess: where
-- a character with these passives usually is. PoB takes its guess when it imports a character.
local function describeAct(build)
	build:EstimatePlayerProgress()
	local penalty = build.configTab.configSets[build.configTab.activeConfigSetId].input.resistancePenalty or -60
	return round(-penalty / 10) + 1, build.Act or 1
end

-- The passive points that the passives cost, like PoB counts them for the level that it guesses: a passive that is taken for
-- one weapon set costs a point only when that set has more of them than the others.
local function spentPoints(build)
	local used, _, _, _, set1, set2, set3 = build.spec:CountAllocNodes()
	local output = build.calcsTab.mainOutput
	return used - (set1 + set2 + set3 - math.max(set1, set2, set3)) - (output and output.ExtraPoints or 0)
end

-- About the DPS that the game shows with the skill. It leaves out what the enemy stops: checked in the game with three
-- skills on 27 Dec 2026. Null where that is not known: when attacks can miss, for minions, and for Full DPS.
local function panelDps(build, isFull)
	if isFull or pickDps(build, false).kind ~= "skill" then
		return json.null
	end
	local calcs = build.calcsTab.calcs
	local env = calcs.initEnv(build, "CALCULATOR")
	for _, stat in ipairs({ "Armour", "PhysicalResist", "FireResist", "ColdResist", "LightningResist", "ChaosResist" }) do
		env.enemyDB:NewMod(stat, "OVERRIDE", 0, "Asisten PoE2")
	end
	calcs.perform(env, true)
	local output = env.player.output
	local hands = { output, output.MainHand or {}, output.OffHand or {} }
	for _, hand in ipairs(hands) do
		if (hand.HitChance or 100) < 100 then
			return json.null
		end
	end
	local value = toJsonNumber(output.TotalDPS)
	return type(value) == "number" and value > 0 and value or json.null
end

-- choice: the skill to calculate for, or nil for the one in the file.
-- The passives that took a point.
local function listTaken(build)
	local taken = setmetatable({}, { __jsontype = "array" })
	for id, node in pairsSortByKey(build.spec.allocNodes) do
		if node.type ~= "ClassStart" and node.type ~= "AscendClassStart" and not node.isFreeAllocate and not node.isQuestReward then
			table.insert(taken, id)
		end
	end
	return taken
end

function api.loadBuild(xml, choice, enemy)
	loaded = nil
	local saved = api.savedStats(xml)
	local build = openBuild(xml)
	local mismatches = api.diffStats(saved, currentStats(build))
	local inFile = fileSkill(build, listSkills(build))
	local found = not choice or applySkill(build, choice)
	if not found then
		choice = nil
	end
	local isFull = (choice or inFile or {}).kind == "full"
	local fileEnemy = describeEnemy(build)
	if enemy then
		applyEnemy(build, enemy)
	end

	local skills = {}
	for _, skill in ipairs(listSkills(build)) do
		table.insert(skills, { name = skill.name, nth = skill.nth, inFullDps = skill.inFullDps })
	end
	-- Without a skill PoB calculates a bare punch, which is in no socket group.
	local mainSkill = build.calcsTab.mainEnv.player.mainSkill
	local mainSkillName = mainSkill.socketGroup and build.calcsTab.calcs.getActiveSkillDisplayName(mainSkill)
	local output = build.calcsTab.mainOutput
	local act, actGuess = describeAct(build)
	local info = {
		className = build.spec.curClassName,
		ascendClassName = build.spec.curAscendClassName,
		level = build.characterLevel,
		act = act,
		actGuess = actGuess,
		mainSkill = mainSkillName or json.null,
		fileSkill = inFile or json.null,
		skillFound = found,
		skills = skills,
		dps = pickDps(build, isFull),
		panelDps = panelDps(build, isFull),
		stats = pickStats(output),
		resistCaps = pickResistCaps(output),
		attributes = { Str = toJsonNumber(output.Str), Dex = toJsonNumber(output.Dex), Int = toJsonNumber(output.Int) },
		gear = listGear(build),
		slots = listSlots(build),
		hasMovementSpeed = hasMovementSpeed(build),
		passivePoints = (build.spec:CountAllocNodes()),
		spentPoints = spentPoints(build),
		passives = listTaken(build),
		gems = listSupports(build),
		league = build.importTab and build.importTab.lastLeague or json.null,
		realm = build.importTab and build.importTab.lastRealm or json.null,
		enemy = describeEnemy(build),
		fileEnemy = fileEnemy,
		mismatches = mismatches,
	}
	loaded = { build = build, xml = xml, skill = choice, enemy = enemy, isFull = isFull }
	return info
end

-- The damage of every skill of the loaded build, for choosing the main skill.
function api.skillDps()
	if not loaded then
		error({ code = "no_build", message = "load a build first" })
	end
	local previous = loaded
	loaded = nil
	local result = {}
	for _, skill in ipairs(listSkills(previous.build)) do
		selectSkill(previous.build, skill)
		table.insert(result, { name = skill.name, nth = skill.nth, dps = pickDps(previous.build, false) })
	end
	loaded = reload(previous)
	return result
end

-- ---- Items ------------------------------------------------------------------

local function countRunes(item)
	local count = 0
	for _, name in ipairs(item.runes or {}) do
		count = count + (name ~= "None" and 1 or 0)
	end
	return count
end

-- The item of a text on which the game wrote that it needs this level. For more than one rune the game only
-- writes the sum, and PoB takes two equal ones for a weaker and a stronger one, which would need a higher level.
-- So PoB now only gets to choose from the runes that do not need more than what is written.
local function withRunesOfLevel(text, item, level)
	local all, allowed = data.itemMods.Runes, {}
	for name, kinds in pairs(all) do
		local needs = 0
		for _, kind in pairs(kinds) do
			needs = math.max(needs, kind.levelReq or 0)
		end
		if needs <= level then
			allowed[name] = kinds
		end
	end
	data.itemMods.Runes = allowed
	local ok, other = pcall(function()
		return new("Item"):Item(text)
	end)
	data.itemMods.Runes = all
	if ok and other.base and countRunes(other) == countRunes(item) then
		item = other
	end
	item.requirements.level = level
	return item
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
	local stated = tonumber(text:match("\nRequires:? Level (%d+)"))
	if stated and (item.requirements.level or 0) > stated then
		return withRunesOfLevel(text, item, stated)
	end
	return item
end

-- The names of those slots that the item fits.
local function slotsFor(build, item)
	local slotNames = {}
	for _, slotName in ipairs(usedSlots(build)) do
		if build.itemsTab:IsItemValidForSlot(item, slotName) then
			table.insert(slotNames, slotName)
		end
	end
	return slotNames
end

-- PoB makes a new group for a skill that a new item grants, and removes the group of the old
-- item with all that the player chose for it: the supports, the Full DPS tick, on or off, and
-- whether it is the main skill. So when both items grant the same skill, the group of the old
-- item moves to the new one. Each skill takes one group, like in PoB.
local function moveSkillGroups(build, slotName, oldItem, newItem)
	for _, skill in ipairs(newItem.grantedSkills) do
		for _, group in ipairs(build.skillsTab.socketGroupList) do
			if group.sourceItem == oldItem and group.slot == slotName and group.gemList[1].skillId == skill.skillId then
				group.source = skill.source -- This is how PoB finds the group of an item.
				break
			end
		end
	end
end

-- Puts the item on like PoB's own list of a slot does.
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
	recalculate(build)
end

-- The attribute requirements that the character does not meet. PoB's own output only names the
-- highest one, so this looks at every slot. `place` is the slot, or "gem".
-- output: of the build now, or of a calculation with other items. replaced: those items, by slot.
local function unmetAttributes(build, output, replaced)
	local unmet = {}
	for _, attribute in ipairs(ATTRIBUTES) do
		local has = toJsonNumber(output[attribute])
		local highest = toJsonNumber(output["Req" .. attribute])
		-- Nothing counts above the highest: PoB then lets the character ignore that requirement.
		if highest > has then
			for _, slot in ipairs(build.itemsTab.orderedSlots) do
				local item = replaced[slot.slotName] or build.itemsTab.items[slot.selItemId]
				local needs = item and output[attribute .. "RequirementsOn" .. slot.slotName]
				if needs and needs > has and needs <= highest then
					table.insert(unmet, { what = attribute, needs = needs, has = has, item = item.name, place = slot.slotName })
				end
			end
			local source = output["Req" .. attribute .. "Item"]
			if source and source.source ~= "Item" then
				local name = source.sourceGem and source.sourceGem.nameSpec or "Support Gems"
				table.insert(unmet, { what = attribute, needs = highest, has = has, item = name, place = "gem" })
			end
		end
	end
	return unmet
end

-- The part of `describe` that only needs the numbers of PoB.
local function describeOutput(build, output, replaced)
	return {
		stats = pickStats(output),
		resistCaps = pickResistCaps(output),
		unmet = unmetAttributes(build, output, replaced),
		weaponSet = build.calcsTab.mainEnv.weaponSet or 1,
		mana = toJsonNumber(output.Mana),
	}
end

-- What a comparison reports about the build at one moment.
local function describe(build, isFull)
	local mainSkill = build.calcsTab.mainEnv.player.mainSkill
	local worn = {}
	for _, slot in ipairs(build.itemsTab.orderedSlots) do
		local item = build.itemsTab.items[slot.selItemId]
		if item and GEAR_SLOTS[baseWeaponSlotName(slot.slotName)] then
			table.insert(worn, { slot = slot.slotName, name = item.name })
		end
	end
	local now = describeOutput(build, build.calcsTab.mainOutput, {})
	now.dps = pickDps(build, isFull)
	now.skillBlocked = mainSkill.activeEffect.statSet.skillFlags.disable and (mainSkill.disableReason or "disabled") or nil
	now.worn = worn
	return now
end

-- What the character lacks for the item in this slot, and what other gear and gems lack because of it.
local function newlyUnmet(build, item, slotName, before, after)
	local unmet = {}
	if (item.requirements.level or 0) > build.characterLevel then
		table.insert(unmet, { what = "level", needs = item.requirements.level, has = build.characterLevel, item = item.name })
	end
	local known = {}
	for _, entry in ipairs(before.unmet) do
		known[entry.what .. entry.place] = entry.place ~= slotName
	end
	for _, entry in ipairs(after.unmet) do
		if not known[entry.what .. entry.place] then
			table.insert(unmet, { what = entry.what, needs = entry.needs, has = entry.has, item = entry.item })
		end
	end
	return unmet
end

-- The other gear that comes off when the item goes into this slot.
local function takenOff(slotName, before, after)
	local stays = {}
	for _, entry in ipairs(after.worn) do
		stays[entry.slot] = true
	end
	local names = {}
	for _, entry in ipairs(before.worn) do
		if entry.slot ~= slotName and not stays[entry.slot] then
			table.insert(names, entry.name)
		end
	end
	return names
end

-- Gives the new item what the player could still add to it to be on a par with the worn one: its
-- quality, and its runes in sockets that the new item already has. Returns what was added, or nil.
local function matchWorn(build, item, worn)
	if not worn or item.corrupted or item.mirrored or item.sanctified then
		return
	end
	local added = { quality = json.null, runes = {} }

	local fits = {}
	for _, rune in ipairs(build.itemsTab:GetValidRunesForItem(item)) do
		fits[rune.name] = true
	end
	local runes = {}
	for _, name in ipairs(worn.runes) do
		if name ~= "None" and fits[name] then
			table.insert(runes, name)
		end
	end
	for i = 1, item.itemSocketCount do
		if (item.runes[i] or "None") == "None" then
			item.runes[i] = table.remove(runes, 1) or "None"
			if item.runes[i] ~= "None" then
				table.insert(added.runes, item.runes[i])
			end
		end
	end
	if added.runes[1] then
		item:UpdateRunes()
		item:BuildAndParseRaw()
	end

	local quality = math.min(worn.quality or 0, tonumber(item.base.quality) or 0)
	if quality > (item.quality or 0) then
		item.quality = quality
		item:BuildModList()
		added.quality = quality
	end
	if added.runes[1] or added.quality ~= json.null then
		return added
	end
end

-- The difference that an item makes in one slot. before, after: from `describe` or `describeOutput`.
local function compare(build, item, slotName, before, after)
	return {
		before = before.stats,
		after = after.stats,
		dps = { before = before.dps, after = after.dps },
		resistCaps = { before = before.resistCaps, after = after.resistCaps },
		unmet = setmetatable(newlyUnmet(build, item, slotName, before, after), { __jsontype = "array" }),
		skillBlocked = after.skillBlocked or json.null,
		mana = { before = before.mana, after = after.mana },
		weaponSet = { before = before.weaponSet, after = after.weaponSet },
	}
end

-- Puts on the item that `makeItem(build)` returns, and opens the build again afterwards.
-- The build is the same then, or no longer loaded when PoB cannot open it again.
local function tryOn(slotName, makeItem)
	local previous = loaded
	local build = previous.build
	loaded = nil
	local ok, result = pcall(function()
		local before = describe(build, previous.isFull)
		local item = makeItem(build)
		wear(build, item, slotName)
		local after = describe(build, previous.isFull)
		local result = compare(build, item, slotName, before, after)
		result.alsoRemoves = takenOff(slotName, before, after)
		return result
	end)
	loaded = reload(previous)
	if not ok then
		error(result, 0)
	end
	return result
end

-- Compares an item, as text, with what the build wears in every slot it fits.
-- isMatched: compare the item as it would be with the quality and runes of the worn one.
-- Filled at the end of this file: what the other files share with this one.
local core

-- To put an item on takes a second for a character with much on it, and it can have a dozen sockets.
local MOST_SOCKETS = 3

-- How good the character is with this jewel in the socket, to find the best sockets: only the order counts.
local function rateSocket(build, isFull, item, slotName)
	local before = build.calcsTab.mainOutput
	local after = build.calcsTab:GetMiscCalculator()({ repSlotName = slotName, repItem = item }, isFull)
	local function ratio(was, is)
		return type(was) == "number" and type(is) == "number" and was > 0 and math.min(is / was, 10) or 1
	end
	local hits = 0
	for _, damageType in ipairs({ "Physical", "Fire", "Cold", "Lightning", "Chaos" }) do
		local stat = damageType .. "MaximumHitTaken"
		hits = hits + ratio(toJsonNumber(before[stat]), toJsonNumber(after[stat])) / 5
	end
	local dps = pickDps(build, isFull)
	return ratio(dps.value, core.quickDps(after, dps).value) + hits
end

-- The sockets of the passive tree that the character has, with a name for the player.
local function namedSockets(build, item)
	local nodeIds = {}
	for nodeId, slot in pairs(item.type == "Jewel" and build.itemsTab.sockets or {}) do
		if build.spec.allocNodes[nodeId] and build.itemsTab:IsItemValidForSlot(item, slot.slotName) then
			table.insert(nodeIds, nodeId)
		end
	end
	table.sort(nodeIds)
	local sockets = {}
	for i, nodeId in ipairs(nodeIds) do
		table.insert(sockets, { slotName = build.itemsTab.sockets[nodeId].slotName, label = "Jewel Socket " .. i })
	end
	return sockets
end

local function jewelSlot(build, item, label)
	for _, socket in ipairs(namedSockets(build, item)) do
		if socket.label == label then
			return socket.slotName
		end
	end
end

-- The best of those, and how many are left out.
local function socketsFor(build, item)
	local sockets = namedSockets(build, item)
	if #sockets > MOST_SOCKETS then
		for _, socket in ipairs(sockets) do
			local ok, rating = pcall(rateSocket, build, loaded.isFull, item, socket.slotName)
			socket.rating = ok and rating or 0
		end
		table.sort(sockets, function(a, b)
			return a.rating > b.rating
		end)
	end
	return { unpack(sockets, 1, MOST_SOCKETS) }, math.max(0, #sockets - MOST_SOCKETS)
end

-- Whether PoB's fast calculator is enough for this item in this slot. It only replaces the item: gear that comes off next to
-- it, skills that it grants, and jewels that change passives around them need the item to be really worn.
local function isPlain(slotName, item, worn)
	for _, one in ipairs({ item, worn }) do
		if #(one.grantedSkills or {}) > 0 or one.jewelRadiusIndex or one.jewelData and one.jewelData.radiusIndex then
			return false
		end
	end
	return not slotName:match("^Weapon") or worn ~= nil and worn.base.type == item.base.type
end

-- isQuick: at once, with PoB's fast calculator. Returns nil when that is not sure to be right.
function api.compareItem(text, isMatched, isQuick)
	if not loaded then
		error({ code = "no_build", message = "load a build first" })
	end
	local item = parseItem(text)
	local places, skipped = socketsFor(loaded.build, item)
	for _, slotName in ipairs(slotsFor(loaded.build, item)) do
		table.insert(places, { slotName = slotName, label = slotName })
	end
	local slots = {}
	for _, place in ipairs(places) do
		local slotName = place.slotName
		local itemsTab = loaded.build.itemsTab
		local worn = itemsTab.items[itemsTab.slots[slotName].selItemId]
		local replaces, unreadOld = worn and worn.name or json.null, worn and unreadLines(worn) or {}
		local added
		local function makeItem(build)
			local candidate = parseItem(text)
			added = isMatched and matchWorn(build, candidate, worn)
			return candidate
		end
		local result
		if not isQuick then
			result = tryOn(slotName, makeItem)
		elseif isPlain(slotName, item, worn) then
			local candidate = makeItem(loaded.build)
			local before = describe(loaded.build, loaded.isFull)
			result = compare(loaded.build, candidate, slotName, before, core.calculate(loaded, candidate, slotName, before, true))
			result.alsoRemoves = {}
		else
			return nil
		end
		result.slot = place.label
		result.replaces = replaces
		result.unreadOld = unreadOld
		result.added = added or json.null
		table.insert(slots, result)
	end
	return {
		itemName = item.name,
		itemType = item.base.type,
		rarity = item.rarity,
		quality = item.quality or 0,
		slots = slots,
		skippedSockets = skipped,
		flask = core.compareFlask(loaded.build, item),
		charm = core.compareCharm(loaded.build, item),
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
	local skill = params.skill
	if skill ~= nil and not (type(skill) == "table" and (skill.kind == "full"
		or skill.kind == "skill" and type(skill.name) == "string" and type(skill.nth) == "number")) then
		error({ code = "bad_request", message = "skill must be a skill choice" })
	end
	if params.enemy ~= nil and not ENEMIES[params.enemy] then
		error({ code = "bad_request", message = "no such enemy: " .. tostring(params.enemy) })
	end
	return api.loadBuild(params.xml, skill, params.enemy)
end

function api.methods.skillDps()
	return api.skillDps()
end

function api.methods.compareItem(params)
	if type(params.text) ~= "string" then
		error({ code = "bad_request", message = "text must be a string" })
	end
	return api.compareItem(params.text, params.matchWorn == true, params.quick == true) or json.null
end

-- The names of everything that goes into a socket, and of all essences, for the list of resources.
function api.methods.craftNames()
	local runes, essences, seen = {}, {}, {}
	for name in pairs(data.itemMods.Runes) do
		table.insert(runes, name)
	end
	for _, essence in pairs(data.essences) do
		if not seen[essence.name] then
			seen[essence.name] = true
			table.insert(essences, essence.name)
		end
	end
	table.sort(runes)
	table.sort(essences)
	return { runes = runes, essences = essences }
end

-- Cleans up the memory that PoB no longer uses. Takes up to a second, so not while a player waits.
function api.methods.collect()
	collectgarbage()
	return { memoryKB = collectgarbage("count") }
end

-- The damage in the output of PoB's fast calculator, which does not say whether the skill can be used.
-- before: the damage without the change, for what kind it is and whether PoB has a number at all.
-- Full DPS takes long, so it is only calculated when it is the kind that counts.
local function quickDps(output, before)
	local source = before.kind == "minion" and output.Minion or output
	local value = toJsonNumber(before.kind == "full" and output.FullDPS or source.CombinedDPS)
	return { kind = before.kind, value = value == 0 and before.value == json.null and json.null or value }
end

-- PoB's list of essences has its own names for some types of items.
local ESSENCE_TYPES = {
	["Quarterstaff"] = "Warstaff", ["Tower Shield"] = "TowerShield", ["Crest Shield"] = "CrestShield", ["Trap"] = "TrapTool",
}

local function essenceType(item)
	return ESSENCE_TYPES[item.base.type] or item.base.type
end

-- Lets `work` open other builds. The loaded build, if there was one, is there again afterwards.
local function aside(work)
	local previous = loaded
	loaded = nil
	local ok, result = pcall(work, previous)
	loaded = previous and reload(previous)
	if not ok then
		error(result, 0)
	end
	return result
end

-- Gives `work` the loaded build as it is in its file, to change it, with a function that chooses the main skill
-- of the player in it.
local function withCopy(work)
	return aside(function(previous)
		local build = openBuild(previous.xml)
		return work(build, function()
			if previous.skill then
				applySkill(build, previous.skill)
			end
		end)
	end)
end

-- Gives `work` a new build, with nothing in it.
local function withNew(work)
	return aside(function()
		return work(openBuild(nil))
	end)
end

core = {
	loaded = function()
		return loaded
	end,
	aside = aside,
	withNew = withNew,
	isGearSlot = function(slot)
		return GEAR_SLOTS[baseWeaponSlotName(slot.slotName)] and (slot.weaponSet or slot.shown())
	end,
	withCopy = withCopy,
	openBuild = openBuild,
	-- What the build calculates now, as the player would choose it.
	currentSkill = function(build)
		return fileSkill(build, listSkills(build))
	end,
	isSameSkill = function(a, b)
		return a == b or a and b and a.kind == b.kind and a.name == b.name and a.nth == b.nth or false
	end,
	applySkill = applySkill,
	pickDps = pickDps,
	recalculate = recalculate,
	applyEnemy = applyEnemy,
	describeAct = describeAct,
	toJsonNumber = toJsonNumber,
	wear = wear,
	jewelSlot = jewelSlot,
	isPlain = isPlain,
	parseItem = parseItem,
	unreadLines = unreadLines,
	lineText = lineText,
	usedSlots = usedSlots,
	listSlots = listSlots,
	slotsFor = slotsFor,
	describe = describe,
	describeOutput = describeOutput,
	quickDps = quickDps,
	compare = compare,
	tryOn = tryOn,
	essenceType = essenceType,
	wornItems = wornItems,
}
local directory = debug.getinfo(1, "S").source:match("^@(.*)[/\\]")
dofile(directory .. "/craft.lua")(api, core)
dofile(directory .. "/lookup.lua")(api, core)
dofile(directory .. "/trade.lua")(api, core)
dofile(directory .. "/levelup.lua")(api, core)
dofile(directory .. "/flasks.lua")(api, core)
dofile(directory .. "/edit.lua")(api, core)
dofile(directory .. "/tree.lua")(api, core)
dofile(directory .. "/transfer.lua")(api, core)
dofile(directory .. "/outlook.lua")(api, core)
dofile(directory .. "/filter.lua")(api, core)
dofile(directory .. "/blend.lua")(api, core)
dofile(directory .. "/future.lua")(api, core)
dofile(directory .. "/card.lua")(api, core)
dofile(directory .. "/explain.lua")(api, core)

return api
