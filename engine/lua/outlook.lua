-- What the next act will be like: how many hits of a boss the character survives now, at the end of this act, and at the
-- start of the next one. The levels of the areas and the damage of the boss are PoB's.

-- core: what api.lua shares; see the end of that file.
return function(api, core)
	local json = require("dkjson")

	-- The levels of the areas where one fights in an act, or of the maps after the last act: the lowest and the highest.
	local function levelsOf(act)
		local low, high
		for id, area in pairs(data.worldAreas) do
			local isOfAct
			if act == 7 then
				isOfAct = area.isMap and id:match("^Map%u")
			else
				isOfAct = id:match("^G" .. act .. "_") and not id:lower():match("town") and not id:match("WorldMap")
			end
			if isOfAct then
				low, high = math.min(low or area.level, area.level), math.max(high or area.level, area.level)
			end
		end
		return low, high
	end

	core.levelsOf = levelsOf

	-- For how the numbers come about see `TotalNumberOfHits` in PoB's CalcDefence: the average, with what is evaded and blocked.
	local function stage(build, id, act, level)
		core.setAct(build, act)
		core.applyEnemy(build, "boss", level)
		local output = build.calcsTab.mainOutput
		local resists = {}
		for _, type in ipairs({ "Fire", "Cold", "Lightning", "Chaos" }) do
			resists[type] = core.toJsonNumber(output[type .. "Resist"])
		end
		return { id = id, act = act, level = level, hits = core.toJsonNumber(output.TotalNumberOfHits), resists = resists }
	end

	-- Null for a character that is past the last act.
	function api.methods.outlook()
		return core.withCopy(function(build, chooseSkill)
			chooseSkill()
			local act = core.describeAct(build)
			if act >= 7 then
				return json.null
			end
			local own = build.characterLevel
			local _, last = levelsOf(act)
			local first = levelsOf(act + 1)
			local stages = { stage(build, "now", act, own) }
			if last and last > own then
				table.insert(stages, stage(build, "end", act, last))
			end
			if not first then
				error({ code = "no_areas", message = "this PoB does not know the areas of act " .. act + 1 })
			end
			table.insert(stages, stage(build, "next", act + 1, first))
			return { act = act, next = act + 1, stages = stages }
		end)
	end
end
