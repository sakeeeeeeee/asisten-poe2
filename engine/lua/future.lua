-- For "Mesin waktu": the character at later levels with the gear that it has now. The life of monsters and the levels of
-- the areas are PoB's.

-- core: what api.lua shares; see the end of that file.
return function(api, core)
	local json = require("dkjson")
	local ATTRIBUTES = { "Str", "Dex", "Int" }

	-- In which act one is at this level: the last one whose first area is not above it.
	local function actAt(level, least)
		local act = least
		for later = least + 1, 7 do
			local first = core.levelsOf(later)
			if first and first <= level then
				act = later
			end
		end
		return act
	end

	-- What a passive that lets the player choose becomes: the attribute that the main skill needs the most.
	local function attributeFor(gem)
		local best = "Dex"
		for _, attribute in ipairs(ATTRIBUTES) do
			if gem and (gem.gemData["req" .. attribute] or 0) > (gem.gemData["req" .. best] or 0) then
				best = attribute
			end
		end
		return best
	end

	-- The highest level of the gem that a character of this level can use.
	local function highestLevel(gem, level)
		local highest = gem.level
		for one = gem.level + 1, gem.gemData.naturalMaxLevel or 0 do
			local effect = gem.gemData.grantedEffect.levels[one]
			if not effect or not effect.levelRequirement or effect.levelRequirement > level then
				break
			end
			highest = one
		end
		return highest
	end

	-- params.stops: levels in order, each with the passives that are new since the one before. isNow: the character as it is.
	function api.methods.future(params)
		local loaded = core.loaded() or error({ code = "no_build", message = "load a build first" })
		local isFull = loaded.isFull
		return core.withCopy(function(build, chooseSkill)
			chooseSkill()
			local stops = setmetatable({}, { __jsontype = "array" })
			local least = core.describeAct(build)
			for i, stop in ipairs(params.stops) do
				local group = build.skillsTab.socketGroupList[build.mainSocketGroup]
				local gem = group and core.mainGem(group, build.calcsTab.mainEnv.player.mainSkill)
				core.setLevel(build, stop.level)
				if stop.nodes[1] then
					core.takeAll(build, stop.nodes, attributeFor(gem))
				end
				if gem and not stop.isNow then
					gem.level = highestLevel(gem, stop.level)
					build.skillsTab:ProcessSocketGroup(group)
				end
				local act = actAt(stop.level, least)
				core.setAct(build, act)
				core.applyEnemy(build, "monster", stop.level)
				local now = core.describe(build, isFull)
				local dps = now.dps.value
				core.applyEnemy(build, "boss", stop.level)
				stops[i] = {
					level = stop.level, act = act, dps = dps, life = data.monsterLifeTable[stop.level] * (data.mapLevelLifeMult and data.mapLevelLifeMult[stop.level] or 1),
					hits = core.toJsonNumber(build.calcsTab.mainOutput.TotalNumberOfHits), gemLevel = gem and gem.level or json.null, unmet = setmetatable(now.unmet, { __jsontype = "array" }),
				}
			end
			return stops
		end)
	end
end
