-- What would happen when an item is changed: with a rune, an essence or an orb. Adds methods to the
-- protocol of api.lua. Which orb does what is not known here: that is in app/core/craft-rules.json.
--
-- Looking for the best change takes many tries, so they go through the calculator that PoB uses for
-- its tooltips, in about 10 ms each. It is not right in every case, for example for items that grant
-- skills. With `exact` the item is really worn instead, like in compareItem.

local json = require("dkjson")

-- core: what api.lua shares; see the end of that file.
return function(api, core)
	local SIDES = { "Prefix", "Suffix" }

	-- ---- Items -----------------------------------------------------------------

	local function copyOf(item)
		return new("Item"):Item(item:BuildRaw())
	end
	core.copyOf = copyOf

	local function listOf(item, side)
		return side == "Prefix" and item.prefixes or item.suffixes
	end

	-- How many modifiers fit on one side. Some modifiers change that, so PoB keeps it for each item.
	local function limitOf(item, side)
		return listOf(item, side).limit or item.affixLimit / 2
	end

	-- Makes a copy of a normal or magic item rare, with the modifiers it has.
	local function toRare(item)
		if item.rarity == "RARE" then
			return
		end
		item.rarity = "RARE"
		item.title = "Crafted"
		item.name = "Crafted, " .. item.baseName
		item.namePrefix, item.nameSuffix = "", ""
		item.crafted = true
		item.affixLimit = 6
		for _, side in ipairs(SIDES) do
			local list = listOf(item, side)
			for i = 1, 3 do
				list[i] = list[i] or { modId = "None" }
			end
		end
	end

	-- Whether PoB knows of every modifier of the item if it is a prefix or a suffix. It does for items
	-- that it imported, and for text that the game copied with "Advanced Mod Descriptions" turned on.
	local function isReadable(item)
		for _, modLine in ipairs(item.explicitModLines) do
			if modLine.custom then
				return false
			end
		end
		return item.crafted or item.rarity == "NORMAL" and #item.explicitModLines == 0
	end

	-- The modifiers of an item as { side, index, affix, mod }, prefixes first.
	local function listAffixes(item)
		local affixes = {}
		for _, side in ipairs(SIDES) do
			for index, affix in ipairs(listOf(item, side)) do
				local mod = item.affixes and item.affixes[affix.modId]
				if mod then
					table.insert(affixes, { side = side, index = index, affix = affix, mod = mod })
				end
			end
		end
		return affixes
	end

	-- The text of a modifier. range: where between its lowest and highest value it is, from 0 to 1.
	local function modText(mod, range)
		local ranges = itemLib.getModLineRanges(mod, range)
		local lines = {}
		for i, line in ipairs(mod) do
			table.insert(lines, (itemLib.applyRange(line, ranges[i])))
		end
		return table.concat(lines, " / ")
	end

	-- Puts a modifier in the first free place.
	local function place(item, modId, roll)
		local mod = item.affixes and item.affixes[modId]
		if not mod then
			error("no such modifier for this item: " .. modId, 0)
		end
		local list = listOf(item, mod.type)
		for i = 1, limitOf(item, mod.type) do
			if not list[i] or list[i].modId == "None" then
				list[i] = { modId = modId, range = roll }
				return
			end
		end
		error("no room for another " .. mod.type, 0)
	end

	-- Returns a changed copy of the item. The fields of `change` are in app/core/types.ts.
	local function applyChange(build, item, change)
		item = copyOf(item)
		if change.rune then
			local socket, name = change.rune.socket + 1, change.rune.name
			if socket > item.itemSocketCount or build.itemsTab:IsSocketBoundRune(item, item.runes[socket]) then
				error("this socket cannot take a rune", 0)
			end
			item.runes[socket] = name
			item:UpdateRunes()
			item:BuildAndParseRaw()
		end
		if change.toRare then
			toRare(item)
		end
		if change.remove then
			local affixes = listAffixes(item)
			for _, position in ipairs(change.remove) do
				local entry = affixes[position + 1]
				listOf(item, entry.side)[entry.index] = { modId = "None" }
			end
		end
		for _, added in ipairs(change.add or {}) do
			place(item, added.modId, added.roll)
		end
		if change.reroll then
			for _, entry in ipairs(listAffixes(item)) do
				entry.affix.range = change.reroll
			end
			for _, modLines in ipairs({ item.implicitModLines, item.crafted and {} or item.explicitModLines }) do
				for _, modLine in ipairs(modLines) do
					if modLine.range then
						modLine.range = change.reroll
					end
				end
			end
		end
		if change.toRare or change.remove or change.add or change.reroll then
			if item.crafted then
				item:Craft()
			else
				item:BuildAndParseRaw()
			end
		end
		return item
	end

	-- ---- Items without modifiers ---------------------------------------------------

	-- Of the armour with the same defences, and of the weapons, only the best few are worth a try.
	local MOST_BASES = 3
	local MOST_WEAPONS = 6

	-- Bases that enemies do not drop: those come from crafting, or are no longer in the game.
	local NOT_DROPPED = { "runeforged", "demigods", "not_for_sale" }

	local function isDropped(base)
		for _, tag in ipairs(NOT_DROPPED) do
			if base.tags[tag] then
				return false
			end
		end
		return not base.hidden
	end

	-- The normal item with this base. Its implicit modifiers have their lowest values.
	local function normalItem(loaded, name)
		loaded.bases = loaded.bases or {}
		if not loaded.bases[name] then
			for _, base in pairs(data.itemBases) do
				if base.name == name and isDropped(base) then
					local implicits = {}
					for line in (base.implicit or ""):gmatch("[^\n]+") do
						table.insert(implicits, "{range:0}" .. line)
					end
					loaded.bases[name] = core.parseItem(("Rarity: NORMAL\n%s\nItem Level: %d\nImplicits: %d\n%s"):format(
						name, loaded.build.characterLevel, #implicits, table.concat(implicits, "\n")))
					break
				end
			end
		end
		return loaded.bases[name] or error("no such base: " .. name, 0)
	end

	core.normalItem = normalItem
	core.isDropped = isDropped

	-- What the character could wear in each slot instead: only the kind of weapon and off-hand that it has now.
	-- output: with the attributes that count.
	local function listBases(build, slotNames, output)
		-- The bases by type and defences, for example "Helmet/Evasion".
		local groups, seen = {}, {}
		for _, base in pairs(data.itemBases) do
			local needs = base.req
			if isDropped(base) and not seen[base.name] and (needs.level or 0) <= build.characterLevel
				and (needs.str or 0) <= output.Str and (needs.dex or 0) <= output.Dex and (needs.int or 0) <= output.Int then
				seen[base.name] = true
				groups[base.type] = groups[base.type] or {}
				local kind = base.subType or ""
				groups[base.type][kind] = groups[base.type][kind] or {}
				table.insert(groups[base.type][kind], base)
			end
		end
		local targets = setmetatable({}, { __jsontype = "array" })
		for _, slotName in ipairs(slotNames) do
			local worn = build.itemsTab.items[build.itemsTab.slots[slotName].selItemId]
			local isWeapon = slotName:match("^Weapon") ~= nil
			local slotType = worn and worn.base.type or slotName:gsub(" %d$", "")
			for kind, bases in pairsSortByKey(groups[slotType] or {}) do
				table.sort(bases, function(a, b)
					local levelA, levelB = a.req.level or 0, b.req.level or 0
					return levelA > levelB or levelA == levelB and a.name < b.name
				end)
				local most = isWeapon and MOST_WEAPONS or kind ~= "" and MOST_BASES or #bases
				for i = 1, math.min(most, #bases) do
					local name = bases[i].name
					table.insert(targets, { id = "base:" .. slotName .. ":" .. name, slot = slotName, base = name })
				end
			end
		end
		return targets
	end

	function api.methods.craftBases()
		local loaded = core.loaded()
		if not loaded then
			error({ code = "no_build", message = "load a build first" })
		end
		return listBases(loaded.build, core.usedSlots(loaded.build), loaded.build.calcsTab.mainOutput)
	end

	core.listBases = listBases

	-- The DPS of a weapon by itself, or nil for anything else.
	function core.weaponDps(item, slotName)
		local weapon = item and item.base.weapon and item.weaponData
		weapon = weapon and (weapon[slotName:match("2") and 2 or 1] or weapon[1])
		return weapon and { physical = weapon.PhysicalDPS or 0, elemental = weapon.ElementalDPS or 0 }
	end

	-- ---- Targets ---------------------------------------------------------------

	-- The item and the slot of a target. The worn gear is looked up every time, because PoB makes new
	-- items when it opens the build again.
	local function findTarget(id)
		local loaded = core.loaded()
		if not loaded then
			error({ code = "no_build", message = "load a build first" })
		end
		local baseSlot, baseName = id:match("^base:([^:]+):(.+)$")
		if baseSlot then
			return normalItem(loaded, baseName), baseSlot, loaded
		end
		local slotName = id:match("^worn:(.+)$")
		if slotName then
			local slot = loaded.build.itemsTab.slots[slotName]
			local item = slot and loaded.build.itemsTab.items[slot.selItemId]
			if item then
				return item, slotName, loaded
			end
		elseif loaded.shelf and loaded.shelf[id] then
			return loaded.shelf[id].item, loaded.shelf[id].slot, loaded
		end
		error("no such item: " .. id, 0)
	end

	local function describeTarget(id, slotName, item)
		local sockets = {}
		for i = 1, item.itemSocketCount do
			local rune = item.runes[i]
			sockets[i] = rune and rune ~= "None" and rune or json.null
		end
		local target = {
			id = id,
			slot = slotName,
			itemName = item.name,
			rarity = item.rarity,
			isLocked = (item.corrupted or item.mirrored or item.sanctified) and true or false,
			sockets = setmetatable(sockets, { __jsontype = "array" }),
			open = json.null,
			mods = setmetatable({}, { __jsontype = "array" }),
			hasRanges = item.crafted and true or false,
			unread = core.unreadLines(item),
		}
		for _, modLine in ipairs(item.explicitModLines) do
			target.hasRanges = target.hasRanges or modLine.range ~= nil
		end
		if item.rarity == "UNIQUE" or item.rarity == "RELIC" then
			target.open = { Prefix = 0, Suffix = 0 }
		elseif isReadable(item) then
			for _, entry in ipairs(listAffixes(item)) do
				table.insert(target.mods, {
					text = modText(entry.mod, entry.affix.range or 0.5),
					side = entry.side,
					group = entry.mod.group,
					isFixed = entry.affix.fractured and true or false,
				})
			end
			local rare = copyOf(item)
			toRare(rare)
			target.open = {}
			for _, side in ipairs(SIDES) do
				local free = limitOf(rare, side)
				for _, mod in ipairs(target.mods) do
					free = free - (mod.side == side and 1 or 0)
				end
				target.open[side] = math.max(0, free)
			end
		end
		return target
	end

	core.describeTarget = describeTarget

	-- params.shelf: { { id, text }, ... }. An item that PoB cannot read is left out.
	function api.methods.craftTargets(params)
		local loaded = core.loaded()
		if not loaded then
			error({ code = "no_build", message = "load a build first" })
		end
		local build = loaded.build
		local targets = setmetatable({}, { __jsontype = "array" })
		for _, slotName in ipairs(core.usedSlots(build)) do
			local item = build.itemsTab.items[build.itemsTab.slots[slotName].selItemId]
			if item then
				table.insert(targets, describeTarget("worn:" .. slotName, slotName, item))
			end
		end
		loaded.shelf = {}
		for _, entry in ipairs(params.shelf or {}) do
			local isRead, item = pcall(core.parseItem, entry.text)
			for _, slotName in ipairs(isRead and core.slotsFor(build, item) or {}) do
				local id = "shelf:" .. entry.id .. ":" .. slotName
				loaded.shelf[id] = { item = item, slot = slotName }
				table.insert(targets, describeTarget(id, slotName, item))
			end
		end
		return targets
	end

	-- ---- What could be on an item ------------------------------------------------

	-- The kinds of modifiers that can still appear, with the lowest value of the lowest tier and the
	-- highest value of the highest tier that the item level allows. Says nothing about how likely
	-- they are: that is not in the files of the game.
	-- params.anySide: also those that only fit after another modifier has been removed.
	function api.methods.craftPool(params)
		local item = findTarget(params.target)
		local rare = copyOf(item)
		toRare(rare)
		local used, free = {}, {}
		for _, side in ipairs(SIDES) do
			free[side] = limitOf(rare, side)
		end
		for _, entry in ipairs(listAffixes(rare)) do
			used[entry.mod.group] = true
			free[entry.side] = free[entry.side] - 1
		end
		local groups = {}
		for modId, mod in pairs(rare.affixes or {}) do
			if (free[mod.type] or 0) > (params.anySide and -1 or 0) and (params.anySide or not used[mod.group])
				and mod.level <= (rare.itemLevel or 1) and rare:GetModSpawnWeight(mod) > 0 then
				-- A few groups have modifiers on both sides.
				local key = mod.group .. " " .. mod.type
				local group = groups[key] or { low = modId, high = modId }
				local low, high = rare.affixes[group.low], rare.affixes[group.high]
				-- Two tiers can have the same level; the name then decides, so that the answer is always the same.
				if mod.level < low.level or mod.level == low.level and modId < group.low then
					group.low = modId
				end
				if mod.level > high.level or mod.level == high.level and modId > group.high then
					group.high = modId
				end
				groups[key] = group
			end
		end
		local pool = setmetatable({}, { __jsontype = "array" })
		for _, group in pairsSortByKey(groups) do
			local low, high = rare.affixes[group.low], rare.affixes[group.high]
			table.insert(pool, {
				group = high.group,
				side = high.type,
				low = { modId = group.low, text = modText(low, 0) },
				high = { modId = group.high, text = modText(high, 1) },
			})
		end
		return pool
	end

	-- What each essence puts on this item, by the name of the essence.
	function api.methods.craftEssences(params)
		local item = findTarget(params.target)
		local essences = {}
		for _, essence in pairs(data.essences) do
			local modId = essence.mods[core.essenceType(item)]
			local mod = modId and item.affixes and item.affixes[modId]
			-- Some only have a text for the player and no modifier that PoB can calculate.
			if mod and (mod.type == "Prefix" or mod.type == "Suffix") then
				essences[essence.name] = {
					modId = modId, group = mod.group, side = mod.type, low = modText(mod, 0), high = modText(mod, 1),
				}
			end
		end
		return essences
	end

	-- How many of a rune a character may have in all their gear, and what they are counted as: some
	-- different runes share one limit. nil: as many as there are sockets.
	local function runeLimit(name)
		local _, entry = next(data.itemMods.Runes[name] or {})
		if entry and entry.limit then
			return entry.limit, entry.limitId or name
		end
	end

	-- The names of everything that the character may put in a socket of this item. PoB itself only
	-- warns when there is too much of something.
	function api.methods.craftRunes(params)
		local item, slotName, loaded = findTarget(params.target)
		local itemsTab = loaded.build.itemsTab
		local counts = {}
		for _, slot in ipairs(itemsTab.orderedSlots) do
			local worn = slot.slotName == slotName and item or itemsTab.items[slot.selItemId]
			for _, name in ipairs(worn and worn.runes or {}) do
				local _, key = runeLimit(name)
				if key then
					counts[key] = (counts[key] or 0) + 1
				end
			end
		end
		local names, seen = setmetatable({}, { __jsontype = "array" }), {}
		if item.itemSocketCount > 0 then
			for _, rune in ipairs(itemsTab:GetValidRunesForItem(item)) do
				local limit, key = runeLimit(rune.name)
				if rune.name ~= "None" and not seen[rune.name] and (not limit or (counts[key] or 0) < limit) then
					seen[rune.name] = true
					table.insert(names, rune.name)
				end
			end
			table.sort(names)
		end
		return names
	end

	-- ---- Trying -------------------------------------------------------------------

	-- What the character is like with this item in the slot, according to PoB's fast calculator. withFull: with Full DPS too,
	-- which takes longer, also when it is not what the app shows.
	local function calculate(loaded, item, slotName, before, withFull)
		local calcFunc = loaded.build.calcsTab:GetMiscCalculator()
		local output = calcFunc({ repSlotName = slotName, repItem = item }, loaded.isFull or withFull)
		local after = core.describeOutput(loaded.build, output, { [slotName] = item })
		after.dps = core.quickDps(output, before.dps)
		if after.dps.value == 0 and before.dps.value ~= 0 and before.dps.value ~= json.null then
			after.skillBlocked = "the skill has no damage with this item"
		end
		return after
	end
	core.calculate = calculate

	local function try(trial, isExact)
		local item, slotName, loaded = findTarget(trial.target)
		local before = core.describe(loaded.build, loaded.isFull)
		local result, weapon
		if isExact then
			result = core.tryOn(slotName, function(build)
				return applyChange(build, item, trial.change)
			end)
		else
			local changed = applyChange(loaded.build, item, trial.change)
			local after = calculate(loaded, changed, slotName, before)
			result = core.compare(loaded.build, changed, slotName, before, after)
			weapon = core.weaponDps(changed, slotName)
		end
		local numbers = {}
		for _, name in ipairs({ "before", "after", "dps", "resistCaps", "unmet", "skillBlocked" }) do
			numbers[name] = result[name]
		end
		numbers.weapon = weapon or json.null
		return numbers
	end

	-- One answer for every trial. A trial that fails gets { error = "..." }, and the others go on.
	function api.methods.tryCrafts(params)
		local results = setmetatable({}, { __jsontype = "array" })
		for i, trial in ipairs(params.trials) do
			local ok, result = pcall(try, trial, params.exact)
			if not ok and not core.loaded() then
				error(result, 0) -- PoB could not open the build again.
			end
			results[i] = ok and result or { error = type(result) == "table" and result.message or tostring(result) }
		end
		return results
	end
end
