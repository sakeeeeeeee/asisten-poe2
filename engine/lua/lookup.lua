-- What the player can ask about: everything that is on the gear, and what is in PoB's data. Adds
-- methods to the protocol of api.lua. Only reads.

local json = require("dkjson")

-- core: what api.lua shares; see the end of that file.
return function(api, core)
	local MOST = 20
	local KINDS = { "stat", "base", "unique", "rune", "essence", "gem" }

	local function array(list)
		return setmetatable(list or {}, { __jsontype = "array" })
	end

	-- ---- Gear ------------------------------------------------------------------

	-- Some lines keep the range of the mod, and apart from it where in the range this item is.
	local function rolledText(modLine)
		return modLine.range and itemLib.applyRange(modLine.line, modLine.range, modLine.valueScalar, modLine.corruptedRange) or modLine.line
	end
	core.rolledText = rolledText

	local function describeLines(item)
		local lines = array()
		for _, group in ipairs({ { "enchant", item.enchantModLines }, { "rune", item.runeModLines },
			{ "implicit", item.implicitModLines }, { "explicit", item.explicitModLines } }) do
			for _, modLine in ipairs(group[2]) do
				if item:CheckModLineVariant(modLine) then
					table.insert(lines, {
						text = (rolledText(modLine):gsub("^Bonded: ", "")),
						-- These only work for a character that something gives the use of them.
						kind = modLine.bonded and "bonded" or group[1],
						isRead = not modLine.extra,
					})
				end
			end
		end
		return lines
	end

	-- What the character wears, in both weapon sets.
	function api.methods.gearDetails()
		local loaded = core.loaded()
		if not loaded then
			error({ code = "no_build", message = "load a build first" })
		end
		local isUsed = {}
		for _, slotName in ipairs(core.usedSlots(loaded.build)) do
			isUsed[slotName] = true
		end
		local gear = array()
		for _, worn in ipairs(core.wornItems(loaded.build)) do
			local item = worn.item
			local sockets = array()
			for i = 1, item.itemSocketCount do
				local rune = item.runes[i]
				sockets[i] = rune and rune ~= "None" and rune or json.null
			end
			table.insert(gear, {
				slot = worn.slot,
				isUsed = isUsed[worn.slot] or false,
				name = item.name,
				base = item.baseName,
				type = item.base.type,
				rarity = item.rarity,
				quality = item.quality or 0,
				itemLevel = item.itemLevel or json.null,
				isLocked = (item.corrupted or item.mirrored or item.sanctified) and true or false,
				sockets = sockets,
				lines = describeLines(item),
			})
		end
		return gear
	end

	-- ---- PoB's data --------------------------------------------------------------

	-- Not gear, so nothing that the app can compare.
	local OTHER_TYPES = { Flask = true, Charm = true, Jewel = true, ["Transcendent Limb"] = true, ["Fishing Rod"] = true }

	-- The bases that the same modifiers can appear on, by their tags: { type, tags }. There are far
	-- fewer of these than bases.
	local families
	local function listFamilies()
		if not families then
			families = {}
			local seen = {}
			for _, base in pairs(data.itemBases) do
				if not base.hidden and not OTHER_TYPES[base.type] then
					local tags = {}
					for tag in pairs(base.tags) do
						table.insert(tags, tag)
					end
					table.sort(tags)
					local key = base.type .. ":" .. table.concat(tags, ",")
					if not seen[key] then
						seen[key] = true
						table.insert(families, { type = base.type, tags = base.tags })
					end
				end
			end
		end
		return families
	end

	-- Like PoB's GetModSpawnWeight, without an item: the first key that the base has decides.
	local function canAppear(mod, tags)
		for i, key in ipairs(mod.weightKey) do
			if tags[key] then
				return mod.weightVal[i] > 0
			end
		end
		return false
	end

	local function typesOf(mod)
		local types, seen = array(), {}
		for _, family in ipairs(listFamilies()) do
			if not seen[family.type] and canAppear(mod, family.tags) then
				seen[family.type] = true
				table.insert(types, family.type)
			end
		end
		table.sort(types)
		return types
	end

	local function baseLines(base)
		local lines = array()
		local function add(label, value)
			if value and value ~= 0 then
				table.insert(lines, label .. ": " .. value)
			end
		end
		if base.weapon then
			for _, damage in ipairs({ "Physical", "Fire", "Cold", "Lightning", "Chaos" }) do
				if base.weapon[damage .. "Min"] then
					table.insert(lines, ("%s Damage: %s-%s"):format(damage, base.weapon[damage .. "Min"], base.weapon[damage .. "Max"]))
				end
			end
			add("Critical Hit Chance", base.weapon.CritChanceBase and base.weapon.CritChanceBase .. "%")
			add("Attacks per Second", base.weapon.AttackRateBase)
		end
		if base.armour then
			add("Armour", base.armour.Armour)
			add("Evasion Rating", base.armour.Evasion)
			add("Energy Shield", base.armour.EnergyShield)
			add("Block chance", base.armour.BlockChance and base.armour.BlockChance .. "%")
		end
		for line in (base.implicit or ""):gmatch("[^\n]+") do
			table.insert(lines, line)
		end
		add("Strength", base.req.str)
		add("Dexterity", base.req.dex)
		add("Intelligence", base.req.int)
		return lines
	end

	-- The lines of a unique as it is now, and whether one item only has some of them.
	local function uniqueLines(item)
		local isByVersion = not item.versionList and item.variantList and (item.variantList[#item.variantList] or ""):match("^Current") ~= nil
		local lines, isChoice = array(), false
		for _, modLines in ipairs({ item.implicitModLines, item.explicitModLines }) do
			for _, modLine in ipairs(modLines) do
				local isNow = item:CheckModLineVariant(modLine)
				local isOld = modLine.versionList and not modLine.versionList[item.selectedVersion] or isByVersion and not isNow
				if not isOld then
					table.insert(lines, modLine.line)
					isChoice = isChoice or not isNow
				end
			end
		end
		return lines, isChoice
	end

	local function linesByType(types, linesOf)
		local lines = array()
		for typeName, entry in pairsSortByKey(types) do
			for _, line in ipairs(linesOf(entry)) do
				table.insert(lines, typeName .. ": " .. line)
			end
		end
		return lines
	end

	-- Everything that can be found: { kind, name, detail, level, lines, isChoice, mod }. Reading all
	-- uniques takes half a second, so this is kept.
	local index
	local function buildIndex()
		local entries = {}
		local function add(entry)
			entry.lower = entry.name:lower()
			entry.searched = entry.lower .. "\n" .. table.concat(entry.lines, "\n"):lower()
			table.insert(entries, entry)
		end
		for _, mod in pairs(data.itemMods.Item) do
			if mod.type == "Prefix" or mod.type == "Suffix" then
				local lines = array()
				for _, line in ipairs(mod) do
					table.insert(lines, line)
				end
				add({ kind = "stat", name = mod.affix or "", detail = mod.type, level = mod.level, lines = lines, mod = mod })
			end
		end
		local seen = {}
		for _, base in pairs(data.itemBases) do
			if not base.hidden and not OTHER_TYPES[base.type] and not seen[base.name] then
				seen[base.name] = true
				add({ kind = "base", name = base.name, detail = base.type, level = base.req.level or 1, lines = baseLines(base) })
			end
		end
		for _, list in pairs(data.uniques) do
			for _, raw in pairs(list) do
				local isRead, item = pcall(function()
					return new("Item"):Item("Rarity: UNIQUE\n" .. raw)
				end)
				if isRead and item and item.base then
					local lines, isChoice = uniqueLines(item)
					add({ kind = "unique", name = item.title, detail = item.baseName, level = item.requirements.level or json.null, lines = lines, isChoice = isChoice })
				end
			end
		end
		for name, types in pairs(data.itemMods.Runes) do
			local _, first = next(types)
			local lines = linesByType(types, function(entry)
				local all = {}
				for _, line in ipairs(entry) do
					table.insert(all, line)
				end
				for _, line in ipairs(entry.bonded or {}) do
					table.insert(all, "Bonded: " .. line)
				end
				return all
			end)
			if first.limit then
				table.insert(lines, ("Limit: %d per character"):format(first.limit))
			end
			add({ kind = "rune", name = name, detail = first.type or "Rune", level = first.levelReq or json.null, lines = lines })
		end
		for _, essence in pairs(data.essences) do
			add({ kind = "essence", name = essence.name, detail = essence.type, level = json.null, lines = linesByType(essence.mods, function(modId)
				local mod = data.itemMods.Item[modId] or data.itemMods.Exclusive and data.itemMods.Exclusive[modId]
				return mod and { table.concat(mod, " / ") } or {}
			end) })
		end
		seen = {}
		for _, gem in pairs(data.gems) do
			if not seen[gem.name] and gem.grantedEffect then
				seen[gem.name] = true
				local lines = array()
				if gem.grantedEffect.description then
					table.insert(lines, gem.grantedEffect.description)
				end
				add({ kind = "gem", name = gem.name, detail = (gem.gemType or "Gem") .. ": " .. (gem.tagString or ""), level = json.null, lines = lines })
			end
		end
		return entries
	end

	local function fail(message)
		error({ code = "bad_query", message = message })
	end

	local function contains(list, value)
		for _, entry in ipairs(list) do
			if entry == value then
				return true
			end
		end
		return false
	end

	-- params.text: words that must all be in the name or the lines. params.kind, params.itemType: see DataQuery.
	function api.methods.searchData(params)
		local words = {}
		for word in (type(params.text) == "string" and params.text or ""):lower():gmatch("%S+") do
			table.insert(words, word)
		end
		if #words == 0 then
			fail("text must have at least one word")
		end
		if params.kind ~= nil and not contains(KINDS, params.kind) then
			fail("kind must be one of: " .. table.concat(KINDS, ", "))
		end
		local tagSets
		if params.itemType ~= nil then
			tagSets = {}
			local types = {}
			for _, family in ipairs(listFamilies()) do
				types[family.type] = true
				if family.type == params.itemType then
					table.insert(tagSets, family.tags)
				end
			end
			if #tagSets == 0 then
				local names = {}
				for name in pairsSortByKey(types) do
					table.insert(names, name)
				end
				fail("itemType must be one of: " .. table.concat(names, ", "))
			end
		end

		local function isFound(entry)
			if params.kind and entry.kind ~= params.kind then
				return false
			end
			for _, word in ipairs(words) do
				if not entry.searched:find(word, 1, true) then
					return false
				end
			end
			if not tagSets then
				return true
			end
			if entry.kind == "base" then
				return entry.detail == params.itemType
			end
			for _, tags in ipairs(entry.kind == "stat" and tagSets or {}) do
				if canAppear(entry.mod, tags) then
					return true
				end
			end
			return false
		end

		index = index or buildIndex()
		local text = table.concat(words, " ")
		local found, perKind = {}, setmetatable({}, { __jsontype = "object" })
		for _, entry in ipairs(index) do
			if isFound(entry) then
				local isInName = true
				for _, word in ipairs(words) do
					isInName = isInName and entry.lower:find(word, 1, true) ~= nil
				end
				table.insert(found, { entry = entry, rank = entry.lower == text and 0 or isInName and 1 or 2 })
				perKind[entry.kind] = (perKind[entry.kind] or 0) + 1
			end
		end
		table.sort(found, function(a, b)
			if a.rank ~= b.rank then
				return a.rank < b.rank
			end
			a, b = a.entry, b.entry
			local levelA, levelB = tonumber(a.level) or 0, tonumber(b.level) or 0
			if levelA ~= levelB then
				return levelA < levelB
			end
			if a.lower ~= b.lower then
				return a.lower < b.lower
			end
			return a.kind .. a.searched < b.kind .. b.searched
		end)
		local entries = array()
		for i = 1, math.min(MOST, #found) do
			local entry = found[i].entry
			entries[i] = {
				kind = entry.kind,
				name = entry.name,
				detail = entry.detail or "",
				level = entry.level,
				lines = entry.lines,
				itemTypes = entry.mod and typesOf(entry.mod) or array(),
				isChoice = entry.isChoice or false,
			}
		end
		return { total = #found, perKind = perKind, entries = entries }
	end
end
