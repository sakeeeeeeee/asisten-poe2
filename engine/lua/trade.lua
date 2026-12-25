-- What the trade site needs to know to search for an item: its numbers for stats and its names for
-- categories. Both come from PoB's own data. Nothing here goes to the internet.

-- core: what api.lua shares; see the end of that file.
return function(api, core)
	local ATTRIBUTE_GROUPS = { Strength = "Str", Dexterity = "Dex", Intelligence = "Int" }

	-- Weapons for casters: their own damage does not count for spells.
	local CASTER_WEAPONS = { Wand = true, Staff = true, Sceptre = true }

	-- The stats that the site can search for among the modifiers of an item.
	local known
	local function isKnown(tradeId)
		if not known then
			known = {}
			for _, category in ipairs(LoadModule("Data/TradeSiteStats")) do
				for _, entry in ipairs(category.entries) do
					if entry.id:match("^explicit%.stat_%d+$") then
						known[entry.id] = true
					end
				end
			end
		end
		return known[tradeId]
	end

	-- The only stat of a modifier, or nil when it has several: those are searched for one by one.
	local function tradeIdOf(mod)
		local hash = next(mod.tradeHashes or {})
		if hash and not next(mod.tradeHashes, hash) and #mod == 1 then
			local tradeId = "explicit.stat_" .. hash
			return isKnown(tradeId) and tradeId or nil
		end
	end

	-- The number that the site compares. Of a range, like "Adds 5 to 9", that is the average.
	local function amountOf(text)
		local low, high = text:match("(%d+%.?%d*) to (%d+%.?%d*)")
		if low then
			return (low + high) / 2
		end
		return tonumber(text:match("%d+%.?%d*"))
	end

	-- For each stat the modifier with the highest level that this character can come across.
	local function listStats(items, level)
		local best = {}
		for _, item in ipairs(items) do
			for modId, mod in pairs(item.affixes or {}) do
				if (mod.type == "Prefix" or mod.type == "Suffix") and mod.level <= level and item:GetModSpawnWeight(mod) > 0 then
					local tradeId = tradeIdOf(mod)
					local other = tradeId and best[tradeId]
					if tradeId and (not other or mod.level > other.mod.level or mod.level == other.mod.level and modId > other.modId) then
						best[tradeId] = { modId = modId, mod = mod }
					end
				end
			end
		end
		local stats, attributes, movementSpeed = setmetatable({}, { __jsontype = "array" }), setmetatable({}, { __jsontype = "object" }), nil
		for tradeId, entry in pairsSortByKey(best) do
			local text = itemLib.applyRange(entry.mod[1], 1)
			local amount = amountOf(text)
			if amount and amount > 0 then
				table.insert(stats, { modId = entry.modId, tradeId = tradeId, side = entry.mod.type, text = text, amount = amount })
			end
			local attribute = ATTRIBUTE_GROUPS[entry.mod.group]
			if attribute then
				attributes[attribute] = tradeId
			end
			if entry.mod.group == "MovementVelocity" then
				movementSpeed = tradeId
			end
		end
		return stats, attributes, movementSpeed
	end

	function api.methods.tradeSlot(params)
		local loaded = core.loaded()
		if not loaded then
			error({ code = "no_build", message = "load a build first" })
		end
		local build, slotName = loaded.build, params.slot
		local isSlot = false
		for _, name in ipairs(core.listSlots(build)) do
			isSlot = isSlot or name == slotName
		end
		if not isSlot then
			error({ code = "bad_slot", message = "no such slot: " .. tostring(slotName) })
		end

		local worn = build.itemsTab.items[build.itemsTab.slots[slotName].selItemId]
		local category = LoadModule("Classes/TradeHelpers").getTradeCategory(slotName:gsub(" Swap$", ""), worn)
		if not category then
			error({ code = "bad_slot", message = "the trade site has no category for " .. slotName })
		end
		local bases, items = setmetatable({}, { __jsontype = "array" }), {}
		for _, base in ipairs(api.methods.craftBases()) do
			if base.slot == slotName then
				table.insert(bases, base)
				table.insert(items, core.normalItem(loaded, base.base))
			end
		end
		local stats, attributes, movementSpeed = listStats(items, build.characterLevel)

		local weaponDps
		local weapon = worn and worn.base.weapon and not CASTER_WEAPONS[worn.base.type] and worn.weaponData
		if weapon and build.calcsTab.mainEnv.player.mainSkill.activeEffect.statSet.skillFlags.attack then
			weaponDps = (weapon[slotName:match("2") and 2 or 1] or weapon[1]).TotalDPS
		end
		return {
			slot = slotName,
			category = category,
			hasNeeds = category:match("^weapon%.") ~= nil or category:match("^armour%.") ~= nil,
			bases = bases,
			stats = stats,
			weaponDps = weaponDps or require("dkjson").null,
			attributes = attributes,
			movementSpeed = movementSpeed or require("dkjson").null,
		}
	end
end
