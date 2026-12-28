-- What the item filter of the game has to know about the character: which classes of items it uses, which defences it can
-- wear, and which bases are better than what it has.

-- core: what api.lua shares; see the end of that file.
return function(api, core)
	local json = require("dkjson")

	local function array(list)
		return setmetatable(list or {}, { __jsontype = "array" })
	end

	-- What the game calls the classes, by PoB's type. Checked with a filter that many players use, on 29 Dec 2026. A type
	-- that is not here does not drop.
	local CLASSES = {
		["Body Armour"] = "Body Armours", Helmet = "Helmets", Gloves = "Gloves", Boots = "Boots", Ring = "Rings", Amulet = "Amulets", Belt = "Belts",
		["Tower Shield"] = "Tower Shields", ["Crest Shield"] = "Crest Shields", Targe = "Targes", Buckler = "Bucklers", Focus = "Foci", Quiver = "Quivers",
		Quarterstaff = "Quarterstaves", Bow = "Bows", Crossbow = "Crossbows", Spear = "Spears", Staff = "Staves", Wand = "Wands", Sceptre = "Sceptres",
		Dagger = "Daggers", Talisman = "Talismans", Trap = "Traps", ["One Hand Mace"] = "One Hand Maces", ["Two Hand Mace"] = "Two Hand Maces",
		["One Hand Sword"] = "One Hand Swords", ["Two Hand Sword"] = "Two Hand Swords",
	}
	local STATS = { { key = "Evasion", name = "BaseEvasion" }, { key = "Armour", name = "BaseArmour" }, { key = "EnergyShield", name = "BaseEnergyShield" } }

	-- In levels: how far a base may be above the character to be worth picking up already, and how old a base may be to
	-- still count as one for the character. In the first levels a base is old sooner.
	local AHEAD = 8
	local function oldest(level)
		return level - math.max(5, math.min(15, math.floor(level / 3)))
	end

	local function needs(base, name)
		return base.req and base.req[name] or 0
	end

	-- The bases of a type that enemies drop, the one for the highest level first. subType: nil for all.
	local function basesOf(baseType, subType)
		local bases = {}
		for _, base in pairs(data.itemBases) do
			if base.type == baseType and (not subType or base.subType == subType) and core.isDropped(base) then
				table.insert(bases, base)
			end
		end
		table.sort(bases, function(a, b)
			local levelA, levelB = needs(a, "level"), needs(b, "level")
			return levelA > levelB or levelA == levelB and a.name < b.name
		end)
		return bases
	end

	-- The names of the bases for a higher level than the one in use. Without one in use: all that are not too old.
	local function betterThan(worn, bases, level)
		local from, names, seen = worn and needs(worn.base, "level") + 1 or oldest(level), array(), {}
		for _, base in ipairs(bases) do
			if needs(base, "level") >= from and needs(base, "level") <= level + AHEAD and not seen[base.name] then
				seen[base.name] = true
				table.insert(names, base.name)
			end
		end
		return names
	end

	-- The combinations of defences that the character can wear in bases of about its level, and whether the type has defences.
	local function kindsOf(baseType, worn, level, output)
		local bySubType = {}
		for _, base in ipairs(basesOf(baseType)) do
			if base.armour and base.subType and needs(base, "level") <= level then
				bySubType[base.subType] = bySubType[base.subType] or {}
				table.insert(bySubType[base.subType], base)
			end
		end
		local kinds = array()
		for subType, bases in pairsSortByKey(bySubType) do
			local wearable = {}
			for _, base in ipairs(bases) do
				if needs(base, "str") <= output.Str and needs(base, "dex") <= output.Dex and needs(base, "int") <= output.Int
					and needs(base, "level") >= math.min(needs(bases[1], "level"), oldest(level)) then
					table.insert(wearable, base)
				end
			end
			-- An old base without requirements says nothing: anyone can wear that.
			if wearable[1] and needs(bases[1], "level") - needs(wearable[1], "level") <= AHEAD then
				local kind = { better = json.null }
				local last = wearable[#wearable]
				for _, stat in ipairs(STATS) do
					local has = (wearable[1].armour[stat.key] or 0) > 0
					kind[stat.key] = has
					if has and not kind.least then
						kind.least = { stat = stat.name, value = math.max(1, last.armour[stat.key] or 1) }
						if worn and worn.base.subType == subType then
							kind.better = worn.base.armour[stat.key] or 0
						end
					end
				end
				if kind.least then
					table.insert(kinds, {
						armour = kind.Armour, evasion = kind.Evasion, energyShield = kind.EnergyShield, least = kind.least, better = kind.better,
					})
				end
			end
		end
		return kinds, next(bySubType) ~= nil
	end

	function api.methods.lootFilter()
		local loaded = core.loaded()
		if not loaded then
			error({ code = "no_build", message = "load a build first" })
		end
		local build = loaded.build
		local itemsTab, output, level = build.itemsTab, build.calcsTab.mainOutput, build.characterLevel
		local gear, byClass = array(), {}
		local slotNames = {}
		for _, slotName in ipairs(core.usedSlots(build)) do
			table.insert(slotNames, slotName)
		end
		-- The character also uses the weapons of its other sets, when there are any.
		for _, slot in ipairs(itemsTab.orderedSlots) do
			if slot.weaponSet and slot.weaponSet ~= build.calcsTab.mainEnv.weaponSet and itemsTab.items[slot.selItemId] then
				table.insert(slotNames, slot.slotName)
			end
		end
		for _, slotName in ipairs(slotNames) do
			local worn = itemsTab.items[itemsTab.slots[slotName].selItemId]
			local baseType = worn and worn.base.type or slotName:gsub(" %d$", "")
			local className = CLASSES[baseType]
			if className and byClass[className] then
				table.insert(byClass[className].slots, slotName)
			elseif className then
				local isWeapon = slotName:match("^Weapon") ~= nil and worn and worn.base.weapon ~= nil
				local kinds, hasDefences = kindsOf(baseType, worn, level, output)
				local entry = {
					className = className, slots = array({ slotName }), hasDefences = hasDefences, kinds = kinds,
					better = isWeapon and betterThan(worn, basesOf(baseType), level) or array(),
				}
				byClass[className] = entry
				table.insert(gear, entry)
			end
		end
		local others = array()
		for _, className in pairsSortByKey(CLASSES) do
			if not byClass[className] then
				table.insert(others, className)
			end
		end
		local flasks = array()
		for _, subType in ipairs({ "Life", "Mana" }) do
			local worn
			for _, slot in ipairs(itemsTab.orderedSlots) do
				local item = itemsTab.items[slot.selItemId]
				if item and item.base.type == "Flask" and item.base.subType == subType then
					worn = item
				end
			end
			table.insert(flasks, { className = subType .. " Flasks", better = betterThan(worn, basesOf("Flask", subType), level) })
		end
		return { level = level, gear = gear, others = others, flasks = flasks }
	end
end
