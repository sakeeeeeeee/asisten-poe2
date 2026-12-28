-- What a character can get next without other gear: passives close to those that it has, and support
-- gems for its main skill. This only counts what one step is worth; planning a tree is for PoB itself.

-- core: what api.lua shares; see the end of that file.
return function(api, core)
	local json = require("dkjson")

	-- A passive further away is a plan and not a next step.
	local MOST_POINTS = 5

	local function loadedBuild()
		local loaded = core.loaded()
		if not loaded then
			error({ code = "no_build", message = "load a build first" })
		end
		return loaded, loaded.build
	end

	-- ---- Passives -------------------------------------------------------------------

	-- The lines of a passive. PoB wraps long ones, and understands them as one.
	local function describeNode(node)
		local stats, uncounted = setmetatable({}, { __jsontype = "array" }), setmetatable({}, { __jsontype = "array" })
		local text, hasMods, hasExtra
		local function finish()
			if text then
				table.insert(stats, text)
				if hasExtra or not hasMods then
					table.insert(uncounted, text)
				end
			end
		end
		for i, line in ipairs(node.sd or {}) do
			if text and line:match("^%l") then
				text = text .. " " .. line
			else
				finish()
				text, hasMods, hasExtra = line, false, false
			end
			local mod = node.mods and node.mods[i]
			hasMods = hasMods or (mod and mod.list and #mod.list > 0) or false
			hasExtra = hasExtra or (mod and mod.extra ~= nil) or false
		end
		finish()
		return stats, uncounted
	end

	-- Rewards of quests are in the tree too, but do not take points.
	local function canTake(node)
		return not node.alloc and node.path and node.pathDist >= 1 and node.pathDist <= MOST_POINTS and #node.path == node.pathDist
			and not node.ascendancyName and not node.isAttribute and not node.isOnlyWeaponSet and not node.isFreeAllocate and not node.isQuestReward and not node.unlockConstraint
			and node.modKey ~= "" and (node.type == "Notable" or node.type == "Normal" and node.pathDist == 1)
	end

	-- How many a search shows.
	local MOST_FOUND = 12

	local function hasWords(node, words)
		local text = (node.dn .. "\n" .. table.concat(node.sd or {}, "\n")):lower()
		for _, word in ipairs(words) do
			if not text:find(word, 1, true) then
				return false
			end
		end
		return true
	end

	-- For what the player took without the advice of the app: also what is further away, and what the character has.
	function api.methods.findPassives(params)
		local _, build = loadedBuild()
		local words = {}
		for word in tostring(params.query):lower():gmatch("%S+") do
			table.insert(words, word)
		end
		local found = {}
		for id, node in pairsSortByKey(words[1] and build.spec.nodes or {}) do
			local isTaken = node.alloc and not node.isFreeAllocate and #node.depends > 0 or false
			local isPassive = node.type == "Notable" or node.type == "Normal" or node.type == "Keystone" or node.type == "Socket"
			local isMine = not node.ascendancyName or node.ascendancyName == build.spec.curAscendClassBaseName
			if isPassive and isMine and (isTaken or not node.alloc and node.path) and not node.isQuestReward and not node.isOnlyWeaponSet and node.dn and hasWords(node, words) then
				local path, hasAttributes = setmetatable({}, { __jsontype = "array" }), false
				for i = #(isTaken and {} or node.path), 1, -1 do
					table.insert(path, node.path[i].dn)
					hasAttributes = hasAttributes or node.path[i].isAttribute or false
				end
				local stats, uncounted = describeNode(node)
				local inName = hasWords({ dn = node.dn }, words)
				table.insert(found, {
					id = id, name = node.dn, kind = node.type, points = isTaken and #node.depends or node.pathDist, path = path, hasAttributes = hasAttributes,
					stats = stats, uncounted = uncounted, isTaken = isTaken, isAscendancy = node.ascendancyName ~= nil, rank = (inName and 0 or 1000) + (isTaken and 0 or node.pathDist),
				})
			end
		end
		table.sort(found, function(a, b)
			return a.rank < b.rank or a.rank == b.rank and a.id < b.id
		end)
		local passives = setmetatable({}, { __jsontype = "array" })
		for i = 1, math.min(#found, MOST_FOUND) do
			found[i].rank = nil
			passives[i] = found[i]
		end
		return { passives = passives, more = math.max(0, #found - MOST_FOUND) }
	end

	local function listPassives(build)
		local passives = setmetatable({}, { __jsontype = "array" })
		for id, node in pairsSortByKey(build.spec.nodes) do
			if canTake(node) then
				local path, hasAttributes = {}, false
				for i = #node.path, 1, -1 do
					table.insert(path, node.path[i].dn)
					hasAttributes = hasAttributes or node.path[i].isAttribute or false
				end
				local stats, uncounted = describeNode(node)
				table.insert(passives, {
					id = id, name = node.dn, kind = node.type, points = node.pathDist, path = path, hasAttributes = hasAttributes,
					stats = stats, uncounted = uncounted,
				})
			end
		end
		return passives
	end

	-- What the character could give back: a passive with everything behind it, that few points are in.
	local function canRefund(node)
		if not node.alloc or node.ascendancyName or node.isFreeAllocate or node.isQuestReward or (node.allocMode or 0) ~= 0
			or not (node.type == "Notable" or node.type == "Normal") or #node.depends > MOST_POINTS then
			return false
		end
		for _, other in ipairs(node.depends) do
			if other.type ~= "Notable" and other.type ~= "Normal" or (other.allocMode or 0) ~= 0 then
				return false
			end
		end
		return true
	end

	local function listRefunds(build)
		local refunds = setmetatable({}, { __jsontype = "array" })
		for id, node in pairsSortByKey(build.spec.nodes) do
			if canRefund(node) then
				local nodes = setmetatable({}, { __jsontype = "array" })
				for _, other in ipairs(node.depends) do
					table.insert(nodes, { id = other.id, name = other.dn, stats = (describeNode(other)) })
				end
				table.insert(refunds, { id = id, nodes = nodes })
			end
		end
		return refunds
	end

	-- ---- Support gems ---------------------------------------------------------------

	local function mainGroup(build)
		local group = build.skillsTab.socketGroupList[build.mainSocketGroup]
		local skill = build.calcsTab.mainEnv.player.mainSkill
		return group and skill and skill.activeEffect and skill.activeEffect.gemData and group or nil, skill
	end

	-- A new gem like PoB makes it. data: PoB's entry of the gem.
	function core.newGem(data, level)
		return {
			level = level, quality = 0, count = 1, enabled = true, enableGlobal1 = true, enableGlobal2 = true, statSet = {}, statSetCalcs = {},
			gemId = data.id, nameSpec = data.name, skillId = data.grantedEffectId, gemData = data,
		}
	end

	-- The gem of the main skill in its group, with its place. An item or the weapon can also give a skill: it has no
	-- gem that the player could raise.
	local function mainGem(group, skill)
		for index, gem in ipairs(group.source and {} or group.gemList) do
			if gem == skill.activeEffect.srcInstance then
				return gem, index
			end
		end
	end

	core.mainGem = mainGem
	core.describeNode = describeNode

	-- The higher levels that the character can use, and as `next` the first one that it cannot.
	local function describeGem(build, group, skill)
		local gem = mainGem(group, skill)
		if not gem then
			return json.null
		end
		local effect, levels, next = gem.gemData.grantedEffect, setmetatable({}, { __jsontype = "array" }), json.null
		for level = gem.level + 1, gem.gemData.naturalMaxLevel or 0 do
			local needs = effect.levels[level] and effect.levels[level].levelRequirement
			if not needs then
				break
			end
			if needs > build.characterLevel then
				next = { level = level, needs = needs }
				break
			end
			table.insert(levels, level)
		end
		return { name = gem.gemData.name, isSpirit = effect.skillTypes[SkillType.Persistent] or false, level = gem.level, levels = levels, next = next }
	end

	local function describeSkill(build)
		local group, skill = mainGroup(build)
		if not group then
			return json.null
		end
		local gems, families = setmetatable({}, { __jsontype = "array" }), {}
		for index, gem in ipairs(group.gemList) do
			local data = gem.gemData
			if data and data.grantedEffect.support then
				table.insert(gems, { index = index, name = data.name, tier = data.Tier or 0, family = data.gemFamily or data.name })
				families[data.name] = true
			end
		end
		local supports = setmetatable({}, { __jsontype = "array" })
		for id, data in pairsSortByKey(build.data.gems) do
			local effect = data.grantedEffect
			-- Those without a tier come from items or the passive tree, or are Lineage gems.
			if effect.support and (data.Tier or 0) > 0 and not effect.isLineage and not effect.legacy and not effect.fromItem and not effect.fromTree
				and not families[data.name] and calcLib.canGrantedEffectSupportActiveSkill(effect, skill) then
				table.insert(supports, { id = id, name = data.name, tier = data.Tier, family = data.gemFamily or data.name, text = effect.description or "" })
			end
		end
		local tier = 1
		for _, other in ipairs(build.skillsTab.socketGroupList) do
			for _, gem in ipairs(other.gemList) do
				if gem.gemData and gem.gemData.grantedEffect.support then
					tier = math.max(tier, gem.gemData.Tier or 0)
				end
			end
		end
		return {
			name = build.calcsTab.calcs.getActiveSkillDisplayName(skill), tier = tier, gems = gems, supports = supports,
			gem = describeGem(build, group, skill),
		}
	end

	function api.methods.levelUp()
		local _, build = loadedBuild()
		return { passives = listPassives(build), refunds = listRefunds(build), skill = describeSkill(build) }
	end

	-- ---- Trying ---------------------------------------------------------------------

	-- What is lacking now and was not before.
	local function newlyLacking(before, after)
		local known, lacking = {}, setmetatable({}, { __jsontype = "array" })
		for _, entry in ipairs(before) do
			known[entry.what .. entry.place] = true
		end
		for _, entry in ipairs(after) do
			if not known[entry.what .. entry.place] then
				table.insert(lacking, { what = entry.what, needs = entry.needs, has = entry.has, item = entry.item })
			end
		end
		return lacking
	end

	local function outputWithPassive(build, isFull, id)
		local node = build.spec.nodes[id]
		if not node or not canTake(node) then
			error("no such passive: " .. tostring(id), 0)
		end
		local nodes = {}
		for _, other in ipairs(node.path) do
			nodes[other] = true
		end
		return build.calcsTab:GetMiscCalculator()({ addNodes = nodes }, isFull)
	end

	-- ids: any passives, which the caller has found a way to. without: passives that the character has.
	local function outputWithNodes(build, isFull, ids, without)
		local function setOf(list, isTaken)
			local nodes = {}
			for _, id in ipairs(list or {}) do
				local node = build.spec.nodes[id]
				if not node or (node.alloc or false) ~= isTaken or node.type == "ClassStart" or node.type == "AscendClassStart" then
					error("no such passive: " .. tostring(id), 0)
				end
				nodes[node] = true
			end
			return next(nodes) and nodes
		end
		local add, remove = setOf(ids, false), setOf(without, true)
		if not add and not remove then
			error("no passives", 0)
		end
		return build.calcsTab:GetMiscCalculator()({ addNodes = add or nil, removeNodes = remove or nil }, isFull)
	end

	local function outputWithout(build, isFull, id)
		local node = build.spec.nodes[id]
		if not node or not canRefund(node) then
			error("no such passive: " .. tostring(id), 0)
		end
		local nodes = {}
		for _, other in ipairs(node.depends) do
			nodes[other] = true
		end
		return build.calcsTab:GetMiscCalculator()({ removeNodes = nodes }, isFull)
	end

	-- What the build does with these gems in the group of the main skill. The group stays as it is.
	local function outputWithList(build, isFull, group, gems)
		local original = group.gemList
		group.gemList = gems
		local ok, output = pcall(function()
			build.skillsTab:ProcessSocketGroup(group)
			return build.calcsTab:GetMiscCalculator()({}, isFull)
		end)
		group.gemList = original
		build.skillsTab:ProcessSocketGroup(group)
		if not ok then
			error(output, 0)
		end
		return output
	end

	local function outputWithLevel(build, isFull, level)
		local group, skill = mainGroup(build)
		local gem, place
		if group then
			gem, place = mainGem(group, skill)
		end
		if not gem or level <= gem.level or level > (gem.gemData.naturalMaxLevel or 0) or not gem.gemData.grantedEffect.levels[level] then
			error("no such level for the main skill: " .. tostring(level), 0)
		end
		local gems = {}
		for index, other in ipairs(group.gemList) do
			gems[index] = other
		end
		gems[place] = setmetatable({}, getmetatable(gem))
		for key, value in pairs(gem) do
			gems[place][key] = value
		end
		gems[place].level = level
		return outputWithList(build, isFull, group, gems)
	end

	local function outputWithGems(build, isFull, remove, add)
		local group = mainGroup(build)
		if not group then
			error("no main skill with gems", 0)
		end
		local original, gems = group.gemList, {}
		for index, gem in ipairs(original) do
			if index ~= remove then
				table.insert(gems, gem)
			end
		end
		if remove and not (original[remove] and original[remove].gemData and original[remove].gemData.grantedEffect.support) then
			error("no such support gem: " .. tostring(remove), 0)
		end
		if add then
			local data = build.data.gems[add]
			if not data or not data.grantedEffect.support then
				error("no such support gem: " .. tostring(add), 0)
			end
			table.insert(gems, core.newGem(data, 1))
		end
		return outputWithList(build, isFull, group, gems)
	end

	-- What the character lacks for its gear and gems, and for what it has reserved.
	local function lackingWith(output, unmet)
		local free = output.SpiritUnreserved
		if free and free < 0 then
			table.insert(unmet, { what = "Spirit", needs = (output.Spirit or 0) - free, has = output.Spirit or 0, item = "Spirit", place = "gem" })
		end
		return unmet
	end

	-- before: the build as it is, which is the same for every trial of a request.
	local function try(trial, before)
		local loaded, build = loadedBuild()
		local output
		if trial.passive then
			output = outputWithPassive(build, loaded.isFull, trial.passive)
		elseif trial.nodes or trial.without then
			output = outputWithNodes(build, loaded.isFull, trial.nodes, trial.without)
		elseif trial.refund then
			output = outputWithout(build, loaded.isFull, trial.refund)
		elseif trial.gemLevel then
			output = outputWithLevel(build, loaded.isFull, trial.gemLevel)
		else
			output = outputWithGems(build, loaded.isFull, trial.remove, trial.add)
		end
		local after = core.describeOutput(build, output, {})
		local main = build.calcsTab.mainOutput
		return {
			before = before.stats, after = after.stats,
			dps = { before = before.dps, after = core.quickDps(output, before.dps) },
			resistCaps = { before = before.resistCaps, after = after.resistCaps },
			unmet = newlyLacking(before.unmet, lackingWith(output, after.unmet)),
			skillBlocked = json.null,
			-- What PoB calls the effective hit pool: with everything that keeps hits away.
			ehp = { before = main.TotalEHP or 0, after = output.TotalEHP or 0 },
			mana = main.ManaCost and output.ManaCost and { before = main.ManaCost, after = output.ManaCost } or json.null,
		}
	end

	-- One answer for every trial. A trial that fails gets { error = "..." }, and the others go on.
	function api.methods.tryLevelUp(params)
		local results = setmetatable({}, { __jsontype = "array" })
		local loaded, build = loadedBuild()
		local before = core.describe(build, loaded.isFull)
		lackingWith(build.calcsTab.mainOutput, before.unmet)
		for i, trial in ipairs(params.trials) do
			local ok, result = pcall(try, trial, before)
			results[i] = ok and result or { error = type(result) == "table" and result.message or tostring(result) }
		end
		return results
	end
end
