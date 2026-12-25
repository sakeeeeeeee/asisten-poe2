-- Flasks and charms. PoB does not count these in the numbers of the character, so they are compared by
-- what they do themselves.

-- core: what api.lua shares; see the end of that file.
return function(_, core)
	local json = require("dkjson")

	-- The modifiers that are in the numbers below. Everything else is only named.
	local COUNTED = {
		FlaskRecovery = true, FlaskRecoveryRate = true, FlaskInstantRecovery = true, Duration = true, FlaskCharges = true, FlaskChargesUsed = true,
	}

	local function otherLines(item)
		local lines = setmetatable({}, { __jsontype = "array" })
		for _, modLine in ipairs(item.explicitModLines) do
			local isCounted = modLine.modList and #modLine.modList > 0 and not modLine.extra
			for _, mod in ipairs(modLine.modList or {}) do
				isCounted = isCounted and COUNTED[mod.name]
			end
			if not isCounted and item:CheckModLineVariant(modLine) then
				table.insert(lines, core.lineText(modLine))
			end
		end
		return lines
	end

	-- How often it can be used when it is full.
	local function countUses(data)
		return data.chargesUsed > 0 and math.floor(data.chargesMax / data.chargesUsed) or 0
	end

	local function describeFlask(item)
		local kind, data = item.base.subType, item.flaskData
		local part = kind:lower()
		local gradual, instant = data[part .. "Gradual"] or 0, data[part .. "Instant"] or 0
		return {
			name = item.name,
			amount = round(gradual + instant),
			-- What comes back in the first second.
			fast = round(instant + gradual / math.max(1, data.duration)),
			uses = countUses(data),
			others = otherLines(item),
		}
	end

	local function describeCharm(item)
		return {
			name = item.name, base = item.baseName, buff = setmetatable(copyTable(item.base.charm.buff or {}, true), { __jsontype = "array" }),
			duration = item.charmData.duration, uses = countUses(item.charmData), others = otherLines(item),
		}
	end

	local function wornIn(build, pattern)
		local worn = setmetatable({}, { __jsontype = "array" })
		for _, slot in ipairs(build.itemsTab.orderedSlots) do
			local item = slot.slotName:match(pattern) and build.itemsTab.items[slot.selItemId]
			if item then
				table.insert(worn, item)
			end
		end
		return worn
	end

	-- What `compareItem` adds for a flask that gives life or mana.
	function core.compareFlask(build, item)
		if item.type ~= "Flask" or not item.base.flask or not (item.base.subType == "Life" or item.base.subType == "Mana") then
			return json.null
		end
		local now
		for _, worn in ipairs(wornIn(build, "^Flask %d$")) do
			now = now or worn.base.subType == item.base.subType and worn or nil
		end
		return { kind = item.base.subType, level = item.requirements.level or 0, now = now and describeFlask(now) or json.null, ["then"] = describeFlask(item) }
	end

	function core.compareCharm(build, item)
		if item.type ~= "Charm" or not item.base.charm then
			return json.null
		end
		local worn = setmetatable({}, { __jsontype = "array" })
		for _, other in ipairs(wornIn(build, "^Charm %d$")) do
			table.insert(worn, describeCharm(other))
		end
		return { level = item.requirements.level or 0, limit = build.calcsTab.mainOutput.CharmLimit or 0, worn = worn, ["then"] = describeCharm(item) }
	end
end
