-- What the trade site needs to know to search for an item: its numbers for stats and its names for
-- categories. Both come from PoB's own data. Nothing here goes to the internet.

-- core: what api.lua shares; see the end of that file.
return function(api, core)
	-- What the site calls the total of all lines of an item, and the modifiers that add to it.
	local TOTALS = {
		Str = { id = "pseudo.pseudo_total_strength", groups = { "Strength", "AllAttributes" } },
		Dex = { id = "pseudo.pseudo_total_dexterity", groups = { "Dexterity", "AllAttributes" } },
		Int = { id = "pseudo.pseudo_total_intelligence", groups = { "Intelligence", "AllAttributes" } },
		Fire = { id = "pseudo.pseudo_total_fire_resistance", groups = { "FireResistance", "AllResistances" } },
		Cold = { id = "pseudo.pseudo_total_cold_resistance", groups = { "ColdResistance", "AllResistances" } },
		Lightning = { id = "pseudo.pseudo_total_lightning_resistance", groups = { "LightningResistance", "AllResistances" } },
	}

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

	-- The modifiers that this character can come across, by the stat that they give, the highest level first.
	local function listMods(items, level)
		local byStat, seen = {}, {}
		for _, item in ipairs(items) do
			for modId, mod in pairs(item.affixes or {}) do
				if not seen[modId] and (mod.type == "Prefix" or mod.type == "Suffix") and mod.level <= level and item:GetModSpawnWeight(mod) > 0 then
					seen[modId] = true
					local tradeId = tradeIdOf(mod)
					if tradeId then
						byStat[tradeId] = byStat[tradeId] or {}
						table.insert(byStat[tradeId], { modId = modId, mod = mod })
					end
				end
			end
		end
		for _, mods in pairs(byStat) do
			table.sort(mods, function(a, b)
				if a.mod.level ~= b.mod.level then
					return a.mod.level > b.mod.level
				end
				return a.modId > b.modId
			end)
		end
		return byStat
	end

	-- What gives closest to half of the amount: another modifier, or the lowest roll of the same one.
	local function findHalf(mods, amount)
		local half
		for i, entry in ipairs(mods) do
			local roll = i == 1 and 0 or 1
			local other = amountOf(itemLib.applyRange(entry.mod[1], roll))
			if other and other > 0 and other < amount and (not half or math.abs(other - amount / 2) < math.abs(half.amount - amount / 2)) then
				half = { modId = entry.modId, roll = roll, amount = other }
			end
		end
		return half
	end

	-- For each stat what the modifier with the highest level gives.
	local function listStats(items, level)
		local null = require("dkjson").null
		local stats, groups, movementSpeed = setmetatable({}, { __jsontype = "array" }), {}, nil
		for tradeId, mods in pairsSortByKey(listMods(items, level)) do
			local best = mods[1]
			local text = itemLib.applyRange(best.mod[1], 1)
			local amount = amountOf(text)
			if amount and amount > 0 then
				table.insert(stats, {
					modId = best.modId, tradeId = tradeId, side = best.mod.type, text = text, amount = amount,
					half = findHalf(mods, amount) or null,
				})
			end
			groups[best.mod.group] = true
			if best.mod.group == "MovementVelocity" then
				movementSpeed = tradeId
			end
		end
		local totals = setmetatable({}, { __jsontype = "object" })
		for name, total in pairs(TOTALS) do
			for _, group in ipairs(total.groups) do
				if groups[group] then
					totals[name] = total.id
				end
			end
		end
		return stats, totals, movementSpeed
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
		-- The worn item can be what gives the attributes that other items need.
		local output = build.calcsTab:GetMiscCalculator()({ repSlotName = slotName }, loaded.isFull)
		for _, base in ipairs(core.listBases(build, { slotName }, output)) do
			table.insert(bases, base)
			table.insert(items, core.normalItem(loaded, base.base))
		end
		local stats, totals, movementSpeed = listStats(items, build.characterLevel)

		local weapon = worn and not CASTER_WEAPONS[worn.base.type] and core.weaponDps(worn, slotName)
		if weapon and not build.calcsTab.mainEnv.player.mainSkill.activeEffect.statSet.skillFlags.attack then
			weapon = nil
		end
		return {
			slot = slotName,
			worn = worn and core.describeTarget("worn:" .. slotName, slotName, worn) or require("dkjson").null,
			category = category,
			hasNeeds = category:match("^weapon%.") ~= nil or category:match("^armour%.") ~= nil,
			bases = bases,
			stats = stats,
			weapon = weapon or require("dkjson").null,
			limits = { Str = output.Str or 0, Dex = output.Dex or 0, Int = output.Int or 0 },
			totals = totals,
			movementSpeed = movementSpeed or require("dkjson").null,
		}
	end
end
